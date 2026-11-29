import { describe, expect, it } from 'vitest';
import { analyzeCrossDocument } from '../src/lib/prism/crossDocEngine';
import type { ScenarioFile } from '../src/types/prism';

function makeFile(id: string, name: string, content: string): ScenarioFile {
  return {
    id,
    name,
    description: `${name} test fixture`,
    content,
    category: 'finance',
  };
}

describe('crossDocEngine', () => {
  it('returns an empty correlation result when fewer than 2 files are attached', () => {
    const single = analyzeCrossDocument([
      makeFile('f1', 'Invoice.txt', 'Total Amount: $55,000\nVendor: Acme Corp'),
    ]);

    expect(single).toEqual({
      fileCount: 1,
      fileNames: ['Invoice.txt'],
      sharedKeys: [],
      insights: [],
      summary: 'Attach 2 or more documents to run cross-document correlation.',
    });

    const empty = analyzeCrossDocument([]);
    expect(empty.fileCount).toBe(0);
    expect(empty.insights).toEqual([]);
  });

  it('detects HIGH numeric conflicts ($55,000 vs $45,000), MEDIUM small-variance conflicts, and currency mismatches', () => {
    const invoice = makeFile(
      'f1',
      'Invoice.txt',
      [
        'Contract Value: $55,000',
        '| Metric | Value |',
        '| --- | --- |',
        '| Service Fee | $1,000 |',
        'Settlement Currency: $10,000',
      ].join('\n')
    );

    const contract = makeFile(
      'f2',
      'Contract.txt',
      [
        '**Contract-Value:** $45,000',
        '| Service Fee | $1,050 |',
        'Settlement Currency: €10,000',
      ].join('\n')
    );

    const result = analyzeCrossDocument([invoice, contract]);

    expect(result.fileCount).toBe(2);
    expect(result.sharedKeys).toContain('Contract Value');

    const highConflict = result.insights.find(
      (i) => i.kind === 'CONFLICT' && i.title.includes('Contract Value')
    );
    expect(highConflict).toBeDefined();
    expect(highConflict?.severity).toBe('HIGH');
    expect(highConflict?.detail).toContain('Invoice.txt: $55,000');
    expect(highConflict?.detail).toContain('Contract.txt: $45,000');
    expect(highConflict?.sourceFiles).toEqual(['Invoice.txt', 'Contract.txt']);

    const medConflict = result.insights.find(
      (i) => i.kind === 'CONFLICT' && i.title.includes('Service Fee')
    );
    expect(medConflict?.severity).toBe('MEDIUM');

    const currencyConflict = result.insights.find(
      (i) => i.kind === 'CONFLICT' && i.title.includes('Settlement Currency')
    );
    expect(currencyConflict?.severity).toBe('HIGH');
  });

  it('detects corroborations and linked entities across Key: Value and Markdown tables with normalized keys', () => {
    const docA = makeFile(
      'a',
      'MSA.md',
      [
        'Payment_Terms: Net 30',
        '| Field | Value |',
        '| --- | --- |',
        '| Annual Cap | $120,000 |',
        'Vendor: Northwind Labs',
      ].join('\n')
    );

    const docB = makeFile(
      'b',
      'SOW.md',
      [
        'Payment Terms: Net 30',
        'Annual Cap: $120k',
        'Counterparty: Northwind Labs',
      ].join('\n')
    );

    const result = analyzeCrossDocument([docA, docB]);

    const corroborations = result.insights.filter((i) => i.kind === 'CORROBORATION');
    expect(corroborations.length).toBeGreaterThanOrEqual(2);
    expect(corroborations.some((c) => c.title.includes('Payment'))).toBe(true);
    expect(corroborations.some((c) => c.title.includes('Annual Cap'))).toBe(true);

    const linkedEntity = result.insights.find((i) => i.kind === 'LINKED_ENTITY');
    expect(linkedEntity).toBeDefined();
    expect(linkedEntity?.severity).toBe('INFO');
    expect(linkedEntity?.sourceFiles).toEqual(['MSA.md', 'SOW.md']);
  });

  it('maintains clean sourceFiles provenance when 3+ files are present', () => {
    const f1 = makeFile('1', 'Alpha.txt', 'Renewal Term: 12 months');
    const f2 = makeFile('2', 'Beta.txt', 'Renewal Term: 12 months');
    const f3 = makeFile('3', 'Gamma.txt', 'Jurisdiction: Delaware');

    const result = analyzeCrossDocument([f1, f2, f3]);

    expect(result.fileCount).toBe(3);
    expect(result.fileNames).toEqual(['Alpha.txt', 'Beta.txt', 'Gamma.txt']);

    const renewal = result.insights.find((i) => i.title.includes('Renewal Term'));
    expect(renewal).toBeDefined();
    expect(renewal?.kind).toBe('CORROBORATION');
    expect(renewal?.sourceFiles).toEqual(['Alpha.txt', 'Beta.txt']);
    expect(renewal?.sourceFiles).not.toContain('Gamma.txt');
  });
});
