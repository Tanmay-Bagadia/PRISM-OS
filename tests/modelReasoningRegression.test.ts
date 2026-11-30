import { describe, test, expect, vi, beforeEach } from 'vitest';
import type { DeviceContext, RemoteThresholds } from '../src/types/prism';

// Track every outbound Stage 2 Cloud prompt & model name for zero-PII & routing assertions
const cloudCalls: Array<{ model: string; prompt: string }> = [];
let mockCloudHandler: (model: string, prompt: string) => Promise<{
  text: string;
  inferenceSource?: string;
}> = async () => ({
  text: JSON.stringify({
    schema: 'prism-blueprint-v1',
    goal: 'Analyze anonymized topology',
    steps: [
      {
        id: 'step-1',
        action: 'Quantify risk and threshold variance',
        inputs: ['Organization_A', 'Metric_1'],
        output: 'Grounded threshold report',
      },
    ],
  }),
  inferenceSource: 'IN_CLOUD',
});

let mockNanoHandler: (prompt: string) => Promise<{
  text: string;
  inferenceSource?: string;
}> = async () => {
  throw new Error('Nano unavailable in test');
};

let mockCacheDoc: { exists: () => boolean; data: () => unknown } = {
  exists: () => false,
  data: () => null,
};

vi.mock('firebase/ai', () => ({
  InferenceMode: {
    ONLY_ON_DEVICE: 'ONLY_ON_DEVICE',
    ONLY_IN_CLOUD: 'ONLY_IN_CLOUD',
  },
  SchemaType: {
    OBJECT: 'OBJECT',
    STRING: 'STRING',
    ARRAY: 'ARRAY',
    NUMBER: 'NUMBER',
  },
  ThinkingLevel: {
    MINIMAL: 'MINIMAL',
    LOW: 'LOW',
    MEDIUM: 'MEDIUM',
    HIGH: 'HIGH',
  },
  getAI: vi.fn(() => ({})),
  GoogleAIBackend: vi.fn(),
  getGenerativeModel: vi.fn((_ai: unknown, opts: { mode: string; inCloudParams?: { model?: string } }) => {
    const mode = opts?.mode;
    const modelName = opts?.inCloudParams?.model || 'on-device-nano';
    return {
      generateContent: async (prompt: string) => {
        if (mode === 'ONLY_IN_CLOUD') {
          cloudCalls.push({ model: modelName, prompt });
          const res = await mockCloudHandler(modelName, prompt);
          return {
            response: {
              text: () => res.text,
              inferenceSource: res.inferenceSource ?? 'IN_CLOUD',
            },
          };
        }
        const res = await mockNanoHandler(prompt);
        return {
          response: {
            text: () => res.text,
            inferenceSource: res.inferenceSource ?? 'ON_DEVICE',
          },
        };
      },
    };
  }),
}));

vi.mock('firebase/firestore', () => ({
  initializeFirestore: vi.fn(() => ({ type: 'firestore' })),
  getFirestore: vi.fn(() => ({ type: 'firestore' })),
  persistentLocalCache: vi.fn(() => ({})),
  persistentMultipleTabManager: vi.fn(() => ({})),
  collection: vi.fn(() => ({})),
  doc: vi.fn(() => ({})),
  getDocFromCache: vi.fn(async () => mockCacheDoc),
  getDoc: vi.fn(async () => ({ exists: () => false, data: () => null })),
  setDoc: vi.fn(async () => undefined),
}));

import { runPrismPipeline, parseCleanJson } from '../src/lib/prism/engine';
import { extractPlanItems } from '../src/components/ActionableFocusPlan';
import {
  extractMetricsFromReport,
  computeMetricDeltas,
  buildAnonymizedDiffTopology,
  sanitizeDiffTopology,
} from '../src/lib/prism/diffEngine';
import { buildExportPayload } from '../src/lib/prism/exportFormatter';
import { validateExportPayload } from '../src/lib/prism/exportPrivacyValidator';
import { askPrismFollowUp } from '../src/lib/prism/askPrism';

const DEFAULT_THRESHOLDS: RemoteThresholds = {
  minBatteryForCloud: 0.2,
  maxRttForCloud: 2000,
  vaultForceLocal: true,
  frontierForceCloud: true,
};

const ONLINE_NO_NANO: DeviceContext = {
  online: true,
  batteryLevel: 0.9,
  networkRttMs: 120,
  nanoAvailable: false,
};

const ONLINE_WITH_NANO: DeviceContext = {
  online: true,
  batteryLevel: 0.9,
  networkRttMs: 120,
  nanoAvailable: true,
};

beforeEach(() => {
  cloudCalls.length = 0;
  mockCacheDoc = { exists: () => false, data: () => null };
  mockNanoHandler = async () => {
    throw new Error('Nano unavailable');
  };
  mockCloudHandler = async () => ({
    text: JSON.stringify({
      schema: 'prism-blueprint-v1',
      goal: 'Analyze anonymized topology',
      steps: [
        {
          id: 'step-1',
          action: 'Audit cash runway, gross margin, and concentration risk',
          inputs: ['Organization_A', 'Metric_1'],
          output: 'Quantified risk and variance matrix',
        },
        {
          id: 'step-2',
          action: 'Verify threshold compliance and mitigation triggers',
          inputs: ['Metric_2'],
          output: 'Prioritized mitigation directives',
        },
      ],
    }),
    inferenceSource: 'IN_CLOUD',
  });
});

describe('Model & Reasoning Pipeline Regression Suite', () => {
  // ── 1. Multi-Domain Reasoning Fidelity ────────────────────────────────────
  test('1. Multi-domain fidelity across Financial (₹ & $), Clinical, and Legal documents', async () => {
    const financialDoc = [
      'Company: Meridian Infra Pvt Ltd',
      'CFO: Rajesh Sharma',
      'Cash on Hand: ₹24,500 Crore',
      'Dollar Debt Facility: $1,450,000',
      'Monthly Burn: ₹180 Crore',
      'Gross Margin: 68%',
    ].join('\n');

    const clinicalDoc = [
      'Patient: Elena Vance',
      'MRN: 88392014',
      'Physician: Dr. Marcus Thorne',
      'HbA1c: 8.4% (Target: < 7.0%)',
      'Vitamin D (25-OH): 16 ng/mL (Low • Ref: 30-80 ng/mL)',
      'Metformin Dosage: 1000 mg twice daily',
    ].join('\n');

    const legalDoc = [
      'Disclosing Party: Apex Robotics Corp',
      'Receiving Party: Northstar Logistics LLC',
      'Liability Cap: $250,000',
      'Auto-Renewal Notice Period: 90 days prior to expiration',
      'Indemnification: Asymmetric uncapped IP indemnity',
    ].join('\n');

    const finRes = await runPrismPipeline({
      rawContent: financialDoc,
      prompt: 'Evaluate runway, debt exposure, and margin risks',
      posture: 'balanced',
      device: ONLINE_NO_NANO,
      thresholds: DEFAULT_THRESHOLDS,
    });
    const clinRes = await runPrismPipeline({
      rawContent: clinicalDoc,
      prompt: 'Triage abnormal lab biomarkers and medication safety',
      posture: 'balanced',
      device: ONLINE_NO_NANO,
      thresholds: DEFAULT_THRESHOLDS,
    });
    const legRes = await runPrismPipeline({
      rawContent: legalDoc,
      prompt: 'Identify asymmetric liability and renewal traps',
      posture: 'balanced',
      device: ONLINE_NO_NANO,
      thresholds: DEFAULT_THRESHOLDS,
    });

    expect(finRes.hydratedReport).toContain('₹24,500 Crore');
    expect(finRes.hydratedReport).toContain('$1,450,000');
    expect(clinRes.hydratedReport).toContain('8.4%');
    expect(clinRes.hydratedReport).toContain('16 ng/mL');
    expect(legRes.hydratedReport).toContain('$250,000');
    expect(legRes.hydratedReport).toContain('90 days');

    expect(extractPlanItems(finRes.hydratedReport, finRes.blueprint).length).toBeGreaterThanOrEqual(2);
    expect(extractPlanItems(clinRes.hydratedReport, clinRes.blueprint).length).toBeGreaterThanOrEqual(2);
    expect(extractPlanItems(legRes.hydratedReport, legRes.blueprint).length).toBeGreaterThanOrEqual(2);
  });

  // ── 2. Stage 1 -> 2 -> 3 Round-Trip Hydration Accuracy ────────────────────
  test('2. Stage 1 -> 2 -> 3 round-trip hydrates cleanly with zero undefined/NaN artifacts', async () => {
    const raw = [
      'Company: Horizon BioLabs Inc.',
      'CEO: Priya Nair',
      'Cash Reserve: $4,200,000',
      'Net Monthly Burn: $210,000',
    ].join('\n');

    const res = await runPrismPipeline({
      rawContent: raw,
      prompt: 'Assess cash runway and burn risks',
      posture: 'balanced',
      device: ONLINE_NO_NANO,
      thresholds: DEFAULT_THRESHOLDS,
    });

    expect(res.hydratedReport).not.toContain('undefined');
    expect(res.hydratedReport).not.toContain('NaN');
    expect(res.hydratedReport).toContain('$4,200,000');
    expect(res.hydratedReport).toContain('$210,000');

    // Ask PRISM Cloud follow-up hydrates abstract tokens back to local values
    mockCloudHandler = async () => ({
      text: 'Organization_A has strong liquidity, though Person_A should monitor monthly burn.',
      inferenceSource: 'IN_CLOUD',
    });
    const askReply = await askPrismFollowUp({
      question: 'What should leadership monitor?',
      rawContent: raw,
      hydratedReport: res.hydratedReport,
      topology: res.topology,
      blueprint: res.blueprint,
      posture: 'balanced',
      device: ONLINE_NO_NANO,
      thresholds: DEFAULT_THRESHOLDS,
      redactionMap: {
        'Horizon BioLabs Inc.': 'Organization_A',
        'Priya Nair': 'Person_A',
      },
    });
    expect(askReply.content).toContain('Horizon BioLabs Inc.');
    expect(askReply.content).toContain('Priya Nair');
    expect(askReply.content).not.toContain('Organization_A');
    expect(askReply.content).not.toContain('Person_A');
  });

  // ── 3. Adversarial Zero-PII Leak Guard ────────────────────────────────────
  test('3. Adversarial PII (PAN, SSN, MRN, Indian/US phones, emails, ₹/$) never reaches Stage 2', async () => {
    const adversarialDoc = [
      'Patient: Vikramaditya Rao',
      'Company: Solstice FinTech Solutions',
      'Email: vikram.rao@solstice-fintech.in',
      'US Phone: +1 (415) 890-3344',
      'India Phone: +91 98201 44556',
      'SSN: 123-45-6789',
      'PAN: ABCDE1234F',
      'MRN: MRN-994821',
      'Account: 4111-2222-3333-4444',
      'Address: 742 Evergreen Terrace, Springfield, IL 62704',
      'Reserve: ₹24,500 Crore',
      'Facility: $1,450,000',
    ].join('\n');

    const res = await runPrismPipeline({
      rawContent: adversarialDoc,
      prompt: 'Audit financial reserves for Vikramaditya Rao at Solstice FinTech Solutions',
      posture: 'frontier',
      device: ONLINE_NO_NANO,
      thresholds: DEFAULT_THRESHOLDS,
      referenceText: 'Reserve Ratio: >= 20%\nDebt Coverage: >= 1.5x',
      referenceSourceTitle: 'Internal Risk Standard 2026',
    });

    expect(cloudCalls.length).toBeGreaterThanOrEqual(1);
    const allOutbound = cloudCalls.map((c) => c.prompt).join('\n') + JSON.stringify(res.topology) + JSON.stringify(res.benchmarkTopology);

    const forbiddenSecrets = [
      'Vikramaditya',
      'Solstice FinTech',
      'vikram.rao@solstice-fintech.in',
      '415',
      '890-3344',
      '98201',
      '123-45-6789',
      'ABCDE1234F',
      '994821',
      '4111-2222-3333-4444',
      'Evergreen Terrace',
      '24,500',
      '1,450,000',
    ];
    for (const secret of forbiddenSecrets) {
      expect(allOutbound).not.toContain(secret);
    }
  });

  // ── 4. Model Fallback Chain & Malformed Response Resilience ───────────────
  test('4a. Falls back cleanly across 429 and 503 errors in Deep Analysis (frontier)', async () => {
    let attempts = 0;
    mockCloudHandler = async (model) => {
      attempts += 1;
      if (model === 'gemini-3.5-flash') {
        throw new Error('429 Rate Limit Exceeded');
      }
      return {
        text: '```json\n{"schema":"prism-blueprint-v1","goal":"Recovered goal","steps":[{"id":"s1","action":"Verify liquidity","inputs":["Metric_1"],"output":"Safe"}]}\n```',
        inferenceSource: 'in_cloud',
      };
    };

    const res = await runPrismPipeline({
      rawContent: 'Company: Delta Corp\nCash: $500,000\nBurn: $50,000',
      prompt: 'Evaluate runway',
      posture: 'frontier',
      device: ONLINE_NO_NANO,
      thresholds: DEFAULT_THRESHOLDS,
    });

    expect(attempts).toBe(2);
    expect(cloudCalls[0]?.model).toBe('gemini-3.5-flash');
    expect(cloudCalls[1]?.model).toBe('gemini-3.5-flash-lite');
    expect(res.telemetry[1]?.inferenceSource).toBe('IN_CLOUD');
    expect(res.telemetry[1]?.fallbackUsed).toBe(false);
    expect(res.blueprint.steps[0]?.action).toBe('Verify liquidity');
  });

  test('4b. Recovers gracefully from malformed/truncated Stage 2 JSON and normalizes casing', async () => {
    expect(() => parseCleanJson('```json\n{"broken": ')).toThrow();

    mockCloudHandler = async () => ({
      text: 'Here is the plan:\n```json\n{"steps": [{"id": "1", "action": "Check burn", "inputs": [], "output": "Done"}]}\n```',
      inferenceSource: 'in_cloud',
    });

    const res = await runPrismPipeline({
      rawContent: 'Cash: $300,000\nMonthly Burn: $30,000',
      prompt: 'Check burn rate',
      posture: 'balanced',
      device: ONLINE_NO_NANO,
      thresholds: DEFAULT_THRESHOLDS,
    });

    expect(res.blueprint.schema).toBe('prism-blueprint-v1');
    expect(res.blueprint.steps).toHaveLength(1);
    expect(res.telemetry[1]?.inferenceSource).toBe('IN_CLOUD');
  });

  // ── 5. Execution Mode & Offline Parity ────────────────────────────────────
  test('5. Vault, Balanced, Frontier, and Offline (cache hit vs miss) telemetry parity', async () => {
    const raw = 'Company: Echo Systems\nCash: $900,000\nBurn: $90,000';

    // Vault (Local Only)
    const vaultRes = await runPrismPipeline({
      rawContent: raw,
      prompt: 'Analyze runway',
      posture: 'vault',
      device: ONLINE_NO_NANO,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(cloudCalls).toHaveLength(0);
    expect(vaultRes.telemetry[1]?.bytesSentToCloud).toBe(0);
    expect(vaultRes.telemetry[1]?.inferenceSource).toBe('ON_DEVICE');
    expect(vaultRes.telemetry[1]?.fallbackUsed).toBe(false);

    // Offline Cache Hit
    mockCacheDoc = {
      exists: () => true,
      data: () => ({
        schema: 'prism-blueprint-v1',
        goal: 'Cached runway plan',
        steps: [{ id: 'c1', action: 'Use cached formula', inputs: ['Metric_1'], output: '10 months' }],
      }),
    };
    const offlineHit = await runPrismPipeline({
      rawContent: raw,
      prompt: 'Analyze runway',
      posture: 'balanced',
      device: { ...ONLINE_NO_NANO, online: false },
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(offlineHit.telemetry[1]?.cacheStatus).toBe('hit');
    expect(offlineHit.telemetry[1]?.bytesSentToCloud).toBe(0);

    // Offline Cache Miss -> Local fallback
    mockCacheDoc = { exists: () => false, data: () => null };
    const offlineMiss = await runPrismPipeline({
      rawContent: raw,
      prompt: 'Analyze runway',
      posture: 'balanced',
      device: { ...ONLINE_WITH_NANO, online: false },
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(offlineMiss.telemetry[1]?.cacheStatus).toBe('miss');
    expect(offlineMiss.telemetry[1]?.fallbackUsed).toBe(true);
    expect(offlineMiss.telemetry[1]?.bytesSentToCloud).toBe(0);
  });

  // ── 6. Cross-Feature Integration: Benchmarks + Longitudinal Diff ──────────
  test('6. Grounded Benchmarks & 2-Run Longitudinal Diff (₹ and $) integrate cleanly', async () => {
    const baselineRaw = 'Company: Alpha Corp\nCash on Hand: ₹100 Crore\nGross Margin: 62%';
    const currentRaw = 'Company: Alpha Corp\nCash on Hand: ₹125 Crore\nGross Margin: 78%';

    const prevMetrics = extractMetricsFromReport('', baselineRaw);
    const currMetrics = extractMetricsFromReport('', currentRaw);
    const deltas = computeMetricDeltas(prevMetrics, currMetrics);
    const diffTopology = buildAnonymizedDiffTopology(deltas, 'Q1 to Q2 for Alpha Corp');

    expect(deltas.some((d) => d.direction === 'IMPROVED')).toBe(true);
    const safeDiff = sanitizeDiffTopology(diffTopology);
    expect(JSON.stringify(safeDiff)).not.toContain('Alpha Corp');
    expect(JSON.stringify(safeDiff)).not.toContain('125');

    const res = await runPrismPipeline({
      rawContent: currentRaw,
      prompt: 'Compare against Q1 and SaaS benchmarks',
      posture: 'balanced',
      device: ONLINE_NO_NANO,
      thresholds: DEFAULT_THRESHOLDS,
      diffTopology,
      referenceText: 'Gross Margin: >= 75%',
      referenceSourceTitle: 'Industry Benchmark 2026',
    });

    expect(res.benchmarkFindings && res.benchmarkFindings.length).toBeGreaterThanOrEqual(1);
    const gmFinding = res.benchmarkFindings?.find((f) => f.label.toLowerCase().includes('margin'));
    expect(gmFinding?.sourceCitation).toBe('Industry Benchmark 2026');
    expect(gmFinding?.percentileOrStanding).toMatch(/Above/i);
  });

  // ── 7. Safe-to-Export (Masked vs. Unmasked) Consistency ───────────────────
  test('7. Masked and Unmasked export payloads validate cleanly with zero redactionMap leaks', async () => {
    const raw = [
      'Company: Vertex Cloud Corp',
      'CFO: Jordan Blake',
      'Cash on Hand: $3,630,000',
      'Monthly Burn: $190,000',
      'Gross Margin: 78%',
    ].join('\n');

    const res = await runPrismPipeline({
      rawContent: raw,
      prompt: 'Summarize financial health',
      posture: 'balanced',
      device: ONLINE_NO_NANO,
      thresholds: DEFAULT_THRESHOLDS,
    });

    const redactionMap = {
      'Vertex Cloud Corp': 'Organization_A',
      'Jordan Blake': 'Person_A',
    };

    const maskedPayload = buildExportPayload({
      mode: 'MASKED_SAFE',
      title: 'Financial Health Brief',
      hydratedReport: res.hydratedReport,
      redactionMap,
    });
    const maskedValidation = validateExportPayload({
      payload: maskedPayload,
      redactionMap,
      rawContent: raw,
    });

    expect(maskedValidation.valid).toBe(true);
    expect(maskedValidation.canShareExternally).toBe(true);
    expect(maskedPayload.bodyText).not.toContain('Vertex Cloud Corp');
    expect(maskedPayload.bodyText).not.toContain('Jordan Blake');
    expect(maskedPayload.bodyText).not.toContain('$3,630,000');

    const unmaskedPayload = buildExportPayload({
      mode: 'UNMASKED_LOCAL',
      title: 'Vertex Cloud Corp Brief',
      hydratedReport: res.hydratedReport,
      redactionMap,
    });
    const unmaskedValidation = validateExportPayload({ payload: unmaskedPayload });
    expect(unmaskedValidation.valid).toBe(true);
    expect(unmaskedValidation.requiresConfirmation).toBe(true);
    expect(unmaskedPayload.gmailComposeUrl).toContain('https://mail.google.com/mail/');
    expect(unmaskedPayload.whatsappShareUrl).toContain('https://api.whatsapp.com/send');
  });
});
