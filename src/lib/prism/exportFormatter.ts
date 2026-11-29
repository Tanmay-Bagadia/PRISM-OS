import type { BenchmarkFinding } from '../../types/benchmark';
import type { ExportPrivacyMode, FormattedSharePayload } from '../../types/export';
import type { MetricDelta } from '../../types/longitudinal';
import { buildRedactedDocument } from './redactor';

export interface BuildExportPayloadOptions {
  mode: ExportPrivacyMode;
  title: string;
  hydratedReport: string;
  redactionMap: Record<string, string>;
  benchmarkFindings?: BenchmarkFinding[];
  metricDeltas?: MetricDelta[];
}

const MASK_ALL_CONFIG = {
  maskNames: true,
  maskIds: true,
  maskContact: true,
  maskFinancial: true,
} as const;

const TRUNCATION_NOTICE =
  '...\n\n[Report exceeds URL length limit — copy full text or download local file]';
const MAX_SHARE_URL_LENGTH = 1900;
const MAX_RAW_BODY_CHARS = 1200;
const MAX_URL_SUBJECT_CHARS = 160;

const EXTRA_SENSITIVE_RULES: ReadonlyArray<{ pattern: RegExp; replacement: string }> = [
  {
    pattern: /(?:₹|INR|Rs\.?)\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:crore|cr|lakh|lakhs|k|m|b))?/gi,
    replacement: '[REDACTED_AMOUNT]',
  },
  {
    pattern: /\b(?:USD|EUR|GBP|CAD|AUD|CHF|SGD|AED)\s*\d[\d,]*(?:\.\d+)?\b/gi,
    replacement: '[REDACTED_AMOUNT]',
  },
  {
    pattern: /\b\d[\d,]*(?:\.\d+)?\s+(?:dollars|euros|pounds|rupees)\b/gi,
    replacement: '[REDACTED_AMOUNT]',
  },
  {
    pattern: /\+\d{1,3}[\s.-]?\d{3,5}[\s.-]?\d{3,6}\b/g,
    replacement: '[REDACTED_PHONE]',
  },
  {
    pattern: /\b[A-Z]{5}\d{4}[A-Z]\b/g,
    replacement: '[REDACTED_ID]',
  },
  {
    pattern: /\b\d{4}\s\d{4}\s\d{4}\b/g,
    replacement: '[REDACTED_ID]',
  },
  {
    pattern: /\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b|\b\d{4}[/-]\d{1,2}[/-]\d{1,2}\b/g,
    replacement: '[REDACTED_DATE]',
  },
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function safeDecodeSequences(text: string): string {
  return text.replace(/(?:%[0-9A-Fa-f]{2})+/g, (seq) => {
    try {
      return decodeURIComponent(seq);
    } catch {
      return seq;
    }
  });
}

function applyRedactionMap(
  input: string,
  sortedEntries: ReadonlyArray<[string, string]>
): { text: string; count: number } {
  if (!input || sortedEntries.length === 0) {
    return { text: input, count: 0 };
  }

  let text = safeDecodeSequences(input);
  let count = 0;

  for (const [rawEntity, token] of sortedEntries) {
    const escaped = escapeRegExp(rawEntity);
    const hasWordStart = /^[A-Za-z0-9]/.test(rawEntity);
    const hasWordEnd = /[A-Za-z0-9]$/.test(rawEntity);
    const patternStr = `${hasWordStart ? '\\b' : ''}${escaped}${hasWordEnd ? '\\b' : ''}`;
    const flags = rawEntity.length >= 3 ? 'gi' : 'g';
    const re = new RegExp(patternStr, flags);
    text = text.replace(re, () => {
      count += 1;
      return token;
    });
  }

  return { text, count };
}

function scrubExtraSensitivePatterns(input: string): { text: string; count: number } {
  if (!input) return { text: input, count: 0 };
  let text = input;
  let count = 0;
  for (const rule of EXTRA_SENSITIVE_RULES) {
    const re = new RegExp(rule.pattern.source, rule.pattern.flags);
    text = text.replace(re, () => {
      count += 1;
      return rule.replacement;
    });
  }
  return { text, count };
}

function stripMarkdownToPlainText(input: string): string {
  if (!input) return '';

  const lines = input
    .replace(/```[^\n]*\n?/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .split('\n');

  const cleanedLines: string[] = [];

  for (const rawLine of lines) {
    if (/^\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/.test(rawLine)) {
      continue;
    }

    let line = rawLine
      .replace(/^\s{0,3}#{1,6}\s+/, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/(?<![A-Za-z0-9_])__(?![\s_])([^\n]+?)(?<![\s_])__(?![A-Za-z0-9_])/g, '$1')
      .replace(/(?<!\*)\*(?!\s)([^*\n]+?)(?<!\s)\*(?!\*)/g, '$1')
      .replace(/(?<![A-Za-z0-9_])_(?![\s_])([^\n]+?)(?<![\s_])_(?![A-Za-z0-9_])/g, '$1')
      .replace(/\*\*/g, '')
      .replace(/`/g, '');

    if (line.includes('|')) {
      line = line
        .replace(/^\s*\|/, '')
        .replace(/\|\s*$/, '')
        .split('|')
        .map((cell) => cell.trim())
        .filter(Boolean)
        .join(' | ');
    }

    cleanedLines.push(line.trimEnd());
  }

  return cleanedLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatSections(
  header: string,
  report: string,
  benchmarkFindings?: BenchmarkFinding[],
  metricDeltas?: MetricDelta[]
): string {
  const sections: string[] = [header];

  if (report.trim()) {
    sections.push(report.trim());
  }

  if (benchmarkFindings && benchmarkFindings.length > 0) {
    const lines = benchmarkFindings.map(
      (f) =>
        `- ${f.label}: ${f.observedDisplay} vs ${f.benchmarkDisplay} (${f.percentileOrStanding}) — ${f.localImpactSummary} (Source: ${f.sourceCitation})`
    );
    sections.push(`BENCHMARK FINDINGS\n${lines.join('\n')}`);
  }

  if (metricDeltas && metricDeltas.length > 0) {
    const lines = metricDeltas.map(
      (d) => `- ${d.metricName}: ${d.previousDisplay} -> ${d.currentDisplay} (${d.percentChange}%)`
    );
    sections.push(`LONGITUDINAL DELTAS\n${lines.join('\n')}`);
  }

  return sections.join('\n\n').trim();
}

function buildBoundedShareUrl(
  urlPrefix: string,
  rawText: string,
  maxRawChars: number,
  maxTotalUrlLength: number
): { url: string; oversized: boolean } {
  const fullEncoded = urlPrefix + encodeURIComponent(rawText);
  if (rawText.length <= maxRawChars && fullEncoded.length <= maxTotalUrlLength) {
    return { url: fullEncoded, oversized: false };
  }

  let high = Math.min(rawText.length, Math.max(0, maxRawChars - TRUNCATION_NOTICE.length));
  let low = 0;
  let best = urlPrefix + encodeURIComponent(TRUNCATION_NOTICE);

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const candidate = `${rawText.slice(0, mid).trimEnd()}${TRUNCATION_NOTICE}`;
    const encoded = urlPrefix + encodeURIComponent(candidate);
    if (encoded.length <= maxTotalUrlLength) {
      best = encoded;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return { url: best, oversized: true };
}

/**
 * Formats a locally hydrated PRISM-OS report into either a zero-PII masked brief
 * or a full unmasked local brief, along with URL-safe browser share links.
 */
export function buildExportPayload(options: BuildExportPayloadOptions): FormattedSharePayload {
  const {
    mode,
    title = '',
    hydratedReport = '',
    redactionMap = {},
    benchmarkFindings = [],
    metricDeltas = [],
  } = options;

  let subject = stripMarkdownToPlainText(title) || 'PRISM-OS Brief';
  let bodyText: string;
  let maskedEntityCount = 0;

  if (mode === 'MASKED_SAFE') {
    const sortedEntries = Object.entries(redactionMap)
      .filter(([key]) => key.trim().length > 0)
      .sort(([a], [b]) => b.length - a.length);

    const scrub = (value: string): string => {
      const res = applyRedactionMap(value, sortedEntries);
      maskedEntityCount += res.count;
      return res.text;
    };

    const scrubbedTitle = scrub(subject);
    const scrubbedReport = scrub(stripMarkdownToPlainText(hydratedReport));
    const scrubbedFindings: BenchmarkFinding[] = benchmarkFindings.map((f) => ({
      ...f,
      label: scrub(stripMarkdownToPlainText(f.label)),
      observedDisplay: scrub(f.observedDisplay),
      benchmarkDisplay: scrub(f.benchmarkDisplay),
      percentileOrStanding: scrub(f.percentileOrStanding),
      localImpactSummary: scrub(stripMarkdownToPlainText(f.localImpactSummary)),
      sourceCitation: scrub(f.sourceCitation),
    }));
    const scrubbedDeltas: MetricDelta[] = metricDeltas.map((d) => ({
      ...d,
      metricName: scrub(stripMarkdownToPlainText(d.metricName)),
      previousDisplay: scrub(d.previousDisplay),
      currentDisplay: scrub(d.currentDisplay),
    }));

    const assembledBody = formatSections(
      '[PRISM-OS • ZERO-PII MASKED BRIEF]',
      scrubbedReport,
      scrubbedFindings,
      scrubbedDeltas
    );

    const subjectRedaction = buildRedactedDocument(scrubbedTitle, null, MASK_ALL_CONFIG);
    const bodyRedaction = buildRedactedDocument(assembledBody, null, MASK_ALL_CONFIG);
    const subjectExtra = scrubExtraSensitivePatterns(subjectRedaction.redactedText);
    const bodyExtra = scrubExtraSensitivePatterns(bodyRedaction.redactedText);

    maskedEntityCount +=
      subjectRedaction.counts.total +
      bodyRedaction.counts.total +
      subjectExtra.count +
      bodyExtra.count;

    subject = subjectExtra.text;
    bodyText = bodyExtra.text;
  } else {
    const cleanReport = stripMarkdownToPlainText(hydratedReport);
    const cleanFindings: BenchmarkFinding[] = benchmarkFindings.map((f) => ({
      ...f,
      label: stripMarkdownToPlainText(f.label),
      localImpactSummary: stripMarkdownToPlainText(f.localImpactSummary),
    }));
    const cleanDeltas: MetricDelta[] = metricDeltas.map((d) => ({
      ...d,
      metricName: stripMarkdownToPlainText(d.metricName),
    }));

    bodyText = formatSections(
      '[PRISM-OS • CONFIDENTIAL UNMASKED BRIEF]',
      cleanReport,
      cleanFindings,
      cleanDeltas
    );
  }

  const boundedUrlSubject =
    subject.length > MAX_URL_SUBJECT_CHARS
      ? `${subject.slice(0, MAX_URL_SUBJECT_CHARS - 3).trimEnd()}...`
      : subject;

  const gmailPrefix = `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(boundedUrlSubject)}&body=`;
  const gmailResult = buildBoundedShareUrl(
    gmailPrefix,
    bodyText,
    MAX_RAW_BODY_CHARS,
    MAX_SHARE_URL_LENGTH
  );

  const waPrefix = 'https://api.whatsapp.com/send?text=';
  const waRawText = `${boundedUrlSubject}\n\n${bodyText}`;
  const waResult = buildBoundedShareUrl(
    waPrefix,
    waRawText,
    MAX_RAW_BODY_CHARS + boundedUrlSubject.length + 2,
    MAX_SHARE_URL_LENGTH
  );

  return {
    mode,
    subject,
    bodyText,
    maskedEntityCount,
    characterCount: bodyText.length,
    gmailComposeUrl: gmailResult.url,
    whatsappShareUrl: waResult.url,
    isGmailOversized: gmailResult.oversized,
    isWhatsappOversized: waResult.oversized,
  };
}
