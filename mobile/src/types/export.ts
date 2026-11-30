export type ExportPrivacyMode = 'MASKED_SAFE' | 'UNMASKED_LOCAL';

export type ExportShareChannel =
  | 'GMAIL'
  | 'WHATSAPP'
  | 'CLIPBOARD'
  | 'MARKDOWN_FILE'
  | 'TEXT_FILE';

export interface FormattedSharePayload {
  mode: ExportPrivacyMode;
  subject: string;
  bodyText: string;
  maskedEntityCount: number;
  characterCount: number;
  gmailComposeUrl: string;
  whatsappShareUrl: string;
  isGmailOversized?: boolean;
  isWhatsappOversized?: boolean;
}

export type ExportValidationCategory =
  | 'KNOWN_RAW_PII'
  | 'PATTERN_MATCH'
  | 'STRUCTURAL'
  | 'RAW_PASSAGE_LEAK';

export interface ExportValidationFinding {
  category: ExportValidationCategory;
  code: string;
  message: string;
  severity: 'block' | 'warn';
}

export interface ExportValidationResult {
  valid: boolean;
  mode: ExportPrivacyMode;
  canShareExternally: boolean;
  canDownloadOrCopy: boolean;
  requiresConfirmation: boolean;
  findings: ExportValidationFinding[];
  limitations: string[];
  summary: string;
}

export interface ExportReceipt {
  id: string;
  runId: string;
  timestamp: string;
  mode: ExportPrivacyMode;
  channel: ExportShareChannel;
  maskedEntityCount: number;
  characterCount: number;
  validationPassed: boolean;
  confirmedByUser: boolean;
  truncatedForUrl: boolean;
}
