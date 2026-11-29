import { describe, expect, it } from 'vitest';
import { runPrismPipeline, sanitizeTopology } from '../src/lib/prism/engine';
import { buildAnonymizedBenchmarkTopology, extractSubjectRatios } from '../src/lib/prism/benchmarkExtractor';
import { buildRedactedDocument } from '../src/lib/prism/redactor';
import { buildExportPayload } from '../src/lib/prism/exportFormatter';
import { validateExportPayload } from '../src/lib/prism/exportPrivacyValidator';
import { buildPrivacyProof, verifyPrivacyProofBundle } from '../src/lib/prism/privacyProof';

describe('Security Audit Regression Fixes', () => {
  it('P0 #1: scrubs PII from prompt before Stage 2 topology/constraints', async () => {
    const res = await runPrismPipeline({
      rawContent: 'Monthly Burn: $50,000',
      prompt: 'Audit SSN 123-45-6789 for john@acmebiolabs.com with budget $50,000',
      posture: 'vault',
      device: { batteryLevel: 1, networkRttMs: 40, nanoAvailable: false, online: false },
      thresholds: {
        minBatteryForCloud: 0.2,
        maxRttForCloud: 2000,
        vaultForceLocal: true,
        frontierForceCloud: true,
      },
    });

    const topoText = JSON.stringify(res.topology);
    expect(topoText).not.toContain('123-45-6789');
    expect(topoText).not.toContain('john@acmebiolabs.com');
    expect(topoText).not.toContain('$50,000');
  });

  it('P0 #2: benchmarkExtractor ignores NPI/EIN numeric IDs and scrubs orgs in sourceTitle', () => {
    const ratios = extractSubjectRatios(
      'NPI: 1982736450\nEIN: 12-3456789\nGross Margin: 72%',
      ''
    );
    expect(ratios.some((r) => String(r.value).includes('1982736450'))).toBe(false);

    const topo = buildAnonymizedBenchmarkTopology(
      ratios,
      [],
      'Internal Memo for Kestrel Labs Pvt. Ltd. (npi: 1982736450)'
    );
    expect(topo.userProvidedSourceTitle).not.toContain('Kestrel Labs');
    expect(topo.userProvidedSourceTitle).not.toContain('1982736450');
  });

  it('P1 #4: sanitizeTopology normalizes entity.id, entity.type, and relationship.kind', () => {
    const dirty = {
      schema: 'prism-topology-v1' as const,
      entities: [{ id: 'John_123-45-6789', type: 'secret_ssn_type', label: 'Metric: 10%' }],
      relationships: [{ from: 'John_123-45-6789', to: 'John_123-45-6789', kind: 'leaked_john_edge' }],
      constraints: [],
    };
    const clean = sanitizeTopology(dirty, '');
    expect(clean.entities[0]?.id).toBe('node_1');
    expect(clean.entities[0]?.type).toBe('attribute_cluster');
    expect(clean.relationships[0]?.from).toBe('node_1');
    expect(clean.relationships[0]?.kind).toBe('correlates_with');
  });

  it('P1 #10b: redactor masks period-terminated orgs across all occurrences and single-word names', () => {
    const text = 'Company: Acme Inc.\nPatient: Vance\nLater reference to Acme Inc. in footer.';
    const res = buildRedactedDocument(text, null, {
      maskNames: true,
      maskIds: true,
      maskContact: true,
      maskFinancial: true,
    });
    expect(res.redactedText).not.toContain('Acme Inc.');
    expect(res.redactedText).not.toContain('Vance');
  });

  it('P3 #18 & #19: strips single * and _ emphasis without breaking Organization_A and warns on missing context', () => {
    const payload = buildExportPayload({
      mode: 'MASKED_SAFE',
      title: 'Brief',
      hydratedReport: 'Reviewed *Organization_A* and _Person_A_ metrics.',
      redactionMap: {},
    });
    expect(payload.bodyText).toContain('Organization_A');
    expect(payload.bodyText).toContain('Person_A');
    expect(payload.bodyText).not.toContain('*Organization_A*');
    expect(payload.bodyText).not.toContain('_Person_A_');

    const validation = validateExportPayload({ payload });
    expect(validation.valid).toBe(true);
    expect(validation.findings.some((f) => f.code === 'MISSING_VALIDATION_CONTEXT')).toBe(true);
  });

  it('P2 #14: privacyProof flags ISO currency and 2-char redactionMap leaks', async () => {
    const proof = await buildPrivacyProof({
      topology: {
        schema: 'prism-topology-v1',
        entities: [{ id: 'node_1', type: 'financial_attribute', label: 'GE spend USD 50000' }],
        relationships: [],
        constraints: [],
      },
      blueprint: null,
      telemetry: [
        {
          stageName: 'extract-topology',
          inferenceSource: 'ON_DEVICE',
          latencyMs: 5,
          bytesSentToCloud: 0,
          cacheStatus: 'none',
          fallbackUsed: true,
          payloadPreview: '',
        },
        {
          stageName: 'cloud-blueprint',
          inferenceSource: 'IN_CLOUD',
          latencyMs: 10,
          bytesSentToCloud: 50,
          cacheStatus: 'miss',
          fallbackUsed: false,
          payloadPreview: '',
        },
        {
          stageName: 'hydrate-local',
          inferenceSource: 'ON_DEVICE',
          latencyMs: 5,
          bytesSentToCloud: 0,
          cacheStatus: 'none',
          fallbackUsed: true,
          payloadPreview: '',
        },
      ],
      redactionMap: { GE: 'Organization_A' },
    });

    expect(proof.verdict).toBe('WARNING_RESIDUAL_PII');
    const check = await verifyPrivacyProofBundle(proof);
    expect(check.valid).toBe(true);
  });
});
