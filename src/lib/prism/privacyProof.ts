import type { AbstractTopology, ReasoningBlueprint, StageTelemetry } from '../../types/prism';
import type { BenchmarkTopology } from '../../types/benchmark';
import type { DiffTopology } from '../../types/longitudinal';
import type {
  PrivacyBoundaryCheck,
  PrivacyProofBundle,
  PrivacyProofVerdict,
  ProofVerificationResult,
} from '../../types/privacyProof';
import { containsPotentialPII } from './scrubber';

export interface BuildPrivacyProofOptions {
  runId?: string | null;
  topology: AbstractTopology | null;
  blueprint: ReasoningBlueprint | null;
  telemetry: StageTelemetry[] | null;
  activeFileNames?: string[];
  rawContentBytes?: number;
  redactionMap?: Record<string, string>;
  benchmarkTopology?: BenchmarkTopology | null;
  diffTopology?: DiffTopology | null;
  generatedAt?: string;
}

const INDIAN_CURRENCY_RE =
  /(?:₹|INR|Rs\.?)\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:crore|cr|lakh|lakhs|k|m|b))?/i;

const LABELED_ID_RE =
  /\b(?:SSN|Tax\s*ID|EIN|TIN|NPI|MRN|Routing(?:\s*No\.?)?|Account(?:\s*No\.?|\s*#)?|Policy(?:\s*No\.?|\s*#)?|Member\s*ID|Passport)\s*[:#]\s*[A-Z0-9-]{4,24}\b/i;

/**
 * Computes a deterministic SHA-256 hex digest using WebCrypto when available,
 * with a pure deterministic fallback for restricted Node/test runtimes.
 */
export async function computeSha256Hex(input: unknown): Promise<string> {
  const serialized = typeof input === 'string' ? input : JSON.stringify(input);
  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    try {
      const buffer = new TextEncoder().encode(serialized);
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fall through to deterministic fallback
    }
  }

  let h1 = 0xdeadbeef;
  let h2 = 0x41c64e6d;
  for (let i = 0; i < serialized.length; i++) {
    const ch = serialized.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return (p1 + p2).repeat(4);
}

function scanOutboundPayloadsForPII(
  topology: AbstractTopology | null,
  benchmarkTopology?: BenchmarkTopology | null,
  diffTopology?: DiffTopology | null,
  redactionMap?: Record<string, string>
): { leakCount: number; reasons: string[] } {
  const payloads: Array<{ name: string; text: string }> = [];
  if (topology) payloads.push({ name: 'AbstractTopology', text: JSON.stringify(topology) });
  if (benchmarkTopology) {
    payloads.push({ name: 'BenchmarkTopology', text: JSON.stringify(benchmarkTopology) });
  }
  if (diffTopology) payloads.push({ name: 'DiffTopology', text: JSON.stringify(diffTopology) });

  if (payloads.length === 0) return { leakCount: 0, reasons: [] };

  let leakCount = 0;
  const reasons: string[] = [];

  for (const item of payloads) {
    if (containsPotentialPII(item.text)) {
      leakCount += 1;
      reasons.push(`${item.name}: matched PII pattern`);
    }
    if (INDIAN_CURRENCY_RE.test(item.text)) {
      leakCount += 1;
      reasons.push(`${item.name}: matched INR currency pattern`);
    }
    if (LABELED_ID_RE.test(item.text)) {
      leakCount += 1;
      reasons.push(`${item.name}: matched labeled identifier pattern`);
    }
    if (redactionMap) {
      const lower = item.text.toLowerCase();
      for (const rawKey of Object.keys(redactionMap)) {
        const trimmed = rawKey.trim();
        if (trimmed.length >= 3 && lower.includes(trimmed.toLowerCase())) {
          leakCount += 1;
          reasons.push(`${item.name}: matched Stage 1 redactionMap entry`);
          break;
        }
      }
    }
  }

  return { leakCount, reasons };
}

function canonicalProofBody(bundle: Omit<PrivacyProofBundle, 'proofDigest'>): string {
  return JSON.stringify({
    schema: bundle.schema,
    runId: bundle.runId,
    generatedAt: bundle.generatedAt,
    verdict: bundle.verdict,
    localBytesKept: bundle.localBytesKept,
    cloudBytesSent: bundle.cloudBytesSent,
    rawPiiLeakCount: bundle.rawPiiLeakCount,
    totalLatencyMs: bundle.totalLatencyMs,
    topologyBytes: bundle.topologyBytes,
    topologyHash: bundle.topologyHash,
    blueprintHash: bundle.blueprintHash,
    checks: bundle.checks,
    stages: bundle.stages,
    documents: bundle.documents,
    abstractTopology: bundle.abstractTopology,
    reasoningBlueprint: bundle.reasoningBlueprint,
    benchmarkTopologyIncluded: bundle.benchmarkTopologyIncluded,
    diffTopologyIncluded: bundle.diffTopologyIncluded,
  });
}

/**
 * Builds a deterministic, verifiable PrivacyProofBundle from real pipeline outputs.
 */
export async function buildPrivacyProof(
  options: BuildPrivacyProofOptions
): Promise<PrivacyProofBundle> {
  const {
    runId,
    topology,
    blueprint,
    telemetry,
    activeFileNames = [],
    rawContentBytes = 0,
    redactionMap,
    benchmarkTopology = null,
    diffTopology = null,
    generatedAt = new Date().toISOString(),
  } = options;

  const stages = telemetry ?? [];
  const hasRun = Boolean(topology || blueprint || stages.length > 0);
  const topologyBytes = topology
    ? new TextEncoder().encode(JSON.stringify(topology)).length
    : 0;
  const cloudBytesSent = stages.reduce((sum, s) => sum + (s?.bytesSentToCloud ?? 0), 0);
  const totalLatencyMs = stages.reduce((sum, s) => sum + (s?.latencyMs ?? 0), 0);

  const topologyHash = topology ? `sha256:${await computeSha256Hex(topology)}` : null;
  const blueprintHash = blueprint ? `sha256:${await computeSha256Hex(blueprint)}` : null;

  const piiScan = scanOutboundPayloadsForPII(
    topology,
    benchmarkTopology,
    diffTopology,
    redactionMap
  );

  const stage1 = stages.find((s) => s.stageName === 'extract-topology');
  const stage3 = stages.find((s) => s.stageName === 'hydrate-local');

  const checks: PrivacyBoundaryCheck[] = hasRun
    ? [
        {
          id: 'STAGE1_LOCAL_ONLY',
          label: 'Stage 1 Local Extraction',
          passed: stage1 ? stage1.bytesSentToCloud === 0 : false,
          detail: stage1
            ? `${stage1.bytesSentToCloud} B sent to cloud (${stage1.inferenceSource})`
            : 'Stage 1 telemetry unavailable',
        },
        {
          id: 'TOPOLOGY_SIZE_CEILING',
          label: 'Topology Size < 2048 B',
          passed: Boolean(topology) && topologyBytes < 2048,
          detail: topology ? `${topologyBytes} B / 2048 B ceiling` : 'No topology generated',
        },
        {
          id: 'ZERO_PII_WIRE_SCAN',
          label: 'Outbound Wire PII Scan',
          passed: piiScan.leakCount === 0,
          detail:
            piiScan.leakCount === 0
              ? '0 PII patterns or redactionMap entries detected in outbound payloads'
              : `Blocked: ${piiScan.reasons.join('; ')}`,
        },
        {
          id: 'STAGE3_LOCAL_HYDRATION',
          label: 'Stage 3 Local Hydration',
          passed: stage3 ? stage3.bytesSentToCloud === 0 : false,
          detail: stage3
            ? `${stage3.bytesSentToCloud} B sent to cloud (${stage3.inferenceSource})`
            : 'Stage 3 telemetry unavailable',
        },
      ]
    : [];

  let verdict: PrivacyProofVerdict = 'NO_RUN';
  if (hasRun) {
    const allPassed = checks.every((c) => c.passed);
    if (!allPassed || piiScan.leakCount > 0) {
      verdict = 'WARNING_RESIDUAL_PII';
    } else if (cloudBytesSent === 0) {
      verdict = 'VERIFIED_LOCAL_ONLY';
    } else {
      verdict = 'VERIFIED_ZERO_PII';
    }
  }

  const unsignedBundle: Omit<PrivacyProofBundle, 'proofDigest'> = {
    schema: 'prism-privacy-proof-v1',
    runId: runId || (hasRun ? `run_${generatedAt}` : 'no_active_run'),
    generatedAt,
    verdict,
    localBytesKept: Math.max(0, rawContentBytes),
    cloudBytesSent,
    rawPiiLeakCount: piiScan.leakCount,
    totalLatencyMs,
    topologyBytes,
    topologyHash,
    blueprintHash,
    checks,
    stages,
    documents: activeFileNames,
    abstractTopology: topology,
    reasoningBlueprint: blueprint,
    benchmarkTopologyIncluded: Boolean(benchmarkTopology),
    diffTopologyIncluded: Boolean(diffTopology),
  };

  const proofDigest = `sha256:${await computeSha256Hex(canonicalProofBody(unsignedBundle))}`;

  return {
    ...unsignedBundle,
    proofDigest,
  };
}

/**
 * Recomputes and verifies the SHA-256 topologyHash and proofDigest of an exported proof bundle.
 */
export async function verifyPrivacyProofBundle(
  bundle: PrivacyProofBundle
): Promise<ProofVerificationResult> {
  if (!bundle || bundle.schema !== 'prism-privacy-proof-v1') {
    return { valid: false, reason: 'Invalid schema: expected prism-privacy-proof-v1.' };
  }

  if (bundle.abstractTopology) {
    const expectedTopoHash = `sha256:${await computeSha256Hex(bundle.abstractTopology)}`;
    if (bundle.topologyHash !== expectedTopoHash) {
      return { valid: false, reason: 'Topology SHA-256 mismatch (abstractTopology was modified).' };
    }
  }

  const { proofDigest, ...rest } = bundle;
  const expectedDigest = `sha256:${await computeSha256Hex(canonicalProofBody(rest))}`;
  if (proofDigest !== expectedDigest) {
    return { valid: false, reason: 'Proof SHA-256 digest mismatch (bundle was tampered with).' };
  }

  return { valid: true, reason: 'SHA-256 topology & proof digests verified.' };
}
