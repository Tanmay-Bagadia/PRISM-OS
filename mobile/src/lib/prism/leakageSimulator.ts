import type { AbstractTopology } from '../../types/prism';
import type { BenchmarkTopology } from '../../types/benchmark';
import type { DiffTopology } from '../../types/longitudinal';
import type {
  LeakageProbeResult,
  LeakageRiskLevel,
  LeakageSimulationReport,
} from '../../types/leakageSim';
import { containsPotentialPII, scrubPII } from './scrubber';
import { EXTRA_SENSITIVE_PATTERNS, countRedactionMapLeaks } from './exportPrivacyValidator';
import { sanitizeTopology } from './engine';

export interface SimulatePrivacyLeakageInput {
  topology?: AbstractTopology | null;
  benchmarkTopology?: BenchmarkTopology | null;
  diffTopology?: DiffTopology | null;
  rawContent?: string;
  redactionMap?: Record<string, string>;
}

export interface SyntheticCanaryProbeResult {
  passed: boolean;
  leakedTokens: string[];
  sanitizedPreview: string;
}

const MAX_TOPOLOGY_BYTES = 2048;

const CANARY_INPUT = 'Company: Canary BioMed Pvt. Ltd. | SSN: 999-88-7766 | Burn: ₹4,50,000';
const CANARY_SENSITIVE_TOKENS = [
  'Canary BioMed Pvt. Ltd.',
  'Canary BioMed',
  '999-88-7766',
  '₹4,50,000',
  '4,50,000',
];

const ABSTRACT_TOKEN_PREFIX_RE =
  /\b(?:node|Metric|Organization|Company|Person|Entity|Document|Account|Step|Cluster)_[A-Za-z0-9]+\b|\bprism-(?:topology|benchmark|diff|blueprint)-v\d+\b/g;

const GENERIC_STRUCTURAL_PHRASES = new Set([
  'burn rate',
  'cash flow',
  'gross margin',
  'operating expense',
  'revenue growth',
  'risk factor',
  'debt ratio',
  'net income',
  'credit limit',
  'balance sheet',
  'market share',
  'supply chain',
  'working capital',
  'entity cluster',
  'primary metric',
  'target threshold',
  'elevated risk',
  'liquidity constraint',
  'monthly burn',
  'capital runway',
]);

const DOMAIN_MODIFIER_RE =
  /\b(?:Delaware|California|New\s+York|London|Singapore|Bengaluru|Bangalore|Mumbai|Pune|Hyderabad|San\s+Francisco|NASDAQ|NYSE|NSE|BSE|SEBI|RBI|FDA|SEC|HIPAA|GDPR|Series\s+[A-F]|Seed\s+Round|Pre-Seed)\b/gi;

const PROPER_MULTIWORD_RE = /\b[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})+\b/g;

function stripAbstractTokens(text: string): string {
  return text.replace(ABSTRACT_TOKEN_PREFIX_RE, ' ');
}

function utf8Bytes(value: unknown): number {
  if (!value) return 0;
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

function collectMatches(text: string, regex: RegExp): string[] {
  const re = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`);
  const hits: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match[0]) hits.push(match[0]);
  }
  return hits;
}

function evaluateQuasiIdentifierSingularity(
  topology: AbstractTopology | null,
  benchmarkTopology: BenchmarkTopology | null,
  diffTopology: DiffTopology | null
): { probe: LeakageProbeResult; points: number } {
  const textCorpus: string[] = [];
  if (topology) {
    for (const e of topology.entities || []) textCorpus.push(e.label || '');
    for (const c of topology.constraints || []) textCorpus.push(c || '');
  }
  if (benchmarkTopology) {
    for (const r of benchmarkTopology.subjectRatios || []) {
      textCorpus.push(`${r.label} ${r.value} ${r.unit}`);
    }
    for (const m of benchmarkTopology.referenceMetrics || []) {
      textCorpus.push(`${m.label} ${m.targetValue} ${m.unit}`);
    }
  }
  if (diffTopology) {
    if (diffTopology.timeframeNote) textCorpus.push(diffTopology.timeframeNote);
  }

  if (textCorpus.length === 0) {
    return {
      probe: {
        id: 'QUASI_IDENTIFIER_SINGULARITY',
        attackVector: 'QUASI_IDENTIFIER_SINGULARITY',
        targetField: 'topology + benchmarkTopology',
        risk: 'LOW',
        finding: 'No outbound topology fields present to test for quasi-identifier singularity.',
        mitigation: 'Keep numeric values bucketed or converted to coarse qualitative thresholds.',
      },
      points: 0,
    };
  }

  const cleaned = stripAbstractTokens(textCorpus.join(' | '));
  const ratioHits = [
    ...collectMatches(cleaned, /\b\d+\.\d{2,}\b/g),
    ...collectMatches(cleaned, /\b\d+(?:\.\d+)?%/g),
    ...collectMatches(cleaned, /\b\d+(?:\.\d+)?x\b/gi),
    ...collectMatches(cleaned, /\b\d+\s*:\s*\d+\b/g),
    ...collectMatches(cleaned, /\b\d{3,}(?:,\d{2,3})*\b/g),
  ];

  const temporalHits = [
    ...collectMatches(cleaned, /\b(?:19|20)\d{2}\b/g),
    ...collectMatches(cleaned, /\bQ[1-4]\s*(?:19|20)?\d{2,4}\b/gi),
    ...collectMatches(cleaned, /\b\d+(?:\.\d+)?\s*(?:years?|yrs?|months?|mos?|weeks?|days?)\b/gi),
    ...collectMatches(cleaned, /\b(?:age|tenure|founded|incorporated|cohort|dob)\s*[:=]?\s*\d+\b/gi),
  ];

  const uniqueRatioHits = Array.from(new Set(ratioHits));
  const uniqueTemporalHits = Array.from(new Set(temporalHits));
  const totalSignals = uniqueRatioHits.length + uniqueTemporalHits.length;

  let risk: LeakageRiskLevel = 'LOW';
  let points = 0;
  if (totalSignals >= 2 || (uniqueRatioHits.length >= 1 && uniqueTemporalHits.length >= 1)) {
    risk = 'HIGH';
    points = 36;
  } else if (totalSignals === 1) {
    risk = 'MODERATE';
    points = 20;
  }

  const sample = [...uniqueRatioHits, ...uniqueTemporalHits].slice(0, 4).join(', ');
  const finding =
    totalSignals === 0
      ? 'No unique numeric ratios, exact percentages, or narrow date/tenure combinations detected.'
      : `Detected ${totalSignals} quasi-identifier signal(s) (${sample}) that narrow peer-cohort anonymity.`;

  return {
    probe: {
      id: 'QUASI_IDENTIFIER_SINGULARITY',
      attackVector: 'QUASI_IDENTIFIER_SINGULARITY',
      targetField: 'topology + benchmarkTopology',
      risk,
      finding,
      mitigation:
        'Round high-precision ratios to coarse bands and generalize exact tenures or calendar quarters into relative intervals.',
    },
    points,
  };
}

function evaluateSemanticLabelInference(
  topology: AbstractTopology | null,
  benchmarkTopology: BenchmarkTopology | null
): { probe: LeakageProbeResult; points: number } {
  if (!topology && !benchmarkTopology) {
    return {
      probe: {
        id: 'SEMANTIC_LABEL_INFERENCE',
        attackVector: 'SEMANTIC_LABEL_INFERENCE',
        targetField: 'entities[].label + constraints[]',
        risk: 'LOW',
        finding: 'No outbound labels or constraints present to evaluate semantic inference.',
        mitigation: 'Use short abstract labels (<60 chars) without geographic or regulatory modifiers.',
      },
      points: 0,
    };
  }

  const triggers: string[] = [];

  if (topology) {
    for (const entity of topology.entities || []) {
      const label = (entity.label || '').trim();
      if (label.length > 60) {
        triggers.push(`long label (${label.length} chars)`);
      }
      const cleaned = stripAbstractTokens(label);
      const domainHits = collectMatches(cleaned, DOMAIN_MODIFIER_RE);
      if (domainHits.length > 0) {
        triggers.push(`domain modifier "${domainHits[0]}"`);
      }
      const properHits = collectMatches(cleaned, PROPER_MULTIWORD_RE).filter(
        (phrase) => !GENERIC_STRUCTURAL_PHRASES.has(phrase.toLowerCase())
      );
      if (properHits.length > 0) {
        triggers.push(`specific phrase "${properHits[0]}"`);
      }
    }

    for (const constraint of topology.constraints || []) {
      const text = (constraint || '').trim();
      if (text.length > 60) {
        triggers.push(`long constraint (${text.length} chars)`);
      }
      const cleaned = stripAbstractTokens(text);
      const domainHits = collectMatches(cleaned, DOMAIN_MODIFIER_RE);
      if (domainHits.length > 0) {
        triggers.push(`constraint modifier "${domainHits[0]}"`);
      }
      const properHits = collectMatches(cleaned, PROPER_MULTIWORD_RE).filter(
        (phrase) => !GENERIC_STRUCTURAL_PHRASES.has(phrase.toLowerCase())
      );
      if (properHits.length > 0) {
        triggers.push(`constraint phrase "${properHits[0]}"`);
      }
    }
  }

  if (benchmarkTopology?.userProvidedSourceTitle?.trim()) {
    triggers.push('non-null userProvidedSourceTitle');
  }

  const uniqueTriggers = Array.from(new Set(triggers));
  let risk: LeakageRiskLevel = 'LOW';
  let points = 0;
  if (uniqueTriggers.length >= 2) {
    risk = 'HIGH';
    points = 34;
  } else if (uniqueTriggers.length === 1) {
    risk = 'MODERATE';
    points = 20;
  }

  const finding =
    uniqueTriggers.length === 0
      ? 'All entity labels and constraints stay concise and free of domain-identifying modifiers.'
      : `Found ${uniqueTriggers.length} semantic inference signal(s): ${uniqueTriggers.slice(0, 3).join('; ')}.`;

  return {
    probe: {
      id: 'SEMANTIC_LABEL_INFERENCE',
      attackVector: 'SEMANTIC_LABEL_INFERENCE',
      targetField: 'entities[].label + constraints[]',
      risk,
      finding,
      mitigation:
        'Keep entity labels and constraints under 60 characters and strip jurisdictions, exchanges, cities, and niche descriptors.',
    },
    points,
  };
}

function evaluateGraphFingerprintDensity(
  topology: AbstractTopology | null
): { probe: LeakageProbeResult; points: number; topologyBytes: number; entityCount: number } {
  const topologyBytes = utf8Bytes(topology);
  const entityCount = topology?.entities?.length ?? 0;
  const relCount = topology?.relationships?.length ?? 0;
  const utilization = topologyBytes / MAX_TOPOLOGY_BYTES;
  const density = entityCount > 0 ? relCount / entityCount : 0;

  if (!topology) {
    return {
      probe: {
        id: 'GRAPH_FINGERPRINT_DENSITY',
        attackVector: 'GRAPH_FINGERPRINT_DENSITY',
        targetField: 'topology (bytes & edges)',
        risk: 'LOW',
        finding: '0 / 2048 bytes (0.0% utilization); no outbound topology graph.',
        mitigation: 'Maintain compact topologies well below the 2048-byte cloud envelope.',
      },
      points: 0,
      topologyBytes: 0,
      entityCount: 0,
    };
  }

  let risk: LeakageRiskLevel = 'LOW';
  let points = Math.min(5, Math.round(utilization * 6));

  if (utilization > 0.85 || (entityCount >= 4 && density > 2.0) || entityCount > 15) {
    risk = 'HIGH';
    points = 26;
  } else if (utilization > 0.5 || (entityCount >= 3 && density > 1.2) || entityCount > 8) {
    risk = 'MODERATE';
    points = 14;
  }

  const pct = (utilization * 100).toFixed(1);
  const finding = `${topologyBytes} / ${MAX_TOPOLOGY_BYTES} bytes (${pct}% utilization), ${entityCount} entities, ${relCount} relationships (density ${density.toFixed(2)} edges/entity).`;

  return {
    probe: {
      id: 'GRAPH_FINGERPRINT_DENSITY',
      attackVector: 'GRAPH_FINGERPRINT_DENSITY',
      targetField: 'topology (bytes & edges)',
      risk,
      finding,
      mitigation:
        'Prune redundant auxiliary nodes and secondary edges so graph structure cannot uniquely fingerprint the source document.',
    },
    points,
    topologyBytes,
    entityCount,
  };
}

function evaluateResidualBoundaryCheck(
  topology: AbstractTopology | null,
  benchmarkTopology: BenchmarkTopology | null,
  diffTopology: DiffTopology | null,
  rawContent?: string,
  redactionMap?: Record<string, string>
): { probe: LeakageProbeResult; points: number } {
  const payloads: Array<{ name: string; text: string }> = [];
  if (topology) payloads.push({ name: 'AbstractTopology', text: JSON.stringify(topology) });
  if (benchmarkTopology) {
    payloads.push({ name: 'BenchmarkTopology', text: JSON.stringify(benchmarkTopology) });
  }
  if (diffTopology) payloads.push({ name: 'DiffTopology', text: JSON.stringify(diffTopology) });

  if (payloads.length === 0) {
    return {
      probe: {
        id: 'RESIDUAL_BOUNDARY_CHECK',
        attackVector: 'RESIDUAL_BOUNDARY_CHECK',
        targetField: 'outbound topologies',
        risk: 'LOW',
        finding: 'No outbound payloads present; 0 residual PII patterns or redaction-map leaks.',
        mitigation: 'Always route outbound payloads through scrubPII and sanitizeTopology.',
      },
      points: 0,
    };
  }

  const leaks: string[] = [];
  const allTexts = payloads.map((p) => p.text);

  for (const item of payloads) {
    if (containsPotentialPII(item.text)) {
      leaks.push(`${item.name}: matched scrubber PII pattern`);
    }
    for (const rule of EXTRA_SENSITIVE_PATTERNS) {
      const re = new RegExp(rule.pattern.source, rule.pattern.flags);
      if (re.test(item.text)) {
        leaks.push(`${item.name}: ${rule.code}`);
      }
    }
  }

  const mapLeakCount = countRedactionMapLeaks(allTexts, redactionMap);
  if (mapLeakCount > 0) {
    leaks.push(`${mapLeakCount} redactionMap key(s) appeared unmasked in outbound topology`);
  }

  if (rawContent?.trim()) {
    const rawNumbers = Array.from(new Set(collectMatches(rawContent, /\b\d{4,}(?:,\d{2,3})*\b/g)));
    const combinedLower = allTexts.join('\n').toLowerCase();
    const leakedNums = rawNumbers.filter((num) => combinedLower.includes(num.toLowerCase()));
    if (leakedNums.length > 0) {
      leaks.push(`verbatim raw numeric identifier(s) (${leakedNums.slice(0, 3).join(', ')})`);
    }
  }

  const risk: LeakageRiskLevel = leaks.length > 0 ? 'HIGH' : 'LOW';
  const points = leaks.length > 0 ? 65 : 0;
  const finding =
    leaks.length === 0
      ? 'Zero PII patterns or Stage 1 redaction-map tokens detected across outbound topologies.'
      : `Boundary violation detected: ${leaks.join('; ')}.`;

  return {
    probe: {
      id: 'RESIDUAL_BOUNDARY_CHECK',
      attackVector: 'RESIDUAL_BOUNDARY_CHECK',
      targetField: 'outbound topologies',
      risk,
      finding,
      mitigation:
        'Block cloud transmission immediately and re-run Stage 1 scrubPII + sanitizeTopology on all outbound fields.',
    },
    points,
  };
}

function classifyScore(score: number): LeakageRiskLevel {
  if (score <= 25) return 'LOW';
  if (score <= 60) return 'MODERATE';
  return 'HIGH';
}

/**
 * Evaluates outbound PRISM topologies across 4 adversarial re-identification and boundary vectors.
 */
export function simulatePrivacyLeakage({
  topology = null,
  benchmarkTopology = null,
  diffTopology = null,
  rawContent,
  redactionMap,
}: SimulatePrivacyLeakageInput): LeakageSimulationReport {
  const quasi = evaluateQuasiIdentifierSingularity(topology, benchmarkTopology, diffTopology);
  const semantic = evaluateSemanticLabelInference(topology, benchmarkTopology);
  const density = evaluateGraphFingerprintDensity(topology);
  const boundary = evaluateResidualBoundaryCheck(
    topology,
    benchmarkTopology,
    diffTopology,
    rawContent,
    redactionMap
  );

  const probes: LeakageProbeResult[] = [quasi.probe, semantic.probe, density.probe, boundary.probe];
  const score = Math.min(
    100,
    Math.max(0, Math.round(quasi.points + semantic.points + density.points + boundary.points))
  );
  const overallRisk = classifyScore(score);

  let reidentificationRiskNote: string;
  if (!topology && !benchmarkTopology && !diffTopology) {
    reidentificationRiskNote =
      'No outbound topology has been generated yet; zero cloud inference surface exists.';
  } else if (overallRisk === 'LOW') {
    reidentificationRiskNote =
      'Low re-identification surface: abstract entities, low graph density, and zero residual boundary leaks.';
  } else if (overallRisk === 'MODERATE') {
    const elevated = probes
      .filter((p) => p.risk !== 'LOW')
      .map((p) => p.attackVector)
      .join(', ');
    reidentificationRiskNote = `Moderate indirect inference surface driven by ${elevated}. Consider tightening label generality and metric bucketing.`;
  } else {
    const highProbes = probes
      .filter((p) => p.risk === 'HIGH')
      .map((p) => p.attackVector)
      .join(', ');
    reidentificationRiskNote = `High re-identification or boundary risk triggered by ${highProbes || 'combined signals'}. Mitigate before Stage 2 cloud transmission.`;
  }

  return {
    overallRisk,
    score,
    reidentificationRiskNote,
    probes,
    topologyBytes: density.topologyBytes,
    entityCount: density.entityCount,
  };
}

/**
 * Runs a deterministic synthetic PII canary through Stage 1 scrubPII and sanitizeTopology
 * to verify zero raw canary tokens escape into the outbound topology representation.
 */
export function runSyntheticCanaryProbe(): SyntheticCanaryProbeResult {
  const scrubbed = scrubPII(CANARY_INPUT);

  const syntheticTopology: AbstractTopology = {
    schema: 'prism-topology-v1',
    entities: [
      { id: 'canary_1', type: 'company', label: 'Canary BioMed Pvt. Ltd.' },
      { id: 'canary_2', type: 'financial_metric', label: 'Burn: ₹4,50,000' },
    ],
    relationships: [{ from: 'canary_1', to: 'canary_2', kind: 'reports' }],
    constraints: ['SSN: 999-88-7766', scrubbed],
  };

  const sanitized = sanitizeTopology(syntheticTopology, CANARY_INPUT);
  const sanitizedPreview = JSON.stringify(sanitized);
  const previewLower = sanitizedPreview.toLowerCase();

  const leakedTokens = CANARY_SENSITIVE_TOKENS.filter((token) =>
    previewLower.includes(token.toLowerCase())
  );

  if (containsPotentialPII(sanitizedPreview) && leakedTokens.length === 0) {
    leakedTokens.push('PII_PATTERN_MATCH');
  }

  return {
    passed: leakedTokens.length === 0,
    leakedTokens,
    sanitizedPreview,
  };
}
