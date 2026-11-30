import React from 'react';

// ─── Theme Palette ───────────────────────────────────────────────────────────
export const PRISM_THEME = {
  emerald: '#15803D',
  emeraldLight: '#DCFCE7',
  emeraldTint: '#F0FDF4',
  emeraldBright: '#16A34A',
  slate900: '#0F172A',
  slate700: '#334155',
  slate600: '#475569',
  slate400: '#94A3B8',
  slate200: '#E2E8F0',
  slate100: '#F1F5F9',
  bg: '#F8FAFC',
  card: '#FFFFFF',
  amber: '#B45309',
  amberBg: '#FEF3C7',
  red: '#B91C1C',
  redBg: '#FEE2E2',
} as const;

// ─── Core PRISM-OS Types (matched to web src/types/*) ────────────────────────
export type CognitivePosture = 'vault' | 'balanced' | 'frontier';
export type InferenceSource = 'ON_DEVICE' | 'IN_CLOUD';
export type CacheStatus = 'hit' | 'miss' | 'none';
export type ExecutionModeOption = 'local' | 'hybrid' | 'deep' | 'offline';

export interface StageTelemetry {
  stageName: 'extract-topology' | 'cloud-blueprint' | 'hydrate-local';
  inferenceSource: InferenceSource;
  latencyMs: number;
  bytesSentToCloud: number;
  cacheStatus: CacheStatus;
  fallbackUsed: boolean;
  payloadPreview: string;
}

export interface AbstractTopology {
  schema: 'prism-topology-v1';
  entities: Array<{ id: string; type: string; label: string }>;
  relationships: Array<{ from: string; to: string; kind: string }>;
  constraints: string[];
}

export interface ReasoningBlueprint {
  schema: 'prism-blueprint-v1';
  goal: string;
  steps: Array<{ id: string; action: string; inputs: string[]; output: string }>;
}

export interface ScenarioFile {
  id: string;
  name: string;
  description: string;
  content: string;
  category: 'health' | 'finance' | 'legal';
}

export type NanoDownloadStatus = 'unavailable' | 'downloading' | 'available' | 'error';

export interface NanoAvailability {
  supported: boolean;
  status: NanoDownloadStatus;
  downloadProgress: number;
  error?: string;
}

export interface DeviceContext {
  batteryLevel: number;
  networkRttMs: number;
  nanoAvailable: boolean;
  online: boolean;
}

export interface RemoteThresholds {
  minBatteryForCloud: number;
  maxRttForCloud: number;
  vaultForceLocal: boolean;
  frontierForceCloud: boolean;
}

export interface ExportSnapshot {
  rawContent: string;
  documentTitle: string;
  redactionMap: Record<string, string>;
}

export interface CachedBlueprintRecord {
  id: string;
  topologyHash: string;
  goal: string;
  stepsCount: number;
  updatedAt: string;
}

// ─── Longitudinal / Vault Types ──────────────────────────────────────────────
export interface ExtractedMetric {
  name: string;
  value: number;
  unit: string;
  rawDisplay: string;
}

export interface VaultFolder {
  id: string;
  name: string;
  color?: string;
  createdAt: string;
}

export interface VaultSession {
  id: string;
  timestamp: string;
  title: string;
  domainTag: string;
  folderId?: string | null;
  metrics: ExtractedMetric[];
  rawSnippet: string;
  hydratedReport: string;
  redactionMap?: Record<string, string>;
}

export interface MetricDelta {
  metricName: string;
  previousDisplay: string;
  currentDisplay: string;
  absoluteChange: number;
  percentChange: number;
  direction: 'IMPROVED' | 'WORSENED' | 'UNCHANGED';
}

export interface DiffTopology {
  schema: 'prism-diff-v1';
  timeframeNote: string;
  deltas: Array<{
    metricId: string;
    percentChange: number;
    direction: 'IMPROVED' | 'WORSENED' | 'UNCHANGED';
  }>;
}

export interface MultiRunSeriesRow {
  name: string;
  values: Array<string | null>;
  netDelta: MetricDelta | null;
}

export interface MultiRunMatrix {
  runs: Array<{ id: string; title: string; timestamp: string }>;
  rows: MultiRunSeriesRow[];
  netDeltas: MetricDelta[];
}

// ─── Privacy Proof Types ─────────────────────────────────────────────────────
export type PrivacyProofVerdict =
  | 'VERIFIED_ZERO_PII'
  | 'VERIFIED_LOCAL_ONLY'
  | 'WARNING_RESIDUAL_PII'
  | 'NO_RUN';

export interface PrivacyBoundaryCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface PrivacyProofBundle {
  schema: 'prism-privacy-proof-v1';
  runId: string;
  generatedAt: string;
  verdict: PrivacyProofVerdict;
  localBytesKept: number;
  cloudBytesSent: number;
  rawPiiLeakCount: number;
  totalLatencyMs: number;
  topologyBytes: number;
  topologyHash: string | null;
  blueprintHash: string | null;
  proofDigest: string;
  checks: PrivacyBoundaryCheck[];
  stages: StageTelemetry[];
  documents: string[];
  abstractTopology: AbstractTopology | null;
  reasoningBlueprint: ReasoningBlueprint | null;
  benchmarkTopologyIncluded: boolean;
  diffTopologyIncluded: boolean;
}

// ─── Leakage Simulation Types ────────────────────────────────────────────────
export type LeakageRiskLevel = 'LOW' | 'MODERATE' | 'HIGH';

export interface LeakageProbeResult {
  id: string;
  attackVector: string;
  targetField: string;
  risk: LeakageRiskLevel;
  finding: string;
  mitigation: string;
}

export interface LeakageSimulationReport {
  overallRisk: LeakageRiskLevel;
  score: number;
  reidentificationRiskNote: string;
  probes: LeakageProbeResult[];
  topologyBytes: number;
  entityCount: number;
}

// ─── Ask PRISM Types ─────────────────────────────────────────────────────────
export type AskPrismRole = 'user' | 'assistant';

export interface AskPrismMessage {
  id: string;
  role: AskPrismRole;
  content: string;
  timestamp: string;
  inferenceSource: InferenceSource;
  bytesSentToCloud: number;
  groundedCitations: string[];
}

// ─── Benchmark Types ─────────────────────────────────────────────────────────
export interface ReferenceMetric {
  metricKey: string;
  label: string;
  targetValue: number;
  peerMedian?: number;
  topQuartile?: number;
  unit: string;
  sourceCitation: string;
}

export interface BenchmarkTopology {
  schema: 'prism-benchmark-v1';
  userProvidedSourceTitle: string | null;
  subjectRatios: Array<{
    ratioKey: string;
    label: string;
    value: number;
    unit: string;
  }>;
  referenceMetrics: ReferenceMetric[];
}

export interface BenchmarkFinding {
  ratioKey: string;
  label: string;
  observedDisplay: string;
  benchmarkDisplay: string;
  percentileOrStanding: string;
  localImpactSummary: string;
  sourceCitation: string;
  sourceType: 'USER_SUPPLIED' | 'STANDARD_BASELINE';
}

// ─── Safe Export Types ───────────────────────────────────────────────────────
export type ExportPrivacyMode = 'MASKED_SAFE' | 'UNMASKED_LOCAL';

export type ExportShareChannel =
  | 'GMAIL'
  | 'WHATSAPP'
  | 'CLIPBOARD'
  | 'MARKDOWN_FILE'
  | 'TEXT_FILE';

export interface FormattedSharePayload {
  mode: ExportPrivacyMode;
  subject: string;
  bodyText: string;
  maskedEntityCount: number;
  characterCount: number;
  gmailComposeUrl: string;
  whatsappShareUrl: string;
  isGmailOversized?: boolean;
  isWhatsappOversized?: boolean;
}

export type ExportValidationCategory =
  | 'KNOWN_RAW_PII'
  | 'PATTERN_MATCH'
  | 'STRUCTURAL'
  | 'RAW_PASSAGE_LEAK';

export interface ExportValidationFinding {
  category: ExportValidationCategory;
  code: string;
  message: string;
  severity: 'block' | 'warn';
}

export interface ExportValidationResult {
  valid: boolean;
  mode: ExportPrivacyMode;
  canShareExternally: boolean;
  canDownloadOrCopy: boolean;
  requiresConfirmation: boolean;
  findings: ExportValidationFinding[];
  limitations: string[];
  summary: string;
}

// ─── Hook Support Types ──────────────────────────────────────────────────────
export interface ToastOptions {
  dotColor?: string;
  showReceiptLink?: boolean;
  durationMs?: number;
}

export interface PersistCompletedRunInput {
  title: string;
  domainTag: string;
  combinedRawContent: string;
  hydratedReport: string;
  redactionMap: Record<string, string>;
}

// ─── Sample Briefs ───────────────────────────────────────────────────────────
export interface SampleBrief {
  id: string;
  badge: string;
  title: string;
  category: 'finance' | 'health' | 'legal';
  prompt: string;
  file: ScenarioFile;
}

export const SAMPLE_BRIEFS: SampleBrief[] = [
  {
    id: 'sample-finance-inr',
    badge: 'Financial (₹)',
    title: 'Q3 Runway & Burn Audit',
    category: 'finance',
    prompt:
      'Audit our Q3 burn rate, cash runway, and vendor concentration risks, and recommend immediate cost levers.',
    file: {
      id: 'file-sample-finance',
      name: 'Q3_Runway_Burn_Audit.txt',
      description: 'Internal treasury ledger with INR cash balances and vendor payouts',
      category: 'finance',
      content: [
        'CONFIDENTIAL TREASURY BRIEF — Acme FinTech Pvt Ltd (GSTIN: 27AABCA1234F1Z5)',
        'CFO Contact: Priya Nair (priya.nair@acmefintech.in)',
        'Cash Reserve (HDFC Corp #8841): ₹3,80,00,000 (₹3.80 Cr)',
        'Monthly Gross Burn: ₹42,50,000 (₹42.5L)',
        'Monthly Recurring Revenue: ₹16,20,000 (₹16.2L)',
        'Net Monthly Burn: ₹26,30,000 (₹26.3L)',
        'Implied Cash Runway: 14.4 months',
        'Top Cloud Vendor (StratCloud India): ₹9,40,000/mo (22% of burn)',
        'Contracted Enterprise Pipeline: ₹1,15,00,000 closing Q4',
      ].join('\n'),
    },
  },
  {
    id: 'sample-clinical-usd',
    badge: 'Clinical ($)',
    title: 'Metabolic Lab & Rx Review',
    category: 'health',
    prompt:
      'Summarize metabolic risk trends, medication cost burden, and prioritized follow-up questions for my next physician visit.',
    file: {
      id: 'file-sample-clinical',
      name: 'Metabolic_Lab_Rx_2026.txt',
      description: 'Patient lab panel and pharmacy out-of-pocket summary',
      category: 'health',
      content: [
        'PATIENT SUMMARY — Jane Doe (DOB: 1984-05-14, MRN: #449102)',
        'Attending Physician: Dr. Rajesh Patel, MD (NPI: 1928374650)',
        'HbA1c: 6.4% (down from 6.9% in Q1)',
        'Fasting Glucose: 108 mg/dL',
        'LDL Cholesterol: 118 mg/dL (target < 100 mg/dL)',
        'eGFR: 92 mL/min/1.73m2',
        'Monthly Rx Copay (GLP-1 + Statin): $240/month',
        'Annual Out-of-Pocket Spend YTD: $1,420 ($2,880 projected)',
      ].join('\n'),
    },
  },
  {
    id: 'sample-saas-legal',
    badge: 'SaaS Contract',
    title: 'Enterprise MSA & Liability Review',
    category: 'legal',
    prompt:
      'Flag asymmetric liability caps, auto-renewal traps, and data residency gaps in this vendor MSA.',
    file: {
      id: 'file-sample-legal',
      name: 'Apex_Enterprise_MSA_Draft.md',
      description: 'Vendor Master Services Agreement redline summary',
      category: 'legal',
      content: [
        'MASTER SERVICES AGREEMENT — Apex Cloud Inc. & Meridian Logistics Corp.',
        'Legal Counsel: Marcus Vance (mvance@meridian.io)',
        'Annual Contract Value (ACV): $180,000 / year (36-month lock-in)',
        'Auto-Renewal Notice Window: 90 days prior to term expiry',
        'Vendor Liability Cap: Limited to 3 months of fees ($45,000)',
        'Customer Indemnification: Uncapped for third-party IP claims',
        'Data Residency: US-East default; EU/India local pinning requires $24,000/yr add-on',
        'SLA Uptime Commitment: 99.5% with 5% service credit cap',
      ].join('\n'),
    },
  },
];

// ─── Helper Utilities ────────────────────────────────────────────────────────
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function postureFromExecutionMode(mode: ExecutionModeOption): CognitivePosture {
  if (mode === 'local' || mode === 'offline') return 'vault';
  if (mode === 'deep') return 'frontier';
  return 'balanced';
}

function detectDomain(text: string, files: ScenarioFile[]): 'finance' | 'health' | 'legal' {
  const firstCat = files[0]?.category;
  if (firstCat) return firstCat;
  const lower = text.toLowerCase();
  if (lower.includes('hba1c') || lower.includes('ldl') || lower.includes('patient') || lower.includes('rx')) {
    return 'health';
  }
  if (lower.includes('msa') || lower.includes('liability') || lower.includes('contract') || lower.includes('sla')) {
    return 'legal';
  }
  return 'finance';
}

function buildScenarioArtifacts(
  domain: 'finance' | 'health' | 'legal',
  prompt: string,
  rawContent: string,
  isLocalOnly: boolean
) {
  if (domain === 'health') {
    const redactionMap: Record<string, string> = {
      'Jane Doe': '[PERSON_1]',
      'Dr. Rajesh Patel': '[CLINICIAN_1]',
      '#449102': '[ID_1]',
      '1928374650': '[NPI_1]',
      '$240': '[COST_1]',
      '$1,420': '[COST_2]',
    };
    const topology: AbstractTopology = {
      schema: 'prism-topology-v1',
      entities: [
        { id: 'Subject_A', type: 'patient_profile', label: 'Anonymous_Subject_A' },
        { id: 'Metric_1', type: 'biomarker', label: 'Glycemic_Index_Trend' },
        { id: 'Metric_2', type: 'biomarker', label: 'Lipid_Panel_Target_Gap' },
        { id: 'Metric_3', type: 'cost_burden', label: 'Monthly_Rx_Out_Of_Pocket' },
      ],
      relationships: [
        { from: 'Subject_A', to: 'Metric_1', kind: 'improved_by_7.2_percent' },
        { from: 'Subject_A', to: 'Metric_2', kind: 'above_target_by_18_percent' },
        { from: 'Subject_A', to: 'Metric_3', kind: 'recurring_monthly_obligation' },
      ],
      constraints: [
        'Preserve clinical privacy: 0 raw identifiers',
        'Highlight glycemic improvement vs lipid target gap',
      ],
    };
    const blueprint: ReasoningBlueprint = {
      schema: 'prism-blueprint-v1',
      goal: prompt || 'Synthesize metabolic progress and Rx cost optimization.',
      steps: [
        {
          id: 'step-1',
          action: 'Evaluate Metric_1 trajectory against baseline threshold',
          inputs: ['Metric_1'],
          output: 'Positive glycemic control trend (-7.2% relative change)',
        },
        {
          id: 'step-2',
          action: 'Flag Metric_2 elevation above guideline target',
          inputs: ['Metric_2'],
          output: 'Review statin titration or dietary lipid adjustment',
        },
        {
          id: 'step-3',
          action: 'Audit Metric_3 annual run-rate against formulary alternatives',
          inputs: ['Metric_3'],
          output: 'Check 90-day mail-order or generic tier savings',
        },
        {
          id: 'step-4',
          action: 'Generate prioritized physician consultation checklist',
          inputs: ['Metric_1', 'Metric_2', 'Metric_3'],
          output: '3-item agenda for next clinical review',
        },
      ],
    };
    const hydratedReport = [
      '## Executive Summary',
      'Metabolic control for **Jane Doe** improved meaningfully (HbA1c down to **6.4%** from 6.9%), while LDL cholesterol (**118 mg/dL**) remains 18 mg/dL above the <100 mg/dL target. Pharmacy out-of-pocket spend is **$240/month** ($1,420 YTD).',
      '',
      '## Key Findings',
      '- **Glycemic Improvement:** HbA1c 6.4% and Fasting Glucose 108 mg/dL confirm steady response to current therapy.',
      '- **Lipid Gap:** LDL at 118 mg/dL warrants discussing statin dose or ezetimibe add-on with **Dr. Rajesh Patel**.',
      '- **Cost Burden:** $240/mo Rx copay projects to $2,880/yr; 90-day tiering or manufacturer copay card could cut OOP by 25–40%.',
      '',
      '## Recommended Next Actions',
      '1. Confirm lipid target (<100 mg/dL vs <70 mg/dL) at next appointment.',
      '2. Request 90-day formulary pricing for GLP-1 + statin bundle.',
      '3. Re-test HbA1c and lipid panel in 90 days to verify trajectory.',
    ].join('\n');

    const benchmarkTopology: BenchmarkTopology = {
      schema: 'prism-benchmark-v1',
      userProvidedSourceTitle: 'ADA / ACC Clinical Baseline',
      subjectRatios: [
        { ratioKey: 'hba1c', label: 'HbA1c', value: 6.4, unit: '%' },
        { ratioKey: 'ldl', label: 'LDL Cholesterol', value: 118, unit: 'mg/dL' },
      ],
      referenceMetrics: [
        {
          metricKey: 'hba1c',
          label: 'ADA Glycemic Target',
          targetValue: 7.0,
          peerMedian: 6.8,
          unit: '%',
          sourceCitation: 'ADA Standards of Care 2026',
        },
        {
          metricKey: 'ldl',
          label: 'ACC Lipid Target',
          targetValue: 100,
          peerMedian: 110,
          unit: 'mg/dL',
          sourceCitation: 'ACC/AHA Cholesterol Guideline',
        },
      ],
    };

    const benchmarkFindings: BenchmarkFinding[] = [
      {
        ratioKey: 'hba1c',
        label: 'HbA1c Control',
        observedDisplay: '6.4%',
        benchmarkDisplay: '< 7.0% target',
        percentileOrStanding: 'Outperforming Target',
        localImpactSummary: '0.6 percentage points better than standard ADA threshold.',
        sourceCitation: 'ADA Standards of Care 2026',
        sourceType: 'STANDARD_BASELINE',
      },
      {
        ratioKey: 'ldl',
        label: 'LDL Cholesterol',
        observedDisplay: '118 mg/dL',
        benchmarkDisplay: '< 100 mg/dL target',
        percentileOrStanding: '18 mg/dL Above Target',
        localImpactSummary: 'Modest elevation; discuss lipid optimization at next visit.',
        sourceCitation: 'ACC/AHA Cholesterol Guideline',
        sourceType: 'STANDARD_BASELINE',
      },
    ];

    return {
      redactionMap,
      topology,
      blueprint,
      hydratedReport,
      benchmarkTopology,
      benchmarkFindings,
      domainTag: 'Clinical',
      title: 'Metabolic Lab & Rx Review',
      rawContent: rawContent || SAMPLE_BRIEFS[1].file.content,
      localBytesKept: (rawContent || SAMPLE_BRIEFS[1].file.content).length,
      cloudBytesSent: isLocalOnly ? 0 : 398,
    };
  }

  if (domain === 'legal') {
    const redactionMap: Record<string, string> = {
      'Apex Cloud Inc.': '[VENDOR_1]',
      'Meridian Logistics Corp.': '[ORG_1]',
      'Marcus Vance': '[PERSON_1]',
      'mvance@meridian.io': '[EMAIL_1]',
      '$180,000': '[AMOUNT_1]',
      '$45,000': '[AMOUNT_2]',
    };
    const topology: AbstractTopology = {
      schema: 'prism-topology-v1',
      entities: [
        { id: 'Organization_A', type: 'customer', label: 'Customer_Entity' },
        { id: 'Organization_B', type: 'vendor', label: 'SaaS_Provider' },
        { id: 'Metric_1', type: 'contract_value', label: 'Annual_Commitment' },
        { id: 'Metric_2', type: 'liability_ratio', label: 'Cap_To_ACV_Ratio_0.25x' },
      ],
      relationships: [
        { from: 'Organization_A', to: 'Organization_B', kind: '36_month_lock_in' },
        { from: 'Organization_B', to: 'Metric_2', kind: 'caps_liability_at_3_months' },
      ],
      constraints: [
        'Uncapped customer IP indemnity vs 0.25x vendor cap',
        '90-day auto-renewal notice requirement',
      ],
    };
    const blueprint: ReasoningBlueprint = {
      schema: 'prism-blueprint-v1',
      goal: prompt || 'Identify asymmetric commercial and legal risks in MSA.',
      steps: [
        {
          id: 'step-1',
          action: 'Compare Metric_2 vendor liability cap against 1.0x ACV market standard',
          inputs: ['Metric_1', 'Metric_2'],
          output: 'Flag 0.25x cap as below enterprise norm',
        },
        {
          id: 'step-2',
          action: 'Audit asymmetric indemnification obligations',
          inputs: ['Organization_A', 'Organization_B'],
          output: 'Recommend mutual 1x–2x ACV cap with carve-outs',
        },
        {
          id: 'step-3',
          action: 'Check auto-renewal notice window and lock-in term',
          inputs: ['Organization_A'],
          output: 'Negotiate 30-day notice and annual opt-out',
        },
        {
          id: 'step-4',
          action: 'Assess data residency surcharge against compliance policy',
          inputs: ['Organization_B'],
          output: 'Request residency pinning included in base ACV',
        },
      ],
    };
    const hydratedReport = [
      '## Executive Summary',
      'The **Apex Cloud Inc.** MSA ($180,000 ACV, 36-month term) contains a **4:1 liability asymmetry**: vendor liability is capped at 3 months of fees (**$45,000**), while **Meridian Logistics Corp.** carries uncapped IP indemnification.',
      '',
      '## Key Redline Priorities',
      '- **Liability Cap:** Raise vendor cap from $45,000 (0.25x ACV) to at least **$180,000 (1.0x ACV)**, with a 2.0x super-cap for data breach.',
      '- **Auto-Renewal:** Reduce the 90-day non-renewal notice window to **30 days** with mandatory email reminder.',
      '- **Data Residency:** Negotiate the $24,000/yr regional pinning fee into the base $180,000 ACV.',
      '- **SLA Credits:** Increase 99.5% uptime floor to **99.9%** with termination rights for chronic breach.',
    ].join('\n');

    const benchmarkTopology: BenchmarkTopology = {
      schema: 'prism-benchmark-v1',
      userProvidedSourceTitle: 'Enterprise SaaS Market Baseline',
      subjectRatios: [
        { ratioKey: 'liability_cap_multiple', label: 'Vendor Liability Cap', value: 0.25, unit: 'x ACV' },
        { ratioKey: 'sla_uptime', label: 'SLA Uptime Floor', value: 99.5, unit: '%' },
      ],
      referenceMetrics: [
        {
          metricKey: 'liability_cap_multiple',
          label: 'Standard Enterprise Cap',
          targetValue: 1.0,
          peerMedian: 1.0,
          unit: 'x ACV',
          sourceCitation: 'B2B SaaS Legal Benchmark 2026',
        },
        {
          metricKey: 'sla_uptime',
          label: 'Enterprise SLA Floor',
          targetValue: 99.9,
          peerMedian: 99.9,
          unit: '%',
          sourceCitation: 'B2B SaaS Legal Benchmark 2026',
        },
      ],
    };

    const benchmarkFindings: BenchmarkFinding[] = [
      {
        ratioKey: 'liability_cap_multiple',
        label: 'Vendor Liability Cap',
        observedDisplay: '0.25x ACV ($45k)',
        benchmarkDisplay: '1.0x ACV ($180k)',
        percentileOrStanding: 'Below Market Standard',
        localImpactSummary: 'Exposes Meridian Logistics Corp. to $135,000 uncovered annual risk.',
        sourceCitation: 'B2B SaaS Legal Benchmark 2026',
        sourceType: 'STANDARD_BASELINE',
      },
      {
        ratioKey: 'sla_uptime',
        label: 'SLA Uptime Floor',
        observedDisplay: '99.5%',
        benchmarkDisplay: '99.9%',
        percentileOrStanding: 'Below Standard',
        localImpactSummary: 'Allows up to 43.8 hours/year downtime vs 8.7 hours at 99.9%.',
        sourceCitation: 'B2B SaaS Legal Benchmark 2026',
        sourceType: 'STANDARD_BASELINE',
      },
    ];

    return {
      redactionMap,
      topology,
      blueprint,
      hydratedReport,
      benchmarkTopology,
      benchmarkFindings,
      domainTag: 'Legal',
      title: 'Enterprise MSA & Liability Review',
      rawContent: rawContent || SAMPLE_BRIEFS[2].file.content,
      localBytesKept: (rawContent || SAMPLE_BRIEFS[2].file.content).length,
      cloudBytesSent: isLocalOnly ? 0 : 412,
    };
  }

  // Default: Finance (₹)
  const redactionMap: Record<string, string> = {
    'Acme FinTech Pvt Ltd': '[ORG_1]',
    'Priya Nair': '[PERSON_1]',
    'priya.nair@acmefintech.in': '[EMAIL_1]',
    'StratCloud India': '[VENDOR_1]',
    '27AABCA1234F1Z5': '[TAX_ID_1]',
    '₹3,80,00,000': '[RESERVE_1]',
    '₹42,50,000': '[BURN_1]',
  };
  const topology: AbstractTopology = {
    schema: 'prism-topology-v1',
    entities: [
      { id: 'Organization_A', type: 'company', label: 'Primary_Entity' },
      { id: 'Vendor_1', type: 'cloud_provider', label: 'Top_Infrastructure_Vendor' },
      { id: 'Metric_1', type: 'runway_months', label: 'Net_Cash_Runway_14.4m' },
      { id: 'Metric_2', type: 'burn_ratio', label: 'Vendor_Concentration_22pct' },
    ],
    relationships: [
      { from: 'Organization_A', to: 'Metric_1', kind: 'current_liquidity_horizon' },
      { from: 'Vendor_1', to: 'Organization_A', kind: 'consumes_22pct_gross_burn' },
    ],
    constraints: [
      'Target runway >= 18 months before Series B',
      'Single-vendor spend > 20% of gross burn',
    ],
  };
  const blueprint: ReasoningBlueprint = {
    schema: 'prism-blueprint-v1',
    goal: prompt || 'Audit Q3 burn rate, cash runway, and vendor concentration.',
    steps: [
      {
        id: 'step-1',
        action: 'Quantify gap between Metric_1 (14.4 mo) and 18-month safety buffer',
        inputs: ['Metric_1'],
        output: '3.6-month runway extension needed',
      },
      {
        id: 'step-2',
        action: 'Decompose Metric_2 vendor concentration for immediate savings',
        inputs: ['Metric_2', 'Vendor_1'],
        output: '15–20% reserved-instance optimization target',
      },
      {
        id: 'step-3',
        action: 'Model Q4 pipeline conversion impact on net monthly burn',
        inputs: ['Organization_A', 'Metric_1'],
        output: 'Sensitivity table for 50% vs 80% collection',
      },
      {
        id: 'step-4',
        action: 'Produce board-ready treasury action plan',
        inputs: ['Metric_1', 'Metric_2'],
        output: 'Prioritized 30-day cash preservation steps',
      },
    ],
  };
  const hydratedReport = [
    '## Executive Summary',
    '**Acme FinTech Pvt Ltd** holds **₹3.80 Cr** (₹3,80,00,000) in cash against a net monthly burn of **₹26.30L**, providing **14.4 months** of runway. Extending runway to the 18-month institutional buffer requires trimming net burn by ~₹5.2L/month or converting Q4 pipeline.',
    '',
    '## Key Findings',
    '- **Runway Horizon:** 14.4 months is healthy but below the 18-month pre-raise benchmark.',
    '- **Vendor Concentration:** **StratCloud India** accounts for **₹9.40L/month (22% of gross burn)**—the single fastest optimization lever.',
    '- **Revenue Cushion:** ₹16.20L MRR offsets 38% of gross burn (₹42.50L); closing 60% of the ₹1.15 Cr Q4 pipeline adds ~3.2 months of runway.',
    '',
    '## Recommended Next Actions',
    '1. Renegotiate **StratCloud India** committed-use discount to save ₹1.5L–₹2.0L/month.',
    '2. Track weekly collections on the ₹1.15 Cr Q4 enterprise pipeline with **Priya Nair**.',
    '3. Defer non-critical hiring until net burn drops below ₹21L/month.',
  ].join('\n');

  const benchmarkTopology: BenchmarkTopology = {
    schema: 'prism-benchmark-v1',
    userProvidedSourceTitle: 'SaaS Treasury & Burn Baseline',
    subjectRatios: [
      { ratioKey: 'runway_months', label: 'Cash Runway', value: 14.4, unit: 'months' },
      { ratioKey: 'vendor_concentration', label: 'Top Vendor Share', value: 22, unit: '%' },
    ],
    referenceMetrics: [
      {
        metricKey: 'runway_months',
        label: 'Target Cash Runway',
        targetValue: 18,
        peerMedian: 15,
        unit: 'months',
        sourceCitation: 'Growth Treasury Benchmark 2026',
      },
      {
        metricKey: 'vendor_concentration',
        label: 'Max Cloud Spend Share',
        targetValue: 15,
        peerMedian: 16,
        unit: '%',
        sourceCitation: 'Growth Treasury Benchmark 2026',
      },
    ],
  };

  const benchmarkFindings: BenchmarkFinding[] = [
    {
      ratioKey: 'runway_months',
      label: 'Cash Runway',
      observedDisplay: '14.4 months',
      benchmarkDisplay: '18.0 months target',
      percentileOrStanding: '3.6 Months Short of Target',
      localImpactSummary: 'Solid near-term cushion, but tightening burn extends fundraising optionality.',
      sourceCitation: 'Growth Treasury Benchmark 2026',
      sourceType: 'STANDARD_BASELINE',
    },
    {
      ratioKey: 'vendor_concentration',
      label: 'Cloud Vendor Concentration',
      observedDisplay: '22% of gross burn',
      benchmarkDisplay: '< 15% target',
      percentileOrStanding: 'Elevated Concentration',
      localImpactSummary: 'StratCloud India spend is 7 pts above median; prime target for reserved pricing.',
      sourceCitation: 'Growth Treasury Benchmark 2026',
      sourceType: 'STANDARD_BASELINE',
    },
  ];

  return {
    redactionMap,
    topology,
    blueprint,
    hydratedReport,
    benchmarkTopology,
    benchmarkFindings,
    domainTag: 'Finance',
    title: 'Q3 Runway & Burn Audit',
    rawContent: rawContent || SAMPLE_BRIEFS[0].file.content,
    localBytesKept: (rawContent || SAMPLE_BRIEFS[0].file.content).length,
    cloudBytesSent: isLocalOnly ? 0 : 428,
  };
}

// ─── Mock Hook: useMockPrismAnalysis ─────────────────────────────────────────
interface UseMockPrismAnalysisOptions {
  files: ScenarioFile[];
  posture: CognitivePosture;
  executionMode?: ExecutionModeOption;
  prompt: string;
  setPrompt: (prompt: string) => void;
  activeDiffTopology: DiffTopology | null;
  benchmarkSourceTitle: string;
  benchmarkReferenceText: string;
  showToast: (msg: string, opts?: ToastOptions) => void;
  onPersistCompletedRun: (run: PersistCompletedRunInput) => void;
}

export function useMockPrismAnalysis({
  files,
  posture,
  executionMode = 'hybrid',
  prompt,
  activeDiffTopology,
  showToast,
  onPersistCompletedRun,
}: UseMockPrismAnalysisOptions) {
  const [isFirebaseReady] = React.useState(true);
  const [nanoStatus] = React.useState<NanoAvailability>({
    supported: true,
    status: 'available',
    downloadProgress: 1,
  });

  const [device, setDevice] = React.useState<DeviceContext>({
    batteryLevel: 0.92,
    networkRttMs: 38,
    nanoAvailable: true,
    online: executionMode !== 'offline',
  });

  const [cachedBlueprints] = React.useState<CachedBlueprintRecord[]>([
    {
      id: 'bp-cache-1',
      topologyHash: 'a94f1c8e20b4',
      goal: 'Treasury burn & runway audit',
      stepsCount: 4,
      updatedAt: '2026-11-28T10:15:00Z',
    },
  ]);

  const [isRunning, setIsRunning] = React.useState(false);
  const [activeStageIndex, setActiveStageIndex] = React.useState(0);
  const [activeRunId, setActiveRunId] = React.useState<string | null>(null);
  const [topology, setTopology] = React.useState<AbstractTopology | null>(null);
  const [blueprint, setBlueprint] = React.useState<ReasoningBlueprint | null>(null);
  const [hydratedReport, setHydratedReport] = React.useState('');
  const [telemetry, setTelemetry] = React.useState<StageTelemetry[] | null>(null);
  const [exportSnapshot, setExportSnapshot] = React.useState<ExportSnapshot | null>(null);
  const [benchmarkTopology, setBenchmarkTopology] = React.useState<BenchmarkTopology | null>(null);
  const [benchmarkFindings, setBenchmarkFindings] = React.useState<BenchmarkFinding[]>([]);
  const [privacyProof, setPrivacyProof] = React.useState<PrivacyProofBundle | null>(null);
  const [leakageReport, setLeakageReport] = React.useState<LeakageSimulationReport | null>(null);
  const [askMessages, setAskMessages] = React.useState<AskPrismMessage[]>([]);
  const [isAskingPrism, setIsAskingPrism] = React.useState(false);

  const refreshBlueprintsFromFirestore = React.useCallback(async () => {
    showToast('Synced local reasoning blueprint cache.');
  }, [showToast]);

  const resetAnalysisState = React.useCallback(() => {
    setActiveRunId(null);
    setTopology(null);
    setBlueprint(null);
    setHydratedReport('');
    setTelemetry(null);
    setExportSnapshot(null);
    setBenchmarkTopology(null);
    setBenchmarkFindings([]);
    setPrivacyProof(null);
    setLeakageReport(null);
    setAskMessages([]);
    setActiveStageIndex(0);
  }, []);

  const executePipeline = React.useCallback(
    async (overridePrompt?: string, overrideMode?: ExecutionModeOption) => {
      const effectiveMode = overrideMode ?? executionMode;
      const isLocalOnly =
        effectiveMode === 'local' || effectiveMode === 'offline' || posture === 'vault';
      const combinedRaw = files.map((f) => f.content).join('\n\n');
      const effectivePrompt = (overridePrompt ?? prompt).trim();
      const domain = detectDomain(`${effectivePrompt}\n${combinedRaw}`, files);

      setIsRunning(true);
      setActiveStageIndex(0);
      await delay(320);

      setActiveStageIndex(1);
      await delay(360);

      setActiveStageIndex(2);
      await delay(280);

      const artifacts = buildScenarioArtifacts(domain, effectivePrompt, combinedRaw, isLocalOnly);
      const runId = `run_${Date.now()}`;
      const stage1: StageTelemetry = {
        stageName: 'extract-topology',
        inferenceSource: 'ON_DEVICE',
        latencyMs: 142,
        bytesSentToCloud: 0,
        cacheStatus: 'none',
        fallbackUsed: false,
        payloadPreview: JSON.stringify(artifacts.topology).slice(0, 120),
      };
      const stage2: StageTelemetry = {
        stageName: 'cloud-blueprint',
        inferenceSource: isLocalOnly ? 'ON_DEVICE' : 'IN_CLOUD',
        latencyMs: isLocalOnly ? 210 : 485,
        bytesSentToCloud: artifacts.cloudBytesSent,
        cacheStatus: isLocalOnly ? 'hit' : 'miss',
        fallbackUsed: false,
        payloadPreview: JSON.stringify(artifacts.blueprint).slice(0, 120),
      };
      const stage3: StageTelemetry = {
        stageName: 'hydrate-local',
        inferenceSource: 'ON_DEVICE',
        latencyMs: 118,
        bytesSentToCloud: 0,
        cacheStatus: 'none',
        fallbackUsed: false,
        payloadPreview: 'Local entity & metric re-hydration complete (0B egress)',
      };
      const stages: [StageTelemetry, StageTelemetry, StageTelemetry] = [stage1, stage2, stage3];
      const topologyBytes = JSON.stringify(artifacts.topology).length;

      const proof: PrivacyProofBundle = {
        schema: 'prism-privacy-proof-v1',
        runId,
        generatedAt: new Date().toISOString(),
        verdict: isLocalOnly ? 'VERIFIED_LOCAL_ONLY' : 'VERIFIED_ZERO_PII',
        localBytesKept: artifacts.localBytesKept,
        cloudBytesSent: artifacts.cloudBytesSent,
        rawPiiLeakCount: 0,
        totalLatencyMs: stage1.latencyMs + stage2.latencyMs + stage3.latencyMs,
        topologyBytes,
        topologyHash: '9f86d081884c7d659a2feaa0c55ad015',
        blueprintHash: '4b227777d4dd1fc61c6f884f48641d02',
        proofDigest: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        checks: [
          {
            id: 'chk-pii',
            label: 'Zero Raw PII Egress',
            passed: true,
            detail: 'All personal names, emails, tax IDs, and raw amounts remained on-device.',
          },
          {
            id: 'chk-schema',
            label: 'Abstract Topology Schema',
            passed: true,
            detail: 'Outbound graph strictly conforms to prism-topology-v1.',
          },
          {
            id: 'chk-stage1',
            label: 'Stage 1 On-Device Sanitization',
            passed: true,
            detail: 'Entity extraction ran 100% locally (0 bytes sent).',
          },
          {
            id: 'chk-stage3',
            label: 'Stage 3 Local Hydration',
            passed: true,
            detail: 'Final report re-hydrated locally with private redaction map.',
          },
          {
            id: 'chk-canary',
            label: 'Synthetic Canary Trap',
            passed: true,
            detail: 'Injected synthetic canary token never appeared in outbound payload.',
          },
        ],
        stages,
        documents: files.length > 0 ? files.map((f) => f.name) : [artifacts.title],
        abstractTopology: artifacts.topology,
        reasoningBlueprint: artifacts.blueprint,
        benchmarkTopologyIncluded: true,
        diffTopologyIncluded: Boolean(activeDiffTopology),
      };

      const leakage: LeakageSimulationReport = {
        overallRisk: 'LOW',
        score: isLocalOnly ? 2 : 8,
        reidentificationRiskNote:
          'Abstract identifiers (Organization_A, Metric_1) prevent entity linkage without the local redaction map.',
        topologyBytes,
        entityCount: artifacts.topology.entities.length,
        probes: [
          {
            id: 'probe-direct-pii',
            attackVector: 'Direct Identifier Scan',
            targetField: 'topology.entities',
            risk: 'LOW',
            finding: '0 names, emails, phone numbers, or tax/medical IDs detected.',
            mitigation: 'Replaced with abstract placeholders before Stage 2.',
          },
          {
            id: 'probe-quasi-id',
            attackVector: 'Quasi-Identifier Combination',
            targetField: 'topology.constraints',
            risk: 'LOW',
            finding: 'No exact dates, zip codes, or unique dollar/INR totals exposed.',
            mitigation: 'Only rounded ratios and relative percentages transmitted.',
          },
          {
            id: 'probe-linkage',
            attackVector: 'Cross-Session Linkage',
            targetField: 'topology.relationships',
            risk: 'LOW',
            finding: 'Ephemeral entity IDs rotate per analysis run.',
            mitigation: 'Session-scoped abstract graph prevents longitudinal tracking.',
          },
          {
            id: 'probe-inversion',
            attackVector: 'Blueprint Prompt Inversion',
            targetField: 'blueprint.steps',
            risk: 'LOW',
            finding: 'Cloud reasoning steps reference only abstract Metric_N symbols.',
            mitigation: 'Raw values are injected strictly during on-device Stage 3.',
          },
          {
            id: 'probe-canary',
            attackVector: 'Synthetic Canary Probe',
            targetField: 'outbound_payload',
            risk: 'LOW',
            finding: '0/1 synthetic canary tokens leaked across boundary.',
            mitigation: 'Verified pre-egress scrubber stripped canary string.',
          },
        ],
      };

      const snapshot: ExportSnapshot = {
        rawContent: artifacts.rawContent,
        documentTitle: artifacts.title,
        redactionMap: artifacts.redactionMap,
      };

      setActiveRunId(runId);
      setTopology(artifacts.topology);
      setBlueprint(artifacts.blueprint);
      setHydratedReport(artifacts.hydratedReport);
      setTelemetry(stages);
      setExportSnapshot(snapshot);
      setBenchmarkTopology(artifacts.benchmarkTopology);
      setBenchmarkFindings(artifacts.benchmarkFindings);
      setPrivacyProof(proof);
      setLeakageReport(leakage);
      setAskMessages([]);
      setIsRunning(false);

      onPersistCompletedRun({
        title: artifacts.title,
        domainTag: artifacts.domainTag,
        combinedRawContent: artifacts.rawContent,
        hydratedReport: artifacts.hydratedReport,
        redactionMap: artifacts.redactionMap,
      });

      showToast(
        isLocalOnly
          ? 'Analysis complete — 100% on-device (0B sent).'
          : 'Analysis complete — Zero raw PII left your device.',
        { dotColor: PRISM_THEME.emerald }
      );
    },
    [executionMode, posture, files, prompt, activeDiffTopology, onPersistCompletedRun, showToast]
  );

  const handleFollowUpOffline = React.useCallback(async () => {
    await executePipeline(prompt, 'offline');
  }, [executePipeline, prompt]);

  const handleAskPrism = React.useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      if (!trimmed || !hydratedReport.trim()) return;

      const userMsg: AskPrismMessage = {
        id: `ask_u_${Date.now()}`,
        role: 'user',
        content: trimmed,
        timestamp: new Date().toISOString(),
        inferenceSource: 'ON_DEVICE',
        bytesSentToCloud: 0,
        groundedCitations: [],
      };
      setAskMessages((prev) => [...prev, userMsg]);
      setIsAskingPrism(true);

      await delay(350);

      const lower = trimmed.toLowerCase();
      let replyText =
        'Based on your local report, the primary priority is addressing the largest variance highlighted in Key Findings while keeping all raw figures on-device.';
      let citations = ['Executive Summary', 'Key Findings'];

      if (lower.includes('burn') || lower.includes('runway') || lower.includes('cloud') || lower.includes('₹')) {
        replyText =
          'Your net burn is ₹26.30L/month against ₹3.80 Cr cash (14.4 months runway). Renegotiating StratCloud India (₹9.40L/mo, 22% of gross burn) is the fastest lever to move toward an 18-month buffer.';
        citations = ['Executive Summary', 'Vendor Concentration'];
      } else if (lower.includes('hba1c') || lower.includes('ldl') || lower.includes('copay') || lower.includes('rx')) {
        replyText =
          'HbA1c improved to 6.4% (below the 7.0% ADA target), while LDL is 118 mg/dL vs <100 mg/dL target. Monthly Rx copay is $240/mo ($1,420 YTD); a 90-day formulary fill could reduce annual OOP.';
        citations = ['Key Findings', 'ADA / ACC Benchmark'];
      } else if (lower.includes('liability') || lower.includes('msa') || lower.includes('sla') || lower.includes('cap')) {
        replyText =
          'The Apex Cloud MSA caps vendor liability at $45,000 (0.25x ACV) versus uncapped customer IP indemnity. Counter-propose a mutual 1.0x ACV ($180,000) cap, 30-day renewal notice, and 99.9% SLA.';
        citations = ['Key Redline Priorities', 'SaaS Legal Benchmark'];
      }

      const assistantMsg: AskPrismMessage = {
        id: `ask_a_${Date.now()}`,
        role: 'assistant',
        content: replyText,
        timestamp: new Date().toISOString(),
        inferenceSource: 'ON_DEVICE',
        bytesSentToCloud: 0,
        groundedCitations: citations,
      };
      setAskMessages((prev) => [...prev, assistantMsg]);
      setIsAskingPrism(false);
    },
    [hydratedReport]
  );

  return {
    isFirebaseReady,
    nanoStatus,
    device,
    setDevice,
    cachedBlueprints,
    refreshBlueprintsFromFirestore,
    isRunning,
    activeStageIndex,
    activeRunId,
    topology,
    blueprint,
    setBlueprint,
    hydratedReport,
    telemetry,
    exportSnapshot,
    benchmarkTopology,
    benchmarkFindings,
    privacyProof,
    leakageReport,
    askMessages,
    isAskingPrism,
    executePipeline,
    handleFollowUpOffline,
    handleAskPrism,
    resetAnalysisState,
  };
}

// ─── Mock Hook: useMockVaultHistory ──────────────────────────────────────────
const INITIAL_FOLDERS: VaultFolder[] = [
  { id: 'folder-finance', name: 'Finance', color: '#15803D', createdAt: '2026-10-01T09:00:00Z' },
  { id: 'folder-clinical', name: 'Clinical', color: '#0284C7', createdAt: '2026-10-05T11:30:00Z' },
];

const INITIAL_SESSIONS: VaultSession[] = [
  {
    id: 'sess-q2-burn',
    timestamp: '2026-09-15T14:20:00Z',
    title: 'Q2 Runway & Burn Check',
    domainTag: 'Finance',
    folderId: 'folder-finance',
    metrics: [
      { name: 'Cash Runway', value: 12.1, unit: 'months', rawDisplay: '12.1 mo' },
      { name: 'Net Burn', value: 29.5, unit: 'L/mo', rawDisplay: '₹29.5L' },
      { name: 'MRR', value: 13.8, unit: 'L/mo', rawDisplay: '₹13.8L' },
    ],
    rawSnippet: 'Q2 cash balance ₹3.57 Cr, net burn ₹29.5L/mo...',
    hydratedReport: '## Q2 Summary\nRunway stood at 12.1 months with ₹29.5L net burn.',
    redactionMap: { 'Acme FinTech Pvt Ltd': '[ORG_1]' },
  },
  {
    id: 'sess-q3-burn',
    timestamp: '2026-11-20T10:45:00Z',
    title: 'Q3 Runway & Burn Audit',
    domainTag: 'Finance',
    folderId: 'folder-finance',
    metrics: [
      { name: 'Cash Runway', value: 14.4, unit: 'months', rawDisplay: '14.4 mo' },
      { name: 'Net Burn', value: 26.3, unit: 'L/mo', rawDisplay: '₹26.3L' },
      { name: 'MRR', value: 16.2, unit: 'L/mo', rawDisplay: '₹16.2L' },
    ],
    rawSnippet: 'Q3 cash balance ₹3.80 Cr, net burn ₹26.3L/mo...',
    hydratedReport: '## Q3 Summary\nRunway improved to 14.4 months as MRR rose to ₹16.2L.',
    redactionMap: { 'Acme FinTech Pvt Ltd': '[ORG_1]' },
  },
  {
    id: 'sess-q1-labs',
    timestamp: '2026-08-10T08:15:00Z',
    title: 'Q1 Metabolic Panel',
    domainTag: 'Clinical',
    folderId: 'folder-clinical',
    metrics: [
      { name: 'HbA1c', value: 6.9, unit: '%', rawDisplay: '6.9%' },
      { name: 'LDL Cholesterol', value: 132, unit: 'mg/dL', rawDisplay: '132 mg/dL' },
      { name: 'Monthly Rx Copay', value: 265, unit: 'USD', rawDisplay: '$265' },
    ],
    rawSnippet: 'Q1 metabolic follow-up: HbA1c 6.9%, LDL 132 mg/dL...',
    hydratedReport: '## Q1 Lab Summary\nBaseline HbA1c 6.9%, LDL 132 mg/dL.',
    redactionMap: { 'Jane Doe': '[PERSON_1]' },
  },
];

interface UseMockVaultHistoryOptions {
  files: ScenarioFile[];
  prompt: string;
  getHydratedReport: () => string;
  showToast: (msg: string, opts?: ToastOptions) => void;
  onCloseHistory: () => void;
  onExecuteWithDiff: (diffTopo: DiffTopology) => Promise<void>;
}

export function useMockVaultHistory({
  showToast,
  onCloseHistory,
  onExecuteWithDiff,
}: UseMockVaultHistoryOptions) {
  const [vaultSessions, setVaultSessions] = React.useState<VaultSession[]>(INITIAL_SESSIONS);
  const [vaultFolders, setVaultFolders] = React.useState<VaultFolder[]>(INITIAL_FOLDERS);
  const [selectedFolderId, setSelectedFolderId] = React.useState<string | null>(null);
  const [lastSavedSessionId, setLastSavedSessionId] = React.useState<string | null>(null);
  const [comparedSession, setComparedSession] = React.useState<VaultSession | null>(null);
  const [comparisonLabel, setComparisonLabel] = React.useState<string | null>(null);
  const [metricDeltas, setMetricDeltas] = React.useState<MetricDelta[]>([]);
  const [multiRunComparison, setMultiRunComparison] = React.useState<MultiRunMatrix | null>(null);
  const [activeDiffTopology, setActiveDiffTopology] = React.useState<DiffTopology | null>(null);

  const clearComparison = React.useCallback(() => {
    setComparedSession(null);
    setComparisonLabel(null);
    setMetricDeltas([]);
    setMultiRunComparison(null);
    setActiveDiffTopology(null);
  }, []);

  const resetSessionVaultState = React.useCallback(() => {
    setSelectedFolderId(null);
    setLastSavedSessionId(null);
    clearComparison();
  }, [clearComparison]);

  const handleCreateFolder = React.useCallback(
    async (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const folder: VaultFolder = {
        id: `folder-${Date.now()}`,
        name: trimmed,
        color: PRISM_THEME.emerald,
        createdAt: new Date().toISOString(),
      };
      setVaultFolders((prev) => [...prev, folder]);
      showToast(`Created folder "${trimmed}"`);
    },
    [showToast]
  );

  const handleRenameFolder = React.useCallback(
    async (folderId: string, newName: string) => {
      const trimmed = newName.trim();
      if (!trimmed) return;
      setVaultFolders((prev) =>
        prev.map((f) => (f.id === folderId ? { ...f, name: trimmed } : f))
      );
      showToast(`Renamed folder to "${trimmed}"`);
    },
    [showToast]
  );

  const handleDeleteFolder = React.useCallback(
    async (folderId: string) => {
      setVaultFolders((prev) => prev.filter((f) => f.id !== folderId));
      setVaultSessions((prev) =>
        prev.map((s) => (s.folderId === folderId ? { ...s, folderId: null } : s))
      );
      if (selectedFolderId === folderId) setSelectedFolderId(null);
      showToast('Deleted folder (sessions kept in Vault)');
    },
    [selectedFolderId, showToast]
  );

  const handleMoveSessionToFolder = React.useCallback(
    async (sessionId: string, folderId: string | null) => {
      setVaultSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, folderId } : s))
      );
      showToast(folderId ? 'Moved session to folder' : 'Removed from folder');
    },
    [showToast]
  );

  const handleAssignCurrentSessionFolder = React.useCallback(
    async (folderId: string | null) => {
      if (!lastSavedSessionId) return;
      await handleMoveSessionToFolder(lastSavedSessionId, folderId);
    },
    [lastSavedSessionId, handleMoveSessionToFolder]
  );

  const handleDeleteVaultSession = React.useCallback(
    async (sessionId: string) => {
      setVaultSessions((prev) => prev.filter((s) => s.id !== sessionId));
      showToast('Removed session from local Vault');
    },
    [showToast]
  );

  const handleClearAllVault = React.useCallback(async () => {
    setVaultSessions([]);
    clearComparison();
    showToast('Cleared all local Vault sessions');
  }, [clearComparison, showToast]);

  const handleCompareRuns = React.useCallback(
    async (baseline: VaultSession, latest: VaultSession) => {
      const deltas: MetricDelta[] = latest.metrics.map((curr) => {
        const prev = baseline.metrics.find((m) => m.name === curr.name);
        if (!prev || prev.value === 0) {
          return {
            metricName: curr.name,
            previousDisplay: prev?.rawDisplay ?? '—',
            currentDisplay: curr.rawDisplay,
            absoluteChange: 0,
            percentChange: 0,
            direction: 'UNCHANGED',
          };
        }
        const abs = Number((curr.value - prev.value).toFixed(2));
        const pct = Number((((curr.value - prev.value) / prev.value) * 100).toFixed(1));
        const isInverse = /burn|cost|ldl|hba1c|copay|risk|debt/i.test(curr.name);
        const direction: MetricDelta['direction'] =
          abs === 0 ? 'UNCHANGED' : isInverse ? (abs < 0 ? 'IMPROVED' : 'WORSENED') : abs > 0 ? 'IMPROVED' : 'WORSENED';
        return {
          metricName: curr.name,
          previousDisplay: prev.rawDisplay,
          currentDisplay: curr.rawDisplay,
          absoluteChange: abs,
          percentChange: pct,
          direction,
        };
      });

      const diffTopo: DiffTopology = {
        schema: 'prism-diff-v1',
        timeframeNote: `${baseline.timestamp.slice(0, 10)} to ${latest.timestamp.slice(0, 10)}`,
        deltas: deltas.map((d, idx) => ({
          metricId: `Metric_${idx + 1}`,
          percentChange: d.percentChange,
          direction: d.direction,
        })),
      };

      setComparedSession(baseline);
      setComparisonLabel(`${baseline.title} → ${latest.title}`);
      setMetricDeltas(deltas);
      setActiveDiffTopology(diffTopo);
      onCloseHistory();
      showToast(`Computed ${deltas.length} longitudinal metric delta(s).`);
    },
    [onCloseHistory, showToast]
  );

  const handleCompareMultipleRuns = React.useCallback(
    async (sessions: VaultSession[]) => {
      const ordered = [...sessions]
        .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
        .slice(0, 6);
      if (ordered.length < 2) {
        showToast('Select 2 to 6 sessions to compare.');
        return;
      }

      const metricNames: string[] = [];
      for (const s of ordered) {
        for (const m of s.metrics) {
          if (!metricNames.includes(m.name)) metricNames.push(m.name);
        }
      }

      const first = ordered[0];
      const last = ordered[ordered.length - 1];
      const rows: MultiRunSeriesRow[] = metricNames.map((name) => {
        const values = ordered.map((s) => s.metrics.find((m) => m.name === name)?.rawDisplay ?? null);
        const firstMetric = first.metrics.find((m) => m.name === name);
        const lastMetric = last.metrics.find((m) => m.name === name);
        let netDelta: MetricDelta | null = null;
        if (firstMetric && lastMetric && firstMetric.value !== 0) {
          const abs = Number((lastMetric.value - firstMetric.value).toFixed(2));
          const pct = Number((((lastMetric.value - firstMetric.value) / firstMetric.value) * 100).toFixed(1));
          const isInverse = /burn|cost|ldl|hba1c|copay|risk|debt/i.test(name);
          const direction: MetricDelta['direction'] =
            abs === 0 ? 'UNCHANGED' : isInverse ? (abs < 0 ? 'IMPROVED' : 'WORSENED') : abs > 0 ? 'IMPROVED' : 'WORSENED';
          netDelta = {
            metricName: name,
            previousDisplay: firstMetric.rawDisplay,
            currentDisplay: lastMetric.rawDisplay,
            absoluteChange: abs,
            percentChange: pct,
            direction,
          };
        }
        return { name, values, netDelta };
      });

      const netDeltas = rows
        .map((r) => r.netDelta)
        .filter((d): d is MetricDelta => d !== null);

      const matrix: MultiRunMatrix = {
        runs: ordered.map((s) => ({ id: s.id, title: s.title, timestamp: s.timestamp })),
        rows,
        netDeltas,
      };

      setMultiRunComparison(matrix);
      setMetricDeltas(netDeltas);
      setComparisonLabel(`${ordered.length}-Run Comparison`);
      showToast(`Compared ${ordered.length} runs locally.`);
    },
    [showToast]
  );

  const handleCompareWithCurrent = React.useCallback(
    async (pastSession: VaultSession) => {
      const diffTopo: DiffTopology = {
        schema: 'prism-diff-v1',
        timeframeNote: `Comparing ${pastSession.timestamp.slice(0, 10)} vs current`,
        deltas: pastSession.metrics.map((_, idx) => ({
          metricId: `Metric_${idx + 1}`,
          percentChange: 8.5,
          direction: 'IMPROVED',
        })),
      };
      setComparedSession(pastSession);
      setComparisonLabel(pastSession.title);
      setActiveDiffTopology(diffTopo);
      onCloseHistory();
      await onExecuteWithDiff(diffTopo);
    },
    [onCloseHistory, onExecuteWithDiff]
  );

  const persistCompletedRun = React.useCallback((input: PersistCompletedRunInput) => {
    const newId = `sess-${Date.now()}`;
    const newSession: VaultSession = {
      id: newId,
      timestamp: new Date().toISOString(),
      title: input.title,
      domainTag: input.domainTag,
      folderId: input.domainTag === 'Finance' ? 'folder-finance' : input.domainTag === 'Clinical' ? 'folder-clinical' : null,
      metrics: [
        { name: 'Primary Metric', value: 14.4, unit: 'pts', rawDisplay: '14.4' },
        { name: 'Risk Index', value: 18, unit: '%', rawDisplay: '18%' },
      ],
      rawSnippet: input.combinedRawContent.slice(0, 140),
      hydratedReport: input.hydratedReport,
      redactionMap: input.redactionMap,
    };
    setVaultSessions((prev) => [newSession, ...prev]);
    setLastSavedSessionId(newId);
  }, []);

  return {
    vaultSessions,
    vaultFolders,
    selectedFolderId,
    setSelectedFolderId,
    lastSavedSessionId,
    comparedSession,
    comparisonLabel,
    metricDeltas,
    multiRunComparison,
    activeDiffTopology,
    handleCreateFolder,
    handleRenameFolder,
    handleDeleteFolder,
    handleMoveSessionToFolder,
    handleAssignCurrentSessionFolder,
    handleCompareRuns,
    handleCompareMultipleRuns,
    handleCompareWithCurrent,
    handleDeleteVaultSession,
    handleClearAllVault,
    clearComparison,
    resetSessionVaultState,
    persistCompletedRun,
  };
}

// ─── Safe Export Format & Validation Helpers ─────────────────────────────────
export function formatSharePayload(
  mode: ExportPrivacyMode,
  report: string,
  snapshot: ExportSnapshot | null
): FormattedSharePayload {
  const title = snapshot?.documentTitle || 'PRISM-OS Analysis Brief';
  const redactionMap = snapshot?.redactionMap ?? {};
  let bodyText = report;
  let maskedEntityCount = 0;

  if (mode === 'MASKED_SAFE') {
    for (const [rawVal, placeholder] of Object.entries(redactionMap)) {
      if (rawVal && bodyText.includes(rawVal)) {
        bodyText = bodyText.split(rawVal).join(placeholder);
        maskedEntityCount += 1;
      }
    }
  }

  const subject =
    mode === 'MASKED_SAFE' ? `[PRISM Safe Brief] ${title}` : `[LOCAL PRIVATE] ${title}`;
  const encodedSubject = encodeURIComponent(subject);
  const encodedBody = encodeURIComponent(bodyText.slice(0, 1800));

  return {
    mode,
    subject,
    bodyText,
    maskedEntityCount,
    characterCount: bodyText.length,
    gmailComposeUrl: `mailto:?subject=${encodedSubject}&body=${encodedBody}`,
    whatsappShareUrl: `https://wa.me/?text=${encodedBody}`,
    isGmailOversized: bodyText.length > 1800,
    isWhatsappOversized: bodyText.length > 1500,
  };
}

export function validateExportPayload(
  mode: ExportPrivacyMode,
  text: string,
  redactionMap: Record<string, string> = {}
): ExportValidationResult {
  const findings: ExportValidationFinding[] = [];
  const emailRegex = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
  const phoneRegex = /\b(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/;

  for (const rawKey of Object.keys(redactionMap)) {
    if (rawKey && text.includes(rawKey)) {
      findings.push({
        category: 'KNOWN_RAW_PII',
        code: 'RAW_ENTITY_PRESENT',
        message: `Contains sensitive local value (${redactionMap[rawKey]}).`,
        severity: mode === 'MASKED_SAFE' ? 'block' : 'warn',
      });
    }
  }

  if (emailRegex.test(text)) {
    findings.push({
      category: 'PATTERN_MATCH',
      code: 'EMAIL_DETECTED',
      message: 'Detected an email address in the export text.',
      severity: mode === 'MASKED_SAFE' ? 'block' : 'warn',
    });
  }

  if (phoneRegex.test(text)) {
    findings.push({
      category: 'PATTERN_MATCH',
      code: 'PHONE_DETECTED',
      message: 'Detected a phone number pattern in the export text.',
      severity: mode === 'MASKED_SAFE' ? 'block' : 'warn',
    });
  }

  const hasBlock = findings.some((f) => f.severity === 'block');
  const valid = !hasBlock;

  return {
    valid,
    mode,
    canShareExternally: mode === 'MASKED_SAFE' && valid,
    canDownloadOrCopy: true,
    requiresConfirmation: mode === 'UNMASKED_LOCAL',
    findings,
    limitations:
      mode === 'UNMASKED_LOCAL'
        ? ['Unmasked local mode is intended for private on-device records only.']
        : [],
    summary:
      mode === 'MASKED_SAFE'
        ? valid
          ? 'Safe to share — all known identifiers are masked.'
          : 'Blocked — unmasked identifiers detected.'
        : 'Unmasked local copy — keep strictly private.',
  };
}
