import type { ScenarioFile } from '../../types/prism';
import type {
  CrossDocAnalysis,
  CrossDocConflictSeverity,
  CrossDocInsight,
} from '../../types/crossDoc';

interface ExtractedEntry {
  fileName: string;
  rawKey: string;
  normalizedKey: string;
  rawValue: string;
}

interface ParsedMetric {
  num: number;
  currency: string;
  unit: string;
  ratePeriod: string;
}

const CURRENCY_ALIASES: Record<string, string> = {
  $: 'USD',
  usd: 'USD',
  '€': 'EUR',
  eur: 'EUR',
  '£': 'GBP',
  gbp: 'GBP',
  '¥': 'JPY',
  jpy: 'JPY',
  '₹': 'INR',
  inr: 'INR',
};

const MULTIPLIERS: Record<string, number> = {
  k: 1_000,
  m: 1_000_000,
  b: 1_000_000_000,
};

const ENTITY_KEY_HINTS = new Set([
  'entity',
  'organization',
  'org',
  'company',
  'vendor',
  'supplier',
  'client',
  'customer',
  'counterparty',
  'party',
  'patient',
  'provider',
  'account',
  'issuer',
  'payee',
  'borrower',
  'lender',
  'partner',
]);

const GENERIC_NON_ENTITY_VALUES = new Set([
  'yes',
  'no',
  'true',
  'false',
  'none',
  'n a',
  'na',
  'active',
  'inactive',
  'pending',
  'approved',
  'rejected',
  'high',
  'medium',
  'low',
]);

const TABLE_HEADER_KEYS = new Set(['key', 'metric', 'field', 'attribute', 'item', 'parameter']);
const TABLE_HEADER_VALUES = new Set(['value', 'amount', 'detail', 'details']);

function cleanText(raw: string): string {
  return raw
    .replace(/^[\s\-*•]+/, '')
    .replace(/[*`~]/g, '')
    .replace(/^_+|_+$/g, '')
    .replace(/:$/, '')
    .trim();
}

function normalizeKey(raw: string): string {
  return cleanText(raw)
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeValueText(raw: string): string {
  return raw
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractEntriesFromFile(file: ScenarioFile): ExtractedEntry[] {
  const entries: ExtractedEntry[] = [];
  const seenKeysInFile = new Set<string>();

  const pushEntry = (rawKeyInput: string, rawValInput: string) => {
    const rawKey = cleanText(rawKeyInput);
    const rawValue = normalizeValueText(rawValInput);
    const normalizedKey = normalizeKey(rawKey);
    if (!rawKey || !rawValue || !normalizedKey || seenKeysInFile.has(normalizedKey)) return;
    seenKeysInFile.add(normalizedKey);
    entries.push({ fileName: file.name, rawKey, normalizedKey, rawValue });
  };

  for (const rawLine of (file.content || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    // Markdown table row: | Key | Value |
    if (line.startsWith('|') && line.endsWith('|')) {
      const cells = line
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      if (cells.length >= 2 && !cells.every((c) => /^[-:\s]+$/.test(c))) {
        const k = normalizeKey(cells[0] ?? '');
        const v = normalizeKey(cells[1] ?? '');
        if (!(TABLE_HEADER_KEYS.has(k) && TABLE_HEADER_VALUES.has(v))) {
          pushEntry(cells[0] ?? '', cells[1] ?? '');
        }
      }
      continue;
    }

    // Bold key-value: **Key:** Value or **Key**: Value
    const boldMatch = line.match(/^(?:[-*•]\s*)?\*\*([^*]+?)(?::)?\*\*:?\s+(.+)$/);
    if (boldMatch?.[1] && boldMatch[2]) {
      pushEntry(boldMatch[1], boldMatch[2]);
      continue;
    }

    // Standard Key: Value
    const kvMatch = line.match(/^(?:[-*•]\s*)?([^:]{2,60}):\s+(.+)$/);
    if (kvMatch?.[1] && kvMatch[2]) {
      pushEntry(kvMatch[1], kvMatch[2]);
    }
  }

  return entries;
}

function detectCurrencyToken(raw: string): string {
  const symbolMatch = raw.match(/[$€£¥₹]/);
  if (symbolMatch) return CURRENCY_ALIASES[symbolMatch[0]] ?? symbolMatch[0];
  const codeMatch = raw.match(/\b(USD|EUR|GBP|JPY|INR)\b/i);
  if (codeMatch?.[1]) return CURRENCY_ALIASES[codeMatch[1].toLowerCase()] ?? codeMatch[1].toUpperCase();
  return '';
}

function detectRatePeriod(raw: string): string {
  const m = raw.match(
    /\/\s*(hr|hour|day|wk|week|mo|month|qtr|quarter|yr|year)\b|\b(hourly|daily|weekly|monthly|quarterly|annual|annually|yearly)\b/i
  );
  if (!m) return '';
  const token = (m[1] || m[2] || '').toLowerCase();
  if (token === 'hr' || token === 'hour' || token === 'hourly') return 'hour';
  if (token === 'day' || token === 'daily') return 'day';
  if (token === 'wk' || token === 'week' || token === 'weekly') return 'week';
  if (token === 'mo' || token === 'month' || token === 'monthly') return 'month';
  if (token === 'qtr' || token === 'quarter' || token === 'quarterly') return 'quarter';
  if (token === 'yr' || token === 'year' || token === 'yearly' || token === 'annual' || token === 'annually') {
    return 'year';
  }
  return token;
}

function parseMetric(rawVal: string): ParsedMetric | null {
  const trimmed = rawVal.trim();
  if (!trimmed) return null;

  // Reject dates, SSNs, and phone numbers from numeric math
  if (
    /^\d{1,4}[/-]\d{1,2}[/-]\d{1,4}$/.test(trimmed) ||
    /^\d{3}[-\s]\d{2}[-\s]\d{4}$/.test(trimmed) ||
    /^(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}$/.test(trimmed)
  ) {
    return null;
  }

  const match = trimmed.match(
    /^([$€£¥₹])?\s*(-?\d{1,3}(?:,\d{3})+|-?\d+)(?:\.(\d+))?\s*([kKmMbB](?![a-zA-Z]))?(?:\s*(%|USD|EUR|GBP|JPY|INR|[a-zA-Z][a-zA-Z0-9/%°µμ.-]*))?(?:\s*\/\s*[a-zA-Z]+)?(?:\s*\(.*\))?$/i
  );
  if (!match) return null;

  const [, leadingCurrency, intPart, decPart, suffix, trailingUnit] = match;
  if (!intPart) return null;

  const numStr = `${intPart.replace(/,/g, '')}${decPart ? `.${decPart}` : ''}`;
  const baseNum = Number(numStr);
  if (!Number.isFinite(baseNum)) return null;

  const multiplier = suffix ? MULTIPLIERS[suffix.toLowerCase()] ?? 1 : 1;
  const num = Number((baseNum * multiplier).toPrecision(12));
  const currency = detectCurrencyToken(leadingCurrency || trailingUnit || trimmed);
  const ratePeriod = detectRatePeriod(trimmed);
  const rawUnit = (trailingUnit || '').trim();
  const unit = currency || rawUnit.toLowerCase();

  return { num, currency, unit, ratePeriod };
}

function valuesMatch(entries: ExtractedEntry[]): boolean {
  const firstEntry = entries[0];
  if (!firstEntry) return true;

  const parsed = entries.map((e) => parseMetric(e.rawValue));
  const firstParsed = parsed[0];
  if (firstParsed && parsed.every((p): p is ParsedMetric => p !== null)) {
    return parsed.every(
      (p) =>
        p.num === firstParsed.num &&
        p.currency === firstParsed.currency &&
        p.ratePeriod === firstParsed.ratePeriod &&
        p.unit === firstParsed.unit
    );
  }

  const firstText = firstEntry.rawValue.toLowerCase();
  return entries.every((e) => e.rawValue.toLowerCase() === firstText);
}

function classifyConflictSeverity(normalizedKey: string, entries: ExtractedEntry[]): CrossDocConflictSeverity {
  const parsed = entries.map((e) => parseMetric(e.rawValue));
  const currencies = new Set(entries.map((e) => detectCurrencyToken(e.rawValue)).filter(Boolean));
  const ratePeriods = new Set(entries.map((e) => detectRatePeriod(e.rawValue)).filter(Boolean));

  if (currencies.size > 1 || ratePeriods.size > 1) {
    return 'HIGH';
  }

  if (parsed.every((p): p is ParsedMetric => p !== null)) {
    const units = new Set(parsed.map((p) => p.unit).filter(Boolean));
    if (units.size > 1) {
      return 'HIGH';
    }
    const nums = parsed.map((p) => p.num);
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const maxAbs = Math.max(Math.abs(min), Math.abs(max));
    if (maxAbs > 0 && (max - min) / maxAbs >= 0.1) {
      return 'HIGH';
    }
    return 'MEDIUM';
  }

  if (/\b(currency|rate|apr|interest|fee|tax)\b/.test(normalizedKey)) {
    return 'HIGH';
  }

  return 'MEDIUM';
}

function isEntityKey(normalizedKey: string): boolean {
  return normalizedKey.split(' ').some((token) => ENTITY_KEY_HINTS.has(token));
}

function isEntityValueCandidate(entry: ExtractedEntry): boolean {
  if (parseMetric(entry.rawValue) !== null) return false;
  const normVal = normalizeKey(entry.rawValue);
  if (normVal.length < 3 || GENERIC_NON_ENTITY_VALUES.has(normVal)) return false;
  return /[a-z]/i.test(entry.rawValue);
}

export function analyzeCrossDocument(files: ScenarioFile[]): CrossDocAnalysis {
  const fileNames = files.map((f) => f.name);

  if (files.length < 2) {
    return {
      fileCount: files.length,
      fileNames,
      sharedKeys: [],
      insights: [],
      summary: 'Attach 2 or more documents to run cross-document correlation.',
    };
  }

  const byKey = new Map<string, { displayKey: string; entries: ExtractedEntry[] }>();
  const allEntries: ExtractedEntry[] = [];

  for (const file of files) {
    const entries = extractEntriesFromFile(file);
    for (const entry of entries) {
      allEntries.push(entry);
      const bucket = byKey.get(entry.normalizedKey);
      if (bucket) {
        bucket.entries.push(entry);
      } else {
        byKey.set(entry.normalizedKey, { displayKey: entry.rawKey, entries: [entry] });
      }
    }
  }

  const sharedKeys: string[] = [];
  const conflicts: CrossDocInsight[] = [];
  const corroborations: CrossDocInsight[] = [];
  const linkedEntities: CrossDocInsight[] = [];
  const linkedEntityKeys = new Set<string>();

  for (const [normKey, group] of byKey.entries()) {
    const sourceFiles = Array.from(new Set(group.entries.map((e) => e.fileName)));
    if (sourceFiles.length < 2) continue;

    sharedKeys.push(group.displayKey);

    if (valuesMatch(group.entries)) {
      const sampleVal = group.entries[0]?.rawValue ?? '';
      corroborations.push({
        id: `corroboration_${normKey.replace(/\s+/g, '_')}`,
        title: `Corroborated: ${group.displayKey}`,
        kind: 'CORROBORATION',
        severity: 'INFO',
        sourceFiles,
        detail: `${group.displayKey} matches (${sampleVal}) across ${sourceFiles.join(', ')}.`,
      });
    } else {
      const severity = classifyConflictSeverity(normKey, group.entries);
      const comparison = group.entries.map((e) => `${e.fileName}: ${e.rawValue}`).join(' vs ');
      conflicts.push({
        id: `conflict_${normKey.replace(/\s+/g, '_')}`,
        title: `Conflict: ${group.displayKey}`,
        kind: 'CONFLICT',
        severity,
        sourceFiles,
        detail: comparison,
      });
    }

    if (isEntityKey(normKey)) {
      linkedEntityKeys.add(normKey);
      const uniqueVals = Array.from(new Set(group.entries.map((e) => e.rawValue)));
      linkedEntities.push({
        id: `entity_key_${normKey.replace(/\s+/g, '_')}`,
        title: `Linked Entity Key: ${group.displayKey}`,
        kind: 'LINKED_ENTITY',
        severity: 'INFO',
        sourceFiles,
        detail: `${group.displayKey} (${uniqueVals.join(' / ')}) links ${sourceFiles.join(', ')}.`,
      });
    }
  }

  // Detect identical entity values shared across different keys in 2+ files
  const byValue = new Map<string, { displayValue: string; entries: ExtractedEntry[] }>();
  for (const entry of allEntries) {
    if (!isEntityValueCandidate(entry)) continue;
    const normVal = normalizeKey(entry.rawValue);
    const bucket = byValue.get(normVal);
    if (bucket) {
      bucket.entries.push(entry);
    } else {
      byValue.set(normVal, { displayValue: entry.rawValue, entries: [entry] });
    }
  }

  for (const [normVal, group] of byValue.entries()) {
    const sourceFiles = Array.from(new Set(group.entries.map((e) => e.fileName)));
    const distinctKeys = new Set(group.entries.map((e) => e.normalizedKey));
    if (sourceFiles.length < 2) continue;
    const firstGroupKey = group.entries[0]?.normalizedKey;
    if (distinctKeys.size === 1 && firstGroupKey && linkedEntityKeys.has(firstGroupKey)) continue;
    if (distinctKeys.size === 1) continue; // Same-key matches are already reported as CORROBORATION

    linkedEntities.push({
      id: `entity_val_${normVal.replace(/\s+/g, '_')}`,
      title: `Linked Entity: ${group.displayValue}`,
      kind: 'LINKED_ENTITY',
      severity: 'INFO',
      sourceFiles,
      detail: `${group.displayValue} appears across ${group.entries.map((e) => `${e.fileName} (${e.rawKey})`).join(', ')}.`,
    });
  }

  conflicts.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'HIGH' ? -1 : 1));
  const insights = [...conflicts, ...linkedEntities, ...corroborations];

  const summary =
    sharedKeys.length === 0 && insights.length === 0
      ? `Analyzed ${files.length} documents locally with no overlapping keys detected.`
      : `Analyzed ${files.length} documents across ${sharedKeys.length} shared key${sharedKeys.length === 1 ? '' : 's'}: ${conflicts.length} conflict${conflicts.length === 1 ? '' : 's'}, ${corroborations.length} corroboration${corroborations.length === 1 ? '' : 's'}, ${linkedEntities.length} linked entit${linkedEntities.length === 1 ? 'y' : 'ies'}.`;

  return {
    fileCount: files.length,
    fileNames,
    sharedKeys,
    insights,
    summary,
  };
}
