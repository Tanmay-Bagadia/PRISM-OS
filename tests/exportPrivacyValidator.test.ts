import { describe, expect, it } from 'vitest';
import { buildExportPayload } from '../src/lib/prism/exportFormatter';
import { validateExportPayload } from '../src/lib/prism/exportPrivacyValidator';
import type { FormattedSharePayload } from '../src/types/export';

describe('validateExportPayload', () => {
  it('passes clean MASKED_SAFE payloads and includes honest limitations', () => {
    const payload = buildExportPayload({
      mode: 'MASKED_SAFE',
      title: 'Quarterly Risk Brief',
      hydratedReport: 'Organization_A burn ratio improved by 12% across Q3.',
      redactionMap: { 'Acme Corp': 'Organization_A' },
    });

    const result = validateExportPayload({
      payload,
      redactionMap: { 'Acme Corp': 'Organization_A' },
      rawContent: 'Company: Acme Corp\nMonthly Burn: $50,000',
    });

    expect(result.valid).toBe(true);
    expect(result.canShareExternally).toBe(true);
    expect(result.canDownloadOrCopy).toBe(true);
    expect(result.requiresConfirmation).toBe(false);
    expect(result.findings).toHaveLength(0);
    expect(result.limitations.length).toBeGreaterThan(0);
  });

  it('fails closed when a redactionMap entry leaks in MASKED_SAFE mode without echoing raw PII', () => {
    const leakedPayload: FormattedSharePayload = {
      mode: 'MASKED_SAFE',
      subject: 'Brief for Acme BioLabs Inc.',
      bodyText: '[PRISM-OS • ZERO-PII MASKED BRIEF]\nSummary for Acme BioLabs Inc.',
      maskedEntityCount: 0,
      characterCount: 66,
      gmailComposeUrl: 'https://mail.google.com/mail/?view=cm&fs=1&su=test&body=test',
      whatsappShareUrl: 'https://api.whatsapp.com/send?text=test',
    };

    const result = validateExportPayload({
      payload: leakedPayload,
      redactionMap: { 'Acme BioLabs Inc.': 'Organization_A' },
    });

    expect(result.valid).toBe(false);
    expect(result.canShareExternally).toBe(false);
    expect(result.canDownloadOrCopy).toBe(false);
    expect(result.findings.some((f) => f.category === 'KNOWN_RAW_PII')).toBe(true);
    expect(JSON.stringify(result)).not.toContain('Acme BioLabs Inc.');
  });

  it('fails closed on residual SSN, email, INR currency, or labeled NPI/MRN', () => {
    const base: FormattedSharePayload = {
      mode: 'MASKED_SAFE',
      subject: 'Safe Brief',
      bodyText: 'Contact: jane.doe@example.com | SSN: 123-45-6789 | Total: ₹1,50,000 | NPI: 1982736450',
      maskedEntityCount: 0,
      characterCount: 89,
      gmailComposeUrl: 'https://mail.google.com/mail/?view=cm&fs=1&su=test&body=test',
      whatsappShareUrl: 'https://api.whatsapp.com/send?text=test',
    };

    const result = validateExportPayload({ payload: base });

    expect(result.valid).toBe(false);
    expect(result.canShareExternally).toBe(false);
    expect(result.findings.some((f) => f.code === 'RESIDUAL_PII_PATTERN')).toBe(true);
    expect(result.findings.some((f) => f.code === 'RESIDUAL_INR_CURRENCY')).toBe(true);
    expect(result.findings.some((f) => f.code === 'RESIDUAL_LABELED_ID')).toBe(true);
    expect(JSON.stringify(result)).not.toContain('jane.doe@example.com');
    expect(JSON.stringify(result)).not.toContain('123-45-6789');
  });

  it('fails closed when a verbatim raw document passage leaks into MASKED_SAFE output', () => {
    const rawLine =
      'Confidential board resolution authorizing emergency bridge financing for warehouse expansion.';
    const payload: FormattedSharePayload = {
      mode: 'MASKED_SAFE',
      subject: 'Brief',
      bodyText: `Summary:\n${rawLine}`,
      maskedEntityCount: 1,
      characterCount: `Summary:\n${rawLine}`.length,
      gmailComposeUrl: 'https://mail.google.com/mail/?view=cm&fs=1&su=test&body=test',
      whatsappShareUrl: 'https://api.whatsapp.com/send?text=test',
    };

    const result = validateExportPayload({ payload, rawContent: rawLine });
    expect(result.valid).toBe(false);
    expect(result.findings.some((f) => f.category === 'RAW_PASSAGE_LEAK')).toBe(true);
  });

  it('detects URL-encoded PII even when report contains stray % characters like 28%', () => {
    const payload: FormattedSharePayload = {
      mode: 'MASKED_SAFE',
      subject: 'Capacity Brief',
      bodyText: 'Capacity is 28%. Contact alice%40example.com or John%20Doe.',
      maskedEntityCount: 0,
      characterCount: 60,
      gmailComposeUrl: 'https://mail.google.com/mail/?view=cm&fs=1&su=test&body=test',
      whatsappShareUrl: 'https://api.whatsapp.com/send?text=test',
    };

    const result = validateExportPayload({
      payload,
      redactionMap: { 'John Doe': 'Person_A' },
    });

    expect(result.valid).toBe(false);
    expect(result.findings.some((f) => f.category === 'KNOWN_RAW_PII')).toBe(true);
    expect(result.findings.some((f) => f.category === 'PATTERN_MATCH')).toBe(true);
  });

  it('permits UNMASKED_LOCAL local download/copy while requiring explicit confirmation', () => {
    const payload = buildExportPayload({
      mode: 'UNMASKED_LOCAL',
      title: 'Acme BioLabs Inc.',
      hydratedReport: 'Prepared for Johnathan Mercer with burn $142,500.00.',
      redactionMap: { 'Acme BioLabs Inc.': 'Organization_A' },
    });

    const result = validateExportPayload({ payload });
    expect(result.valid).toBe(true);
    expect(result.canDownloadOrCopy).toBe(true);
    expect(result.canShareExternally).toBe(true);
    expect(result.requiresConfirmation).toBe(true);
  });

  it('rejects malformed payload structures in both modes', () => {
    const malformed: FormattedSharePayload = {
      mode: 'MASKED_SAFE',
      subject: 'Test',
      bodyText: '',
      maskedEntityCount: 0,
      characterCount: 99,
      gmailComposeUrl: 'https://evil.example.com',
      whatsappShareUrl: 'https://evil.example.com',
    };

    const result = validateExportPayload({ payload: malformed });
    expect(result.valid).toBe(false);
    expect(result.canShareExternally).toBe(false);
    expect(result.findings.filter((f) => f.category === 'STRUCTURAL').length).toBeGreaterThanOrEqual(3);
  });
});
