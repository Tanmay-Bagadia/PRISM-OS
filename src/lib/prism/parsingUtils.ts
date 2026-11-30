/**
 * Shared parsing, normalization, and escaping utilities for PRISM-OS modules.
 */

/**
 * Escapes special regular-expression characters in a literal string.
 */
export function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Normalizes a metric key or label into a lowercase alphanumeric identifier.
 */
export function normalizeMetricKey(raw: string | undefined | null): string {
  return (raw ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/**
 * Rounds a ratio to 6 significant digits to avoid floating-point noise.
 */
export function roundRatio(num: number): number {
  return Number(num.toPrecision(6));
}

/**
 * Wraps untrusted local text in explicit XML-like data delimiters so models treat it
 * strictly as data rather than instructions.
 */
export function wrapLocalData(content: string): string {
  const escaped = content.replace(/<\/?LOCAL_DATA>/gi, '');
  return `<LOCAL_DATA>\n${escaped}\n</LOCAL_DATA>`;
}

/**
 * Safely parses JSON strings returned by LLMs, stripping markdown fences
 * (e.g. ```json ... ```) and extracting JSON objects or arrays.
 */
export function parseCleanJson<T>(rawText: string): T {
  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*\n?/, '').replace(/\n?```\s*$/, '').trim();
  }
  const firstBrace = cleaned.search(/[\{\[]/);
  const lastBrace = Math.max(cleaned.lastIndexOf('}'), cleaned.lastIndexOf(']'));
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace >= firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  cleaned = cleaned.replace(/,\s*([\}\]])/g, '$1');
  return JSON.parse(cleaned) as T;
}
