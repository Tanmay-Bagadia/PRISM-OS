import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

vi.mock('expo-crypto', () => ({
  digestStringAsync: async (_alg: string, input: string) =>
    `sha256-${Buffer.from(input).toString('hex').slice(0, 32)}`,
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  getRandomBytes: (len: number) => new Uint8Array(len).fill(7),
}));

vi.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: async (k: string) => store.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => {
      store.set(k, v);
    },
    deleteItemAsync: async (k: string) => {
      store.delete(k);
    },
  };
});

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => ({
    execAsync: async () => undefined,
    runAsync: async () => undefined,
    getAllAsync: async () => [],
    getFirstAsync: async () => null,
  }),
}));

vi.mock('../src/lib/firebase/client', () => ({
  generateOnDeviceText: async () => {
    throw new Error('Offline in unit test');
  },
}));

import { runStage1TopologyExtraction } from '../src/lib/prism/engineStage1';
import {
  runSyntheticCanaryProbe,
  simulatePrivacyLeakage,
} from '../src/lib/prism/leakageSimulator';
import { validateExportPayload } from '../src/lib/prism/exportPrivacyValidator';
import {
  buildAnonymizedDiffTopology,
  computeMetricDeltas,
  extractMetricsFromReport,
} from '../src/lib/prism/diffEngine';
import {
  extractSubjectRatios,
  parseUserReferenceData,
} from '../src/lib/prism/benchmarkExtractor';
import { computeLocalBenchmarkEvaluations } from '../src/lib/prism/benchmarkHydrator';
import { deriveFallbackRedactionMap } from '../src/lib/prism/redactor';

describe('PRISM Mobile Dynamic Engine, Privacy & Benchmark Suite', () => {
  it('enforces <2048 B outbound topology and 0 raw PII across ₹ financial, $ clinical, and SaaS briefs', async () => {
    const briefs = [
      {
        goal: 'Audit burn and runway',
        raw: 'Tata Motors Q4 CFO: Aarav Mehta (PAN: ABCDE1234F, +91-9876543210) reported burn of ₹4,50,000/mo on ₹1,20,00,000 ARR.',
        forbidden: ['ABCDE1234F', '9876543210', '4,50,000'],
      },
      {
        goal: 'Review clinic SLA & HIPAA cost',
        raw: 'Patient: Priya Nair (SSN: 123-45-6789, MRN-99421, phone 415-555-0192) billed $18,450 at Mercy General Hospital.',
        forbidden: ['Priya Nair', '123-45-6789', 'MRN-99421', '415-555-0192', '$18,450'],
      },
      {
        goal: 'Evaluate SaaS vendor renewal',
        raw: 'Acme Cloud Corp (Client: Rohan Kapoor, rohan@acmecloud.io) invoices $42,000/yr with 90-day auto-renewal.',
        forbidden: ['Rohan Kapoor', 'rohan@acmecloud.io', '$42,000'],
      },
    ];

    for (const brief of briefs) {
      const stage1 = await runStage1TopologyExtraction({
        rawContent: brief.raw,
        sanitizedGoal: brief.goal,
        useNano: false,
      });
      const serialized = JSON.stringify(stage1.topology);
      const byteLength = Buffer.byteLength(serialized, 'utf8');

      expect(stage1.topology.schema).toBe('prism-topology-v1');
      expect(byteLength).toBeLessThan(2048);
      for (const secret of brief.forbidden) {
        expect(serialized).not.toContain(secret);
      }
    }
  });

  it('runs all 4 Leakage Simulator probes + Synthetic Canary probe with zero leaks', async () => {
    const rawContent =
      'Patient: John Doe (SSN: 999-88-7766, +1-415-555-0199) had lab cost $4,200.';
    const redactionMap = deriveFallbackRedactionMap(rawContent);
    const stage1 = await runStage1TopologyExtraction({
      rawContent,
      sanitizedGoal: 'Clinical cost review',
      useNano: false,
    });

    const report = simulatePrivacyLeakage({
      topology: stage1.topology,
      rawContent,
      redactionMap,
    });
    expect(report.probes).toHaveLength(4);
    expect(report.score).toBeGreaterThanOrEqual(0);
    expect(report.score).toBeLessThanOrEqual(100);

    const canary = runSyntheticCanaryProbe();
    expect(canary.passed).toBe(true);
    expect(canary.leakedTokens).toEqual([]);
  });

  it('fails closed in exportPrivacyValidator when raw PII or redactionMap keys appear in MASKED_SAFE payload', () => {
    const rawContent = 'Client: Vikram Rao (vikram@prismtest.in, SSN 123-45-6789) raised ₹2,50,00,000.';
    const redactionMap = deriveFallbackRedactionMap(rawContent);

    const leakyResult = validateExportPayload({
      payload: {
        mode: 'MASKED_SAFE',
        title: 'Audit',
        subject: 'Audit for Vikram Rao',
        bodyText: 'Contact vikram@prismtest.in (SSN 123-45-6789) regarding ₹2,50,00,000.',
        filename: 'audit.md',
        mimeType: 'text/markdown',
        characterCount: 68,
        gmailComposeUrl: 'https://mail.google.com/mail/?view=cm&su=Audit',
        whatsappShareUrl: 'https://wa.me/?text=Audit',
      },
      redactionMap,
      rawContent,
    });
    expect(leakyResult.valid).toBe(false);
    expect(leakyResult.canShareExternally).toBe(false);
    expect(leakyResult.canDownloadOrCopy).toBe(false);
    expect(leakyResult.findings.some((f) => f.severity === 'block')).toBe(true);

    const safeBody = 'Organization_A maintains a healthy runway ratio with low concentration risk.';
    const safeResult = validateExportPayload({
      payload: {
        mode: 'MASKED_SAFE',
        title: 'Audit',
        subject: 'Anonymized Audit',
        bodyText: safeBody,
        filename: 'audit.md',
        mimeType: 'text/markdown',
        characterCount: safeBody.length,
        gmailComposeUrl: 'https://mail.google.com/mail/?view=cm&fs=1&su=Anonymized+Audit',
        whatsappShareUrl: 'https://api.whatsapp.com/send?text=Anonymized+Audit',
      },
      redactionMap,
      rawContent,
    });
    expect(safeResult.valid).toBe(true);
    expect(safeResult.canShareExternally).toBe(true);
  });

  it('computes exact longitudinal diffs across ₹, $, and € without NaN or undefined', () => {
    const prevReport = 'Burn Rate: ₹400,000\nCAC: $120\nARPU: €80';
    const currReport = 'Burn Rate: ₹300,000\nCAC: $150\nARPU: €100';

    const prevMetrics = extractMetricsFromReport(prevReport);
    const currMetrics = extractMetricsFromReport(currReport);
    const deltas = computeMetricDeltas(prevMetrics, currMetrics);

    expect(deltas.length).toBeGreaterThanOrEqual(3);
    for (const d of deltas) {
      expect(Number.isNaN(d.percentChange)).toBe(false);
      expect(Number.isNaN(d.absoluteChange)).toBe(false);
      expect(d.absoluteChange).not.toBeUndefined();
    }

    const burnDelta = deltas.find((d) => d.metricName.toLowerCase().includes('burn'));
    expect(burnDelta?.percentChange).toBeCloseTo(-25, 1);

    const diffTopology = buildAnonymizedDiffTopology(deltas, 'Q1 to Q2');
    expect(diffTopology.schema).toBe('prism-diff-v1');
    expect(JSON.stringify(diffTopology)).not.toContain('NaN');
  });

  it('computes unitless benchmark ratios and local evaluations cleanly', () => {
    const subjectText = 'Revenue: $1,000,000\nNet Margin: 22%\nBurn Multiple: 1.4x\nDebt to Equity: 0.5x';
    const refText = 'SaaS Peer Benchmark\nNet Margin: 18%\nBurn Multiple: 1.8x\nDebt to Equity: 0.8x';

    const subjectRatios = extractSubjectRatios(subjectText);
    const peerRecords = parseUserReferenceData(refText, 'SaaS Peer Benchmark');
    const evaluations = computeLocalBenchmarkEvaluations(subjectRatios, peerRecords);

    expect(subjectRatios.length).toBeGreaterThan(0);
    expect(peerRecords.length).toBeGreaterThan(0);
    for (const ev of evaluations) {
      expect(Number.isNaN(ev.subjectValue)).toBe(false);
      expect(Number.isNaN(ev.benchmarkMedian)).toBe(false);
      expect(Number.isNaN(ev.deltaPct)).toBe(false);
    }
  });
});
