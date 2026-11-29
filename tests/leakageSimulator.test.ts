import { describe, expect, it } from 'vitest';
import {
  runSyntheticCanaryProbe,
  simulatePrivacyLeakage,
} from '../src/lib/prism/leakageSimulator';
import type { AbstractTopology } from '../src/types/prism';
import type { BenchmarkTopology } from '../src/types/benchmark';

const CLEAN_TOPOLOGY: AbstractTopology = {
  schema: 'prism-topology-v1',
  entities: [
    { id: 'node_1', type: 'company', label: 'Company_A' },
    { id: 'node_2', type: 'financial_metric', label: 'Metric_1: Burn Rate' },
  ],
  relationships: [{ from: 'node_1', to: 'node_2', kind: 'reports' }],
  constraints: ['Evaluate capital runway'],
};

const LEAKY_QUASI_TOPOLOGY: AbstractTopology = {
  schema: 'prism-topology-v1',
  entities: [
    {
      id: 'node_1',
      type: 'company',
      label:
        'Bengaluru Autonomous Oncology Diagnostics Entity_A Series C 2021 founded 14.37% margin',
    },
    {
      id: 'node_2',
      type: 'financial_metric',
      label: 'Metric_1: 18.75 months tenure with 42.85% churn across Q3 2024',
    },
  ],
  relationships: [{ from: 'node_1', to: 'node_2', kind: 'reports' }],
  constraints: [
    'Subject incorporated in Delaware under SEBI oversight with 98.6% institutional ownership',
  ],
};

describe('Privacy Leakage Simulator', () => {
  it('scores a clean abstract topology as LOW risk', () => {
    const report = simulatePrivacyLeakage({ topology: CLEAN_TOPOLOGY });

    expect(report.overallRisk).toBe('LOW');
    expect(report.score).toBeLessThanOrEqual(25);
    expect(report.entityCount).toBe(2);
    expect(report.topologyBytes).toBeGreaterThan(0);
    expect(report.probes).toHaveLength(4);
    expect(report.probes.every((p) => p.risk === 'LOW')).toBe(true);
  });

  it('flags quasi-identifier singularity and semantic label inference as HIGH risk', () => {
    const benchmarkTopology: BenchmarkTopology = {
      schema: 'prism-benchmark-v1',
      userProvidedSourceTitle: 'Confidential Bengaluru Series C Cohort Benchmark',
      subjectRatios: [
        { ratioKey: 'burn_ratio', label: 'Burn Ratio', value: 14.37, unit: '%' },
      ],
      referenceMetrics: [],
    };

    const report = simulatePrivacyLeakage({
      topology: LEAKY_QUASI_TOPOLOGY,
      benchmarkTopology,
    });

    expect(report.overallRisk).toBe('HIGH');
    expect(report.score).toBeGreaterThan(60);

    const quasiProbe = report.probes.find((p) => p.id === 'QUASI_IDENTIFIER_SINGULARITY');
    const semanticProbe = report.probes.find((p) => p.id === 'SEMANTIC_LABEL_INFERENCE');
    expect(quasiProbe?.risk).toBe('HIGH');
    expect(semanticProbe?.risk).toBe('HIGH');
  });

  it('flags residual PII and redactionMap leaks in outbound topology', () => {
    const leakyTopology: AbstractTopology = {
      schema: 'prism-topology-v1',
      entities: [{ id: 'node_1', type: 'company', label: 'Acme BioMed Corp' }],
      relationships: [],
      constraints: ['Contact: owner@acmebiomed.example'],
    };

    const report = simulatePrivacyLeakage({
      topology: leakyTopology,
      redactionMap: { 'Acme BioMed Corp': '[ORGANIZATION_A]' },
    });

    expect(report.overallRisk).toBe('HIGH');
    expect(report.score).toBeGreaterThan(60);
    const residualProbe = report.probes.find((p) => p.id === 'RESIDUAL_BOUNDARY_CHECK');
    expect(residualProbe?.risk).toBe('HIGH');
  });

  it('handles null topology cleanly with zero bytes and LOW risk', () => {
    const report = simulatePrivacyLeakage({ topology: null });

    expect(report.overallRisk).toBe('LOW');
    expect(report.score).toBe(0);
    expect(report.topologyBytes).toBe(0);
    expect(report.entityCount).toBe(0);
    expect(report.probes).toHaveLength(4);
    expect(report.reidentificationRiskNote.toLowerCase()).toContain('no outbound topology');
  });

  it('passes runSyntheticCanaryProbe with 0 leaked tokens', () => {
    const result = runSyntheticCanaryProbe();

    expect(result.passed).toBe(true);
    expect(result.leakedTokens).toEqual([]);
    expect(result.sanitizedPreview).not.toContain('Canary BioMed');
    expect(result.sanitizedPreview).not.toContain('999-88-7766');
    expect(result.sanitizedPreview).not.toContain('4,50,000');
  });
});
