import { describe, expect, it } from 'vitest';
import { extractPlanItems } from '../src/components/ActionableFocusPlan';
import { runPrismPipeline } from '../src/lib/prism/engine';

describe('extractPlanItems & dynamic focus plan', () => {
  it('parses numbered bold directives even when colon is inside **...**', () => {
    const report = `## 4. Prioritized Directives
1. **Review Serum Potassium (3.1 mEq/L):** Schedule electrolyte repletion check.
2. **Audit Monthly Cloud Spend ($48,000):** Cut idle GPU instances before renewal.`;

    const items = extractPlanItems(report, null);
    expect(items).toHaveLength(2);
    expect(items[0]?.title).toBe('Review Serum Potassium (3.1 mEq/L)');
    expect(items[0]?.description).toContain('electrolyte repletion');
    expect(items[1]?.title).toBe('Audit Monthly Cloud Spend ($48,000)');
  });

  it('produces document-specific directives in offline Vault mode instead of canned text', async () => {
    const result = await runPrismPipeline({
      rawContent:
        'Warehouse Cooling Temp: 82 F\nBackup Generator Fuel: 18%\nVendor SLA Expiry: 14 days',
      prompt: 'Prevent cold-chain outage',
      posture: 'vault',
      device: { batteryLevel: 1, networkRttMs: 50, nanoAvailable: false, online: false },
      thresholds: {
        minBatteryForCloud: 0.2,
        maxRttForCloud: 2000,
        vaultForceLocal: true,
        frontierForceCloud: true,
      },
    });

    const items = extractPlanItems(result.hydratedReport, result.blueprint);
    expect(items.length).toBeGreaterThanOrEqual(2);
    expect(items[0]?.title).toContain('Warehouse Cooling Temp');
    expect(items[0]?.title).not.toBe('Baseline Quantification & Anomaly Isolation');
  });

  it('returns empty array before any run has occurred', () => {
    expect(extractPlanItems('', null)).toEqual([]);
  });
});
