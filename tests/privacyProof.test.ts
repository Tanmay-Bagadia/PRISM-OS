import { describe, expect, it } from 'vitest';
import { buildPrivacyProof, verifyPrivacyProofBundle } from '../src/lib/prism/privacyProof';
import type { AbstractTopology, ReasoningBlueprint, StageTelemetry } from '../src/types/prism';

const CLEAN_TOPOLOGY: AbstractTopology = {
  schema: 'prism-topology-v1',
  entities: [{ id: 'node_1', type: 'financial_attribute', label: 'Organization_A: Metric_1' }],
  relationships: [],
  constraints: ['Evaluate capital runway'],
};

const SAMPLE_BLUEPRINT: ReasoningBlueprint = {
  schema: 'prism-blueprint-v1',
  goal: 'Evaluate runway',
  steps: [{ id: 's1', action: 'Check ratio', inputs: ['node_1'], output: 'Summary' }],
};

const CLOUD_TELEMETRY: StageTelemetry[] = [
  {
    stageName: 'extract-topology',
    inferenceSource: 'ON_DEVICE',
    latencyMs: 12,
    bytesSentToCloud: 0,
    cacheStatus: 'none',
    fallbackUsed: true,
    payloadPreview: '...',
  },
  {
    stageName: 'cloud-blueprint',
    inferenceSource: 'IN_CLOUD',
    latencyMs: 240,
    bytesSentToCloud: 180,
    cacheStatus: 'miss',
    fallbackUsed: false,
    payloadPreview: '...',
  },
  {
    stageName: 'hydrate-local',
    inferenceSource: 'ON_DEVICE',
    latencyMs: 15,
    bytesSentToCloud: 0,
    cacheStatus: 'none',
    fallbackUsed: true,
    payloadPreview: '...',
  },
];

describe('Privacy Proof System', () => {
  it('returns NO_RUN with zero fake telemetry when no run has executed', async () => {
    const proof = await buildPrivacyProof({
      topology: null,
      blueprint: null,
      telemetry: null,
    });

    expect(proof.schema).toBe('prism-privacy-proof-v1');
    expect(proof.verdict).toBe('NO_RUN');
    expect(proof.totalLatencyMs).toBe(0);
    expect(proof.cloudBytesSent).toBe(0);
    expect(proof.topologyHash).toBeNull();
    expect(proof.checks).toHaveLength(0);
  });

  it('verifies clean cloud run with real SHA-256 digests and passes bundle verification', async () => {
    const proof = await buildPrivacyProof({
      runId: 'run_123',
      topology: CLEAN_TOPOLOGY,
      blueprint: SAMPLE_BLUEPRINT,
      telemetry: CLOUD_TELEMETRY,
      activeFileNames: ['q3.txt'],
      rawContentBytes: 1024,
      redactionMap: { 'Acme BioLabs Inc.': 'Organization_A' },
    });

    expect(proof.verdict).toBe('VERIFIED_ZERO_PII');
    expect(proof.localBytesKept).toBe(1024);
    expect(proof.cloudBytesSent).toBe(180);
    expect(proof.totalLatencyMs).toBe(267);
    expect(proof.topologyHash).toMatch(/^sha256:[a-f0-9]{64}$/);
    expect(proof.proofDigest).toMatch(/^sha256:[a-f0-9]{64}$/);
    expect(proof.checks.every((c) => c.passed)).toBe(true);

    const verification = await verifyPrivacyProofBundle(proof);
    expect(verification.valid).toBe(true);
  });

  it('returns VERIFIED_LOCAL_ONLY when all stages send 0 bytes to cloud', async () => {
    const localTelemetry = CLOUD_TELEMETRY.map((s) => ({
      ...s,
      inferenceSource: 'ON_DEVICE' as const,
      bytesSentToCloud: 0,
    }));
    const proof = await buildPrivacyProof({
      topology: CLEAN_TOPOLOGY,
      blueprint: SAMPLE_BLUEPRINT,
      telemetry: localTelemetry,
      rawContentBytes: 512,
    });

    expect(proof.verdict).toBe('VERIFIED_LOCAL_ONLY');
    expect(proof.cloudBytesSent).toBe(0);
  });

  it('flags WARNING_RESIDUAL_PII when outbound topology leaks PII or redactionMap entity', async () => {
    const leakyTopology: AbstractTopology = {
      schema: 'prism-topology-v1',
      entities: [{ id: 'node_1', type: 'person', label: 'Acme BioLabs Inc. — 123-45-6789' }],
      relationships: [],
      constraints: [],
    };
    const proof = await buildPrivacyProof({
      topology: leakyTopology,
      blueprint: SAMPLE_BLUEPRINT,
      telemetry: CLOUD_TELEMETRY,
      redactionMap: { 'Acme BioLabs Inc.': 'Organization_A' },
    });

    expect(proof.verdict).toBe('WARNING_RESIDUAL_PII');
    expect(proof.rawPiiLeakCount).toBeGreaterThan(0);
    expect(proof.checks.find((c) => c.id === 'ZERO_PII_WIRE_SCAN')?.passed).toBe(false);
  });

  it('detects tampering when a downloaded proof bundle is modified', async () => {
    const proof = await buildPrivacyProof({
      topology: CLEAN_TOPOLOGY,
      blueprint: SAMPLE_BLUEPRINT,
      telemetry: CLOUD_TELEMETRY,
      rawContentBytes: 800,
    });

    const tampered = { ...proof, cloudBytesSent: 0 };
    const result = await verifyPrivacyProofBundle(tampered);
    expect(result.valid).toBe(false);
  });
});
