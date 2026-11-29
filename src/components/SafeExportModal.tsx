import React from 'react';
import type { AbstractTopology } from '../types/prism';
import type { BenchmarkFinding } from '../types/benchmark';
import type { MetricDelta } from '../types/longitudinal';
import type { ExportPrivacyMode, ExportReceipt, ExportShareChannel } from '../types/export';
import { buildExportPayload } from '../lib/prism/exportFormatter';
import { validateExportPayload } from '../lib/prism/exportPrivacyValidator';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  AlertTriangle,
  X,
  Copy,
  Check,
  Download,
  Mail,
  MessageCircle,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';

export interface SafeExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeRunId?: string | null;
  isPipelineRunning?: boolean;
  rawContent?: string;
  hydratedReport: string;
  topology?: AbstractTopology | null;
  documentTitle?: string;
  redactionMap?: Record<string, string>;
  benchmarkFindings?: BenchmarkFinding[];
  metricDeltas?: MetricDelta[];
}

const ORG_LABEL_RE =
  /\b(?:Company|Organization|Org|Disclosing Party|Receiving Party|Employer|Provider|Hospital|Clinic|Vendor|Institution)[ \t]*:[ \t]*([A-Z][A-Za-z0-9&.,'’-]+(?:[ \t]+[A-Z0-9][A-Za-z0-9&.,'’-]*){0,5})/g;

const PERSON_LABEL_RE =
  /\b(?:Patient(?:[ \t]+Name)?|Client|Customer|Employee(?:[ \t]+Name)?|Doctor|Physician|Attending(?:[ \t]+Physician)?|Signatory|Subject|Target|CFO|CEO|CTO|Name|Filed[ \t]+By|Inventor)[ \t]*:[ \t]*([A-Z][a-zA-Z.'-]+(?:[ \t]+[A-Z][a-zA-Z.'-]+){0,3})/g;

const TITLE_PERSON_RE = /\b(?:Dr|Mr|Mrs|Ms|Prof)\.?\s+[A-Z][A-Za-z.'-]+(?:\s+[A-Z][A-Za-z.'-]+){0,2}\b/g;

const ORG_SUFFIX_RE =
  /\b[A-Z][A-Za-z0-9&.'-]*(?:[ \t]+[A-Z][A-Za-z0-9&.'-]*){0,4}[ \t]+(?:Pvt\.?[ \t]*Ltd\.?|Pty\.?[ \t]*Ltd\.?|Inc\.?|LLC|Ltd\.?|Corp\.?|Corporation|LLP|LP|GmbH|PLC|Group|Partners|Holdings|Bank|University|Trust|Therapeutics|Technologies|Robotics|Hospital|Clinic|Labs)\b/g;

function indexToTag(index: number): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (index < letters.length) return letters[index]!;
  return `${letters[index % letters.length]}${Math.floor(index / letters.length)}`;
}

export function deriveFallbackRedactionMap(
  rawContent?: string,
  topology?: AbstractTopology | null
): Record<string, string> {
  const map: Record<string, string> = {};
  let personIdx = 0;
  let orgIdx = 0;

  const addOrg = (raw: string) => {
    const clean = raw.trim();
    if (clean.length > 1 && !/^(?:Organization_|Company_|\[)/i.test(clean) && !map[clean]) {
      map[clean] = `[ORGANIZATION_${indexToTag(orgIdx++)}]`;
    }
  };

  const addPerson = (raw: string) => {
    const clean = raw.trim();
    if (clean.length > 1 && !/^(?:Person_|\[)/i.test(clean) && !map[clean]) {
      map[clean] = `[PERSON_${indexToTag(personIdx++)}]`;
    }
  };

  if (topology?.entities) {
    for (const entity of topology.entities) {
      if (entity.type === 'person') addPerson(entity.label);
      if (entity.type === 'organization' || entity.type === 'company') addOrg(entity.label);
    }
  }

  if (!rawContent?.trim()) return map;

  for (const m of rawContent.matchAll(ORG_LABEL_RE)) {
    if (m[1]) addOrg(m[1]);
  }
  for (const m of rawContent.matchAll(ORG_SUFFIX_RE)) {
    if (m[0]) addOrg(m[0]);
  }
  for (const m of rawContent.matchAll(PERSON_LABEL_RE)) {
    if (m[1]) addPerson(m[1]);
  }
  for (const m of rawContent.matchAll(TITLE_PERSON_RE)) {
    if (m[0]) addPerson(m[0]);
  }

  return map;
}

export const SafeExportModal: React.FC<SafeExportModalProps> = ({
  isOpen,
  onClose,
  activeRunId = null,
  isPipelineRunning = false,
  rawContent = '',
  hydratedReport,
  topology = null,
  documentTitle = 'prism-safe-export',
  redactionMap,
  benchmarkFindings = [],
  metricDeltas = [],
}) => {
  const [mode, setMode] = React.useState<ExportPrivacyMode>('MASKED_SAFE');
  const [unmaskedConfirmed, setUnmaskedConfirmed] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = React.useState<ExportReceipt | null>(null);

  const modalRef = React.useRef<HTMLDivElement | null>(null);
  const closeBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);
  const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    if (isOpen) {
      previousFocusRef.current =
        typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
      setMode('MASKED_SAFE');
      setUnmaskedConfirmed(false);
      setCopied(false);
      setActionError(null);
      setLastReceipt(null);
      const timer = setTimeout(() => closeBtnRef.current?.focus(), 0);
      return () => clearTimeout(timer);
    } else if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [isOpen, activeRunId]);

  React.useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'Tab' && modalRef.current) {
        const focusables = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const effectiveRedactionMap = React.useMemo(() => {
    if (redactionMap && Object.keys(redactionMap).length > 0) {
      return redactionMap;
    }
    return deriveFallbackRedactionMap(rawContent, topology);
  }, [redactionMap, rawContent, topology]);

  const payload = React.useMemo(
    () =>
      buildExportPayload({
        mode,
        title: documentTitle,
        hydratedReport,
        redactionMap: effectiveRedactionMap,
        benchmarkFindings,
        metricDeltas,
      }),
    [mode, documentTitle, hydratedReport, effectiveRedactionMap, benchmarkFindings, metricDeltas]
  );

  const validation = React.useMemo(
    () =>
      validateExportPayload({
        payload,
        redactionMap: effectiveRedactionMap,
        rawContent,
      }),
    [payload, effectiveRedactionMap, rawContent]
  );

  if (!isOpen) return null;

  const isIncomplete = Boolean(isPipelineRunning) || !hydratedReport.trim();
  const fullClipboardText = `${payload.subject}\n\n${payload.bodyText}`;
  const isMasked = mode === 'MASKED_SAFE';
  const canDownloadOrCopy =
    !isIncomplete &&
    validation.canDownloadOrCopy &&
    (isMasked || unmaskedConfirmed);
  const canOpenExternalShare =
    !isIncomplete &&
    validation.canShareExternally &&
    (isMasked || unmaskedConfirmed);
  const isAnyUrlOversized = Boolean(payload.isGmailOversized || payload.isWhatsappOversized);

  const recordReceipt = (channel: ExportShareChannel, truncatedForUrl: boolean) => {
    setLastReceipt({
      id: `exp_${Date.now()}`,
      runId: activeRunId || 'local-session',
      timestamp: new Date().toLocaleTimeString(),
      mode,
      channel,
      maskedEntityCount: payload.maskedEntityCount,
      characterCount: payload.characterCount,
      validationPassed: validation.valid,
      confirmedByUser: isMasked ? true : unmaskedConfirmed,
      truncatedForUrl,
    });
  };

  const copyToClipboard = async (text: string): Promise<boolean> => {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      setActionError('Clipboard API is unavailable in this browser context. Use Download instead.');
      return false;
    }
    try {
      await navigator.clipboard.writeText(text);
      setActionError(null);
      return true;
    } catch {
      setActionError('Unable to write to clipboard. Check browser permissions or download locally.');
      return false;
    }
  };

  const handleCopyText = async () => {
    if (!canDownloadOrCopy) return;
    const ok = await copyToClipboard(fullClipboardText);
    if (ok) {
      setCopied(true);
      recordReceipt('CLIPBOARD', false);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleExternalShare = async (
    channel: 'GMAIL' | 'WHATSAPP',
    url: string,
    isOversized: boolean
  ) => {
    if (!canOpenExternalShare) return;
    // Open synchronously to preserve user-gesture activation in Safari/strict browsers
    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    const copiedOk = await copyToClipboard(fullClipboardText);
    if (!opened && !copiedOk) {
      setActionError('Popup was blocked and clipboard copy failed. Use Download (.md / .txt) below.');
      return;
    }
    if (!opened && copiedOk) {
      setActionError('Popup blocked by browser. Full text was copied—allow popups or paste manually.');
    }
    recordReceipt(channel, isOversized);
  };

  const handleDownload = (ext: 'md' | 'txt') => {
    if (!canDownloadOrCopy) return;
    const baseName = (documentTitle || 'prism-export')
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .toLowerCase();
    const suffix = isMasked ? 'masked' : 'unmasked';
    const content = ext === 'md' ? `# ${payload.subject}\n\n${payload.bodyText}` : fullClipboardText;
    const mime = ext === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8';

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${baseName}-${suffix}.${ext}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setActionError(null);
    recordReceipt(ext === 'md' ? 'MARKDOWN_FILE' : 'TEXT_FILE', false);
  };

  const handleModeSwitch = (nextMode: ExportPrivacyMode) => {
    setMode(nextMode);
    setUnmaskedConfirmed(false);
    setActionError(null);
    setLastReceipt(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="safe-export-title"
    >
      <div
        onClick={onClose}
        className="fixed inset-0 bg-[#18181B]/30 backdrop-blur-[2px] transition-opacity"
        aria-hidden="true"
      />

      <div
        ref={modalRef}
        className="relative z-10 w-full max-w-3xl max-h-[90vh] bg-[#FFFFFF] rounded-2xl border border-[#E6E5E0] shadow-[0_20px_50px_rgba(24,24,27,0.14)] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E6E5E0] flex items-center justify-between gap-3 bg-[#FFFFFF] shrink-0">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                isMasked
                  ? validation.valid
                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#15803D]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                  : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
              }`}
            >
              {isMasked ? (
                validation.valid ? <ShieldCheck className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
            </div>
            <div>
              <h2 id="safe-export-title" className="text-sm sm:text-base font-semibold text-[#18181B] tracking-tight">
                Safe-to-Share Export
              </h2>
              <p className="text-xs text-[#6B7280]">
                Inspect and validate the exact plain-text brief before sharing or downloading.
              </p>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#71717A] hover:text-[#18181B] hover:bg-[#F7F7F5] transition-colors cursor-pointer"
            aria-label="Close Safe Export modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Middle Region (Mode + Status + Preview) */}
        <div className="flex-1 overflow-y-auto flex flex-col">
          {/* Mode Switcher & Validation Status */}
          <div className="px-5 py-3.5 bg-[#F7F7F5] border-b border-[#E6E5E0] space-y-2.5">
            <div
              className="inline-grid grid-cols-2 p-1 rounded-xl bg-[#FFFFFF] border border-[#E6E5E0] w-full sm:w-auto"
              role="group"
              aria-label="Export privacy mode"
            >
              <button
                type="button"
                aria-pressed={isMasked}
                onClick={() => handleModeSwitch('MASKED_SAFE')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                  isMasked
                    ? 'bg-[#18181B] text-[#FFFFFF]'
                    : 'text-[#6B7280] hover:text-[#18181B]'
                }`}
              >
                <ShieldCheck className={`w-3.5 h-3.5 ${isMasked ? 'text-[#4ADE80]' : ''}`} />
                <span>Masked (Zero-PII Safe)</span>
              </button>

              <button
                type="button"
                aria-pressed={!isMasked}
                onClick={() => handleModeSwitch('UNMASKED_LOCAL')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                  !isMasked
                    ? 'bg-[#18181B] text-[#FFFFFF]'
                    : 'text-[#6B7280] hover:text-[#18181B]'
                }`}
              >
                <Lock className={`w-3.5 h-3.5 ${!isMasked ? 'text-[#FBBF24]' : ''}`} />
                <span>Unmasked (Full Local)</span>
              </button>
            </div>

            {isIncomplete && (
              <div
                role="alert"
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-xs font-medium"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {isPipelineRunning
                    ? 'Analysis is still running. Export is locked until the report completes.'
                    : 'No completed report available yet. Run an analysis before exporting.'}
                </span>
              </div>
            )}

            {!isIncomplete && isMasked && validation.valid && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#15803D] text-xs font-medium">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span className="tabular-nums">
                  {payload.maskedEntityCount} sensitive items masked • Local privacy check passed
                </span>
              </div>
            )}

            {!isIncomplete && isMasked && !validation.valid && (
              <div
                role="alert"
                className="px-3 py-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs space-y-1"
              >
                <div className="flex items-center gap-2 font-semibold">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Sharing blocked: privacy validation failed</span>
                </div>
                <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                  {validation.findings.map((f, i) => (
                    <li key={`${f.code}-${i}`}>{f.message}</li>
                  ))}
                </ul>
              </div>
            )}

            {!isIncomplete && !isMasked && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-xs font-medium">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Contains raw local names &amp; figures • External apps receive the full text</span>
                </div>

                <label className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl bg-[#FFFFFF] border border-[#FDE68A] text-xs text-[#18181B] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={unmaskedConfirmed}
                    onChange={(e) => setUnmaskedConfirmed(e.target.checked)}
                    className="mt-0.5 rounded border-[#D4D4D8] accent-[#18181B] cursor-pointer"
                  />
                  <span>
                    I confirm this unmasked brief contains sensitive local data and I am exporting or sharing
                    it only for trusted recipients.
                  </span>
                </label>
              </div>
            )}

            {!isIncomplete && isAnyUrlOversized && validation.valid && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FFFFFF] border border-[#E6E5E0] text-[#52525B] text-[11px]">
                <AlertTriangle className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                <span>
                  Report exceeds browser URL limits: Gmail/WhatsApp links carry only a short notice. Use Copy Text or Download (.md / .txt) for the full report.
                </span>
              </div>
            )}

            {actionError && (
              <div
                role="alert"
                className="px-3 py-2 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs"
              >
                {actionError}
              </div>
            )}

            {lastReceipt && (
              <div
                aria-live="polite"
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#15803D] text-[11px] font-medium"
              >
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Export Receipt ({lastReceipt.channel}): {lastReceipt.mode} • {lastReceipt.characterCount.toLocaleString()} chars • {lastReceipt.timestamp}
                  </span>
                </div>
                {lastReceipt.truncatedForUrl && (
                  <span className="font-mono text-[10px] text-[#B45309]">URL truncated; full text copied</span>
                )}
              </div>
            )}
          </div>

          {/* Live Preview Pane */}
          <div className="p-5 bg-[#F7F7F5] flex-1">
            <div className="bg-[#FFFFFF] rounded-xl border border-[#E6E5E0] overflow-hidden">
              <div className="px-4 py-2.5 bg-[#FFFFFF] border-b border-[#E6E5E0] flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-semibold text-[#18181B] uppercase tracking-wider">
                  Live Plain-Text Preview
                </span>
                <span className="text-[11px] font-mono text-[#6B7280] tabular-nums">
                  {payload.characterCount.toLocaleString()} chars
                </span>
              </div>

              <div className="px-4 py-2.5 bg-[#F7F7F5]/70 border-b border-[#E6E5E0] text-xs">
                <span className="font-mono text-[#6B7280] mr-2">Subject:</span>
                <span className="font-semibold text-[#18181B]">{payload.subject}</span>
              </div>

              <pre className="p-4 font-mono text-xs leading-relaxed text-[#18181B] whitespace-pre-wrap max-h-[340px] overflow-y-auto selection:bg-[#ECFDF5]">
                {isIncomplete
                  ? 'Waiting for completed report...'
                  : isMasked && !validation.valid
                    ? 'Preview hidden because masked privacy validation failed.'
                    : payload.bodyText || 'No report content available to preview.'}
              </pre>
            </div>
          </div>
        </div>

        {/* One-Click Action Buttons Footer */}
        <div className="px-5 py-4 bg-[#FFFFFF] border-t border-[#E6E5E0] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                void handleExternalShare(
                  'GMAIL',
                  payload.gmailComposeUrl,
                  Boolean(payload.isGmailOversized)
                )
              }
              disabled={!canOpenExternalShare}
              title={
                canOpenExternalShare
                  ? payload.isGmailOversized
                    ? 'Copy full text & open Gmail with notice'
                    : 'Copy full text & open Gmail compose'
                  : 'Complete validation and confirmation above to enable external sharing'
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-[#FFFFFF] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>{payload.isGmailOversized ? 'Gmail (Copy + Notice)' : 'Send via Gmail'}</span>
              <ExternalLink className="w-3 h-3 opacity-70" />
            </button>

            <button
              type="button"
              onClick={() =>
                void handleExternalShare(
                  'WHATSAPP',
                  payload.whatsappShareUrl,
                  Boolean(payload.isWhatsappOversized)
                )
              }
              disabled={!canOpenExternalShare}
              title={
                canOpenExternalShare
                  ? payload.isWhatsappOversized
                    ? 'Copy full text & open WhatsApp with notice'
                    : 'Copy full text & open WhatsApp share'
                  : 'Complete validation and confirmation above to enable external sharing'
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-[#FFFFFF] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>{payload.isWhatsappOversized ? 'WhatsApp (Copy + Notice)' : 'Send via WhatsApp'}</span>
              <ExternalLink className="w-3 h-3 opacity-70" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyText()}
              disabled={!canDownloadOrCopy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E5E0] bg-[#FFFFFF] hover:bg-[#F7F7F5] text-xs font-semibold text-[#18181B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#15803D]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#6B7280]" />
              )}
              <span>{copied ? 'Copied!' : 'Copy Text'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleDownload('md')}
              disabled={!canDownloadOrCopy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E5E0] bg-[#FFFFFF] hover:bg-[#F7F7F5] text-xs font-semibold text-[#18181B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#6B7280]" />
              <span>.md</span>
            </button>

            <button
              type="button"
              onClick={() => handleDownload('txt')}
              disabled={!canDownloadOrCopy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E5E0] bg-[#FFFFFF] hover:bg-[#F7F7F5] text-xs font-semibold text-[#18181B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#6B7280]" />
              <span>.txt</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SafeExportModal;
