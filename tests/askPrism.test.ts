import { describe, expect, it } from 'vitest';
import {
  askPrismFollowUp,
  extractGroundedCitations,
} from '../src/lib/prism/askPrism';
import type {
  AbstractTopology,
  DeviceContext,
  ReasoningBlueprint,
  RemoteThresholds,
} from '../src/types/prism';

const SAMPLE_RAW_CONTENT = `
Patient: John Smith
SSN: 123-45-6789
Serum Potassium: 3.1 mEq/L (Low)
Systolic Blood Pressure: 148 mmHg
Medication: Lisinopril 10mg daily
`.trim();

const SAMPLE_REPORT = `
## 1. Executive Summary
Elevated systolic blood pressure alongside low serum potassium requires prompt review.

## 2. Prioritized Directives
1. **Repeat Serum Potassium Panel:** Confirm electrolyte level within 48 hours.
2. **Review Antihypertensive Regimen:** Evaluate Lisinopril dosing against blood pressure trend.
`.trim();

const SAMPLE_TOPOLOGY: AbstractTopology = {
  schema: 'prism-topology-v1',
  entities: [
    { id: 'Subject_1', type: 'person', label: 'Subject' },
    { id: 'Metric_1', type: 'biomarker', label: 'Potassium_Ratio' },
  ],
  relationships: [{ from: 'Subject_1', to: 'Metric_1', kind: 'exhibits' }],
  constraints: ['zero_raw_pii'],
};

const SAMPLE_BLUEPRINT: ReasoningBlueprint = {
  schema: 'prism-blueprint-v1',
  goal: 'Assess electrolyte imbalance and blood pressure stability',
  steps: [
    {
      id: 'step_1',
      action: 'Verify potassium lab threshold against reference range',
      inputs: ['Metric_1'],
      output: 'Electrolyte risk classification',
    },
    {
      id: 'step_2',
      action: 'Correlate blood pressure reading with active medication',
      inputs: ['Subject_1', 'Metric_1'],
      output: 'Medication review directive',
    },
  ],
};

const THRESHOLDS: RemoteThresholds = {
  minBatteryForCloud: 0.2,
  maxRttForCloud: 2000,
  vaultForceLocal: true,
  frontierForceCloud: true,
};

describe('askPrismFollowUp', () => {
  it('enforces ON_DEVICE and 0 cloud bytes in vault posture', async () => {
    const onlineDevice: DeviceContext = {
      batteryLevel: 1,
      networkRttMs: 30,
      nanoAvailable: false,
      online: true,
    };

    const reply = await askPrismFollowUp({
      question: 'What is the serum potassium level for John Smith?',
      rawContent: SAMPLE_RAW_CONTENT,
      hydratedReport: SAMPLE_REPORT,
      topology: SAMPLE_TOPOLOGY,
      blueprint: SAMPLE_BLUEPRINT,
      posture: 'vault',
      device: onlineDevice,
      thresholds: THRESHOLDS,
      history: [],
    });

    expect(reply.role).toBe('assistant');
    expect(reply.inferenceSource).toBe('ON_DEVICE');
    expect(reply.bytesSentToCloud).toBe(0);
    expect(reply.content).toContain('3.1 mEq/L');
    expect(reply.content).toContain('Verify potassium lab threshold');
  });

  it('enforces ON_DEVICE and 0 cloud bytes when device is offline even in frontier posture', async () => {
    const offlineDevice: DeviceContext = {
      batteryLevel: 0.9,
      networkRttMs: 40,
      nanoAvailable: false,
      online: false,
    };

    const reply = await askPrismFollowUp({
      question: 'How should we address blood pressure and Lisinopril?',
      rawContent: SAMPLE_RAW_CONTENT,
      hydratedReport: SAMPLE_REPORT,
      topology: SAMPLE_TOPOLOGY,
      blueprint: SAMPLE_BLUEPRINT,
      posture: 'frontier',
      device: offlineDevice,
      thresholds: THRESHOLDS,
      history: [],
    });

    expect(reply.inferenceSource).toBe('ON_DEVICE');
    expect(reply.bytesSentToCloud).toBe(0);
    expect(reply.groundedCitations.some((c) => c.includes('148 mmHg'))).toBe(true);
  });

  it('extracts grounded citations matching question keywords from rawContent and hydratedReport', () => {
    const citations = extractGroundedCitations(
      'Check serum potassium level',
      SAMPLE_RAW_CONTENT,
      SAMPLE_REPORT
    );

    expect(citations.length).toBeGreaterThan(0);
    expect(citations.some((c) => c.includes('Serum Potassium: 3.1 mEq/L (Low)'))).toBe(true);
    expect(citations.some((c) => c.includes('Repeat Serum Potassium Panel'))).toBe(true);
  });

  it('handles empty or whitespace-only questions without cloud egress', async () => {
    const device: DeviceContext = {
      batteryLevel: 1,
      networkRttMs: 25,
      nanoAvailable: false,
      online: true,
    };

    const reply = await askPrismFollowUp({
      question: '   ',
      rawContent: SAMPLE_RAW_CONTENT,
      hydratedReport: SAMPLE_REPORT,
      topology: SAMPLE_TOPOLOGY,
      blueprint: SAMPLE_BLUEPRINT,
      posture: 'balanced',
      device,
      thresholds: THRESHOLDS,
      history: [],
    });

    expect(reply.inferenceSource).toBe('ON_DEVICE');
    expect(reply.bytesSentToCloud).toBe(0);
    expect(reply.groundedCitations).toEqual([]);
    expect(reply.content.length).toBeGreaterThan(0);
  });

  it('falls back gracefully to local grounded synthesis in Vitest/Node even when balanced cloud routing is eligible', async () => {
    const onlineDevice: DeviceContext = {
      batteryLevel: 1,
      networkRttMs: 25,
      nanoAvailable: false,
      online: true,
    };

    const reply = await askPrismFollowUp({
      question: 'What did the blood pressure check show for SSN 123-45-6789?',
      rawContent: SAMPLE_RAW_CONTENT,
      hydratedReport: SAMPLE_REPORT,
      topology: SAMPLE_TOPOLOGY,
      blueprint: SAMPLE_BLUEPRINT,
      posture: 'balanced',
      device: onlineDevice,
      thresholds: THRESHOLDS,
      history: [],
    });

    expect(reply.inferenceSource).toBe('ON_DEVICE');
    expect(reply.bytesSentToCloud).toBe(0);
    expect(reply.groundedCitations.some((c) => c.includes('148 mmHg'))).toBe(true);
    expect(reply.content).toContain('Systolic Blood Pressure: 148 mmHg');
  });
});
