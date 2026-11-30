import type {
  ExportValidationFinding,
  ExportValidationResult,
  FormattedSharePayload,
} from '../../types/export';
import { containsPotentialPII } from './scrubber';

export interface ValidateExportOptions {
  payload: FormattedSharePayload;
  redactionMap?: Record<string, string>;
  rawContent?: string;
}

export const EXTRA_SENSITIVE_PATTERNS: ReadonlyArray<{
  code: string;
  pattern: RegExp;
  message: string;
}> = [
  {
    code: 'RESIDUAL_INR_CURRENCY',
    pattern: /(?:₹|INR|Rs\.?)\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:crore|cr|lakh|lakhs|k|m|b))?/i,
    message: 'Detected unredacted INR/Rupee currency figure.',
  },
  {
    code: 'RESIDUAL_ISO_CURRENCY',
    pattern: /\b(?:USD|EUR|GBP|CAD|AUD|CHF|SGD|AED)\s*\d[\d,]*(?:\.\d+)?\b|\b\d[\d,]*(?:\.\d+)?\s+(?:dollars|euros|pounds|rupees)\b/i,
    message: 'Detected unredacted ISO or worded currency amount.',
  },
  {
    code: 'RESIDUAL_INTL_PHONE_OR_ID',
    pattern: /\+\d{1,3}[\s.-]?\d{3,5}[\s.-]?\d{3,6}\b|\b[A-Z]{5}\d{4}[A-Z]\b|\b\d{4}\s\d{4}\s\d{4}\b/,
    message: 'Detected unredacted international phone number or national ID pattern.',
  },
  {
    code: 'RESIDUAL_LABELED_ID',
    pattern: /\b(?:SSN|Tax\s*ID|EIN|TIN|NPI|MRN|Routing(?:\s*No\.?)?|Account(?:\s*No\.?|\s*#)?|Policy(?:\s*No\.?|\s*#)?|Member\s*ID|Passport)\s*[:#]\s*[A-Z0-9-]{4,24}\b/i,
    message: 'Detected unredacted labeled government, clinical, or account identifier.',
  },
];

const VALIDATION_LIMITATIONS: string[] = [
  'Pattern and redaction-map checks cannot detect arbitrary paraphrased context or unlisted proper nouns.',
  'Indirect inference from non-redacted domain ratios or structural relationships remains possible.',
];

function safeDecode(text: string): string {
  return text.replace(/(?:%[0-9A-Fa-f]{2})+/g, (seq) => {
    try {
      return decodeURIComponent(seq);
    } catch {
      return seq;
    }
  });
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeForPassageCheck(text: string): string {
  return text
    .toLowerCase()
    .replace(/[*_`~|#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractUrlText(payload: FormattedSharePayload): string {
  const parts: string[] = [];
  try {
    const gmailUrl = new URL(payload.gmailComposeUrl);
    parts.push(gmailUrl.searchParams.get('su') || '');
    parts.push(gmailUrl.searchParams.get('body') || '');
  } catch {
    // Structural check handles invalid URLs
  }
  try {
    const waUrl = new URL(payload.whatsappShareUrl);
    parts.push(waUrl.searchParams.get('text') || '');
  } catch {
    // Structural check handles invalid URLs
  }
  return parts.filter(Boolean).join('\n');
}

function checkStructuralIntegrity(payload: FormattedSharePayload): ExportValidationFinding[] {
  const findings: ExportValidationFinding[] = [];

  if (payload.mode !== 'MASKED_SAFE' && payload.mode !== 'UNMASKED_LOCAL') {
    findings.push({
      category: 'STRUCTURAL',
      code: 'INVALID_MODE',
      message: 'Export privacy mode is unrecognized.',
      severity: 'block',
    });
  }

  if (!payload.bodyText || !payload.bodyText.trim()) {
    findings.push({
      category: 'STRUCTURAL',
      code: 'EMPTY_BODY',
      message: 'Export body is empty; nothing to share.',
      severity: 'block',
    });
  }

  if (payload.characterCount !== payload.bodyText.length) {
    findings.push({
      category: 'STRUCTURAL',
      code: 'CHAR_COUNT_MISMATCH',
      message: 'Export character count does not match serialized body length.',
      severity: 'block',
    });
  }

  if (!payload.gmailComposeUrl.startsWith('https://mail.google.com/mail/?view=cm&fs=1&su=')) {
    findings.push({
      category: 'STRUCTURAL',
      code: 'INVALID_GMAIL_URL',
      message: 'Gmail compose URL failed structural validation.',
      severity: 'block',
    });
  }

  if (!payload.whatsappShareUrl.startsWith('https://api.whatsapp.com/send?text=')) {
    findings.push({
      category: 'STRUCTURAL',
      code: 'INVALID_WHATSAPP_URL',
      message: 'WhatsApp share URL failed structural validation.',
      severity: 'block',
    });
  }

  return findings;
}

export function countRedactionMapLeaks(
  targets: ReadonlyArray<string>,
  redactionMap?: Record<string, string>
): number {
  if (!redactionMap || targets.length === 0) return 0;

  const lowerTargets = targets.map((t) => t.toLowerCase());
  let leakCount = 0;

  for (const rawKey of Object.keys(redactionMap)) {
    const trimmed = rawKey.trim();
    if (trimmed.length < 2) continue;

    if (trimmed.length === 2) {
      const wordRe = new RegExp(`\\b${escapeRegExp(trimmed)}\\b`, 'i');
      if (targets.some((t) => wordRe.test(t))) {
        leakCount += 1;
      }
      continue;
    }

    const needle = trimmed.toLowerCase();
    if (lowerTargets.some((t) => t.includes(needle))) {
      leakCount += 1;
    }
  }

  return leakCount;
}

function checkKnownRedactionMapLeaks(
  combinedText: string,
  decodedText: string,
  redactionMap?: Record<string, string>
): ExportValidationFinding[] {
  const leakCount = countRedactionMapLeaks([combinedText, decodedText], redactionMap);
  if (leakCount === 0) return [];
  return [
    {
      category: 'KNOWN_RAW_PII',
      code: 'REDACTION_MAP_LEAK',
      message: `Detected ${leakCount} unmasked ${leakCount === 1 ? 'entry' : 'entries'} from the Stage 1 redaction map.`,
      severity: 'block',
    },
  ];
}

function checkSensitivePatterns(combinedText: string, decodedText: string): ExportValidationFinding[] {
  const findings: ExportValidationFinding[] = [];
  const targets = [combinedText, decodedText];

  if (targets.some((t) => containsPotentialPII(t))) {
    findings.push({
      category: 'PATTERN_MATCH',
      code: 'RESIDUAL_PII_PATTERN',
      message: 'Detected residual sensitive identifier, contact, or currency pattern.',
      severity: 'block',
    });
  }

  for (const rule of EXTRA_SENSITIVE_PATTERNS) {
    if (targets.some((t) => rule.pattern.test(t))) {
      findings.push({
        category: 'PATTERN_MATCH',
        code: rule.code,
        message: rule.message,
        severity: 'block',
      });
    }
  }

  return findings;
}

function checkRawPassageLeaks(
  bodyText: string,
  decodedBodyText: string,
  rawContent?: string
): ExportValidationFinding[] {
  if (!rawContent?.trim() || !bodyText.trim()) return [];

  const normalizedBody = normalizeForPassageCheck(bodyText);
  const normalizedDecodedBody = normalizeForPassageCheck(decodedBodyText);
  const rawLines = rawContent
    .split('\n')
    .map((line) => normalizeForPassageCheck(line))
    .filter((line) => {
      if (line.length < 20 || /^[\s\-=_*#]+$/.test(line)) return false;
      const wordCount = line.split(/\s+/).filter(Boolean).length;
      const hasDigits = /\d/.test(line);
      return hasDigits || (line.length >= 45 && wordCount >= 6);
    });

  let leakedLineCount = 0;
  for (const line of rawLines) {
    if (/^(?:\[redacted[^\]]*\]|person_[a-z0-9]+|organization_[a-z0-9]+|\s)+$/i.test(line)) {
      continue;
    }
    if (normalizedBody.includes(line) || normalizedDecodedBody.includes(line)) {
      leakedLineCount += 1;
    }
  }

  if (leakedLineCount === 0) return [];
  return [
    {
      category: 'RAW_PASSAGE_LEAK',
      code: 'VERBATIM_RAW_PASSAGE',
      message: `Detected ${leakedLineCount} verbatim raw document ${leakedLineCount === 1 ? 'passage' : 'passages'} in masked export.`,
      severity: 'block',
    },
  ];
}

/**
 * Validates a serialized export payload before any external share, clipboard copy,
 * or local file download. Fails closed in MASKED_SAFE mode and never echoes raw PII.
 */
export function validateExportPayload(options: ValidateExportOptions): ExportValidationResult {
  const { payload, redactionMap, rawContent } = options;
  const findings: ExportValidationFinding[] = [...checkStructuralIntegrity(payload)];

  if (payload.mode === 'MASKED_SAFE') {
    const urlText = extractUrlText(payload);
    const combinedText = `${payload.subject}\n${payload.bodyText}\n${urlText}`;
    const decodedText = safeDecode(combinedText);
    const decodedBodyText = safeDecode(payload.bodyText);

    findings.push(...checkKnownRedactionMapLeaks(combinedText, decodedText, redactionMap));
    findings.push(...checkSensitivePatterns(combinedText, decodedText));
    findings.push(...checkRawPassageLeaks(payload.bodyText, decodedBodyText, rawContent));

    const hasRawContent = Boolean(rawContent?.trim());
    const hasRedactionMap = Boolean(
      redactionMap && Object.keys(redactionMap).some((k) => k.trim().length > 0)
    );
    if (!hasRawContent && !hasRedactionMap) {
      findings.push({
        category: 'STRUCTURAL',
        code: 'MISSING_VALIDATION_CONTEXT',
        message:
          'Both rawContent and redactionMap were empty or omitted; only generic pattern checks ran.',
        severity: 'warn',
      });
    }

    const hasBlock = findings.some((f) => f.severity === 'block');
    return {
      valid: !hasBlock,
      mode: payload.mode,
      canShareExternally: !hasBlock,
      canDownloadOrCopy: !hasBlock,
      requiresConfirmation: false,
      findings,
      limitations: VALIDATION_LIMITATIONS,
      summary: hasBlock
        ? 'Masked export blocked by privacy validation.'
        : 'Masked export passed local privacy validation.',
    };
  }

  const hasStructuralBlock = findings.some((f) => f.severity === 'block');
  return {
    valid: !hasStructuralBlock,
    mode: 'UNMASKED_LOCAL',
    canShareExternally: !hasStructuralBlock,
    canDownloadOrCopy: !hasStructuralBlock,
    requiresConfirmation: true,
    findings,
    limitations: VALIDATION_LIMITATIONS,
    summary: hasStructuralBlock
      ? 'Unmasked export blocked due to invalid payload structure.'
      : 'Unmasked export ready; explicit user confirmation required for external sharing.',
  };
}
