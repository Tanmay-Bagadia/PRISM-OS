import React from 'react';
import type { AbstractTopology, ReasoningBlueprint, StageTelemetry } from '../types/prism';
import type { BenchmarkTopology } from '../types/benchmark';
import type { DiffTopology } from '../types/longitudinal';
import type { PrivacyProofBundle, ProofVerificationResult } from '../types/privacyProof';
import { buildPrivacyProof, verifyPrivacyProofBundle } from '../lib/prism/privacyProof';
import {
  ShieldCheck,
  ShieldAlert,
  X,
  Code,
  Download,
  Copy,
  Check,
  ChevronDown,
  Lock,
  Upload,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

interface PrivacyReceiptDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeRunId?: string | null;
  topology: AbstractTopology | null;
  blueprint: ReasoningBlueprint | null;
  telemetry: StageTelemetry[] | null;
  activeFileNames?: string[];
  rawContentBytes?: number;
  redactionMap?: Record<string, string>;
  benchmarkTopology?: BenchmarkTopology | null;
  diffTopology?: DiffTopology | null;
  onOpenLeakageSimulator?: () => void;
}

function shortHash(hash: string | null | undefined): string {
  if (!hash) return '—';
  const clean = hash.replace(/^sha256:/, '');
  if (clean.length <= 16) return hash;
  return `sha256:${clean.slice(0, 6)}...${clean.slice(-6)}`;
}

export const PrivacyReceiptDrawer: React.FC<PrivacyReceiptDrawerProps> = ({
  isOpen,
  onClose,
  activeRunId = null,
  topology,
  blueprint,
  telemetry,
  activeFileNames = [],
  rawContentBytes = 0,
  redactionMap,
  benchmarkTopology = null,
  diffTopology = null,
  onOpenLeakageSimulator,
}) => {
  const [proof, setProof] = React.useState<PrivacyProofBundle | null>(null);
  const [copiedTopo, setCopiedTopo] = React.useState(false);
  const [copiedBp, setCopiedBp] = React.useState(false);
  const [verifyResult, setVerifyResult] = React.useState<ProofVerificationResult | null>(null);
  const verifyInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  React.useEffect(() => {
    if (!isOpen) {
      setVerifyResult(null);
      return;
    }
    let cancelled = false;
    void buildPrivacyProof({
      runId: activeRunId,
      topology,
      blueprint,
      telemetry,
      activeFileNames,
      rawContentBytes,
      redactionMap,
      benchmarkTopology,
      diffTopology,
    }).then((built) => {
      if (!cancelled) setProof(built);
    });
    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    activeRunId,
    topology,
    blueprint,
    telemetry,
    activeFileNames,
    rawContentBytes,
    redactionMap,
    benchmarkTopology,
    diffTopology,
  ]);

  if (!isOpen) return null;

  const stage1 = telemetry?.[0];
  const stage2 = telemetry?.[1];
  const stage3 = telemetry?.[2];

  const topoJson = topology ? JSON.stringify(topology, null, 2) : '';
  const bpJson = blueprint ? JSON.stringify(blueprint, null, 2) : '';
  const proofJson = proof ? JSON.stringify(proof, null, 2) : '';

  const handleCopy = async (type: 'topology' | 'blueprint') => {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(type === 'topology' ? topoJson : bpJson);
      if (type === 'topology') {
        setCopiedTopo(true);
        setTimeout(() => setCopiedTopo(false), 2000);
      } else {
        setCopiedBp(true);
        setTimeout(() => setCopiedBp(false), 2000);
      }
    } catch {
      // Ignore clipboard write errors in restricted contexts
    }
  };

  const handleDownloadVerification = () => {
    if (!proof) return;
    const blob = new Blob([JSON.stringify(proof, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `prism-privacy-proof-${proof.runId}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleVerifyUploadedFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as PrivacyProofBundle;
      const result = await verifyPrivacyProofBundle(parsed);
      setVerifyResult(result);
    } catch {
      setVerifyResult({ valid: false, reason: 'Invalid JSON file; could not parse proof bundle.' });
    }
  };

  const verdict = proof?.verdict ?? 'NO_RUN';
  const isNoRun = verdict === 'NO_RUN';
  const isWarning = verdict === 'WARNING_RESIDUAL_PII';

  return (
    <div className="fixed inset-0 z-50 overflow-hidden" role="dialog" aria-modal="true" aria-labelledby="privacy-receipt-title">
      <div
        className="fixed inset-0 bg-[#18181B]/20 dark:bg-black/70 backdrop-blur-[2px] transition-opacity duration-300"
        onClick={onClose}
        aria-hidden="true"
      />

      <section className="fixed top-0 right-0 bottom-0 w-full sm:w-[460px] bg-white dark:bg-slate-900 border-l border-[#E6E5E0] dark:border-slate-800 shadow-[-8px_0_24px_0_rgba(24,24,27,0.06)] dark:shadow-2xl z-50 flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-300 ease-out">
        {/* Header */}
        <div className="p-6 border-b border-[#F0EFEA] dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                isWarning
                  ? 'bg-[#FEF2F2] text-[#B91C1C] dark:bg-red-950/50 dark:text-red-400'
                  : isNoRun
                    ? 'bg-[#F4F4F5] text-[#52525B] dark:bg-slate-800 dark:text-slate-400'
                    : 'bg-[#ECFDF5] text-[#15803D] dark:bg-emerald-950/50 dark:text-emerald-400'
              }`}
            >
              {isWarning ? <ShieldAlert className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
            </div>
            <div>
              <h3 id="privacy-receipt-title" className="text-base font-semibold text-[#18181B] dark:text-slate-100">
                Privacy Proof Receipt
              </h3>
              <p className="text-xs text-[#6B7280] dark:text-slate-400">
                SHA-256 boundary audit of local vs. cloud data
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Privacy Proof Receipt"
            className="w-8 h-8 rounded-lg hover:bg-[#F4F4F5] dark:hover:bg-slate-800 text-[#6B7280] dark:text-slate-400 hover:text-[#18181B] dark:hover:text-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 flex-1 space-y-5">
          {/* Summary Ticket */}
          <div className="rounded-xl border border-dashed border-[#D4D4D8] dark:border-slate-700 bg-[#F7F7F5] dark:bg-slate-950/80 p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6E5E0] dark:border-slate-800">
              <span className="text-xs font-medium text-[#4B5563] dark:text-slate-400">Boundary Verdict</span>
              {isNoRun ? (
                <span className="text-xs font-semibold text-[#52525B] dark:text-slate-400">No Run Executed Yet</span>
              ) : isWarning ? (
                <span className="text-xs font-bold text-[#B91C1C] dark:text-red-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{proof?.rawPiiLeakCount || 1} Boundary Alert(s)</span>
                </span>
              ) : (
                <span className="text-xs font-bold text-[#15803D] dark:text-emerald-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#15803D] dark:bg-emerald-400 animate-pulse" />
                  <span>
                    {verdict === 'VERIFIED_LOCAL_ONLY'
                      ? 'Verified 100% Local (0 B Cloud)'
                      : 'Local Redaction Applied'}
                  </span>
                </span>
              )}
            </div>

            {!isNoRun && verdict !== 'VERIFIED_LOCAL_ONLY' && (
              <p className="text-[11px] text-[#4B5563] dark:text-slate-400 leading-relaxed">
                Defense-in-depth local redaction — inspect the outbound topology below or run the Leakage Simulator to verify residual re-identification risk.
              </p>
            )}

            {/* Kept On-Device vs. Sent to Cloud */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg bg-white dark:bg-slate-900 border border-[#E6E5E0] dark:border-slate-800 px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-[#6B7280] dark:text-slate-400 font-semibold">
                  Kept On-Device
                </div>
                <div className="text-sm font-bold text-[#18181B] dark:text-slate-100 font-mono tabular-nums mt-0.5">
                  {proof ? `${proof.localBytesKept.toLocaleString()} B` : '0 B'}
                </div>
              </div>
              <div className="rounded-lg bg-white dark:bg-slate-900 border border-[#E6E5E0] dark:border-slate-800 px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-[#6B7280] dark:text-slate-400 font-semibold">
                  Sent to Cloud
                </div>
                <div className="text-sm font-bold text-[#15803D] dark:text-emerald-400 font-mono tabular-nums mt-0.5">
                  {proof ? `${proof.cloudBytesSent.toLocaleString()} B` : '0 B'}
                </div>
              </div>
            </div>

            {/* 3-Step Execution Chain */}
            {!isNoRun && (
              <div className="space-y-2.5 pt-1">
                <span className="text-[11px] uppercase tracking-wider text-[#6B7280] dark:text-slate-400 font-bold">
                  Execution Chain
                </span>

                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#E4E4DF] dark:bg-slate-800 text-[#18181B] dark:text-slate-100 text-[11px] font-bold flex items-center justify-center">
                      1
                    </span>
                    <span className="font-medium text-[#18181B] dark:text-slate-100">Local Topology Extraction</span>
                  </div>
                  <span className="text-[11px] font-mono text-[#15803D] dark:text-emerald-400 bg-[#ECFDF5] dark:bg-emerald-950/50 px-2 py-0.5 rounded border border-[#A7F3D0] dark:border-emerald-800/70">
                    {stage1?.fallbackUsed ? 'Local Scrubber' : stage1?.inferenceSource || 'ON_DEVICE'}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#E4E4DF] dark:bg-slate-800 text-[#18181B] dark:text-slate-100 text-[11px] font-bold flex items-center justify-center">
                      2
                    </span>
                    <span className="font-medium text-[#18181B] dark:text-slate-100">Blueprint Reasoning</span>
                  </div>
                  <span
                    className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                      stage2?.cacheStatus === 'hit'
                        ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] dark:bg-amber-950/50 dark:text-amber-400 dark:border-amber-800/70'
                        : stage2?.inferenceSource === 'IN_CLOUD'
                          ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] dark:bg-blue-950/50 dark:text-blue-400 dark:border-blue-800/70'
                          : 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0] dark:bg-emerald-950/50 dark:text-emerald-400 dark:border-emerald-800/70'
                    }`}
                  >
                    {stage2?.cacheStatus === 'hit'
                      ? 'Cache HIT (0 B)'
                      : `${stage2?.inferenceSource || 'ON_DEVICE'} (${stage2?.bytesSentToCloud ?? 0} B)`}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#E4E4DF] dark:bg-slate-800 text-[#18181B] dark:text-slate-100 text-[11px] font-bold flex items-center justify-center">
                      3
                    </span>
                    <span className="font-medium text-[#18181B] dark:text-slate-100">Grounded Local Hydration</span>
                  </div>
                  <span className="text-[11px] font-mono text-[#15803D] dark:text-emerald-400 bg-[#ECFDF5] dark:bg-emerald-950/50 px-2 py-0.5 rounded border border-[#A7F3D0] dark:border-emerald-800/70">
                    {stage3?.inferenceSource || 'ON_DEVICE'} (0 B)
                  </span>
                </div>
              </div>
            )}

            {/* Boundary Checks */}
            {proof && proof.checks.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-[#E6E5E0] dark:border-slate-800">
                <span className="text-[11px] uppercase tracking-wider text-[#6B7280] dark:text-slate-400 font-bold">
                  Boundary Checks
                </span>
                {proof.checks.map((chk) => (
                  <div key={chk.id} className="flex items-start justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 text-[#18181B] dark:text-slate-100 font-medium">
                      {chk.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-[#B91C1C] dark:text-red-400 shrink-0" />
                      )}
                      <span>{chk.label}</span>
                    </div>
                    <span className="text-[#6B7280] dark:text-slate-400 font-mono text-right">{chk.detail}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Real Telemetry & Digest Footer */}
            <div className="pt-3 border-t border-[#E6E5E0] dark:border-slate-800 flex items-center justify-between text-xs text-[#6B7280] dark:text-slate-400">
              <span>
                Latency:{' '}
                <strong className="text-[#18181B] dark:text-slate-100 font-semibold tabular-nums">
                  {proof ? `${proof.totalLatencyMs}ms` : '—'}
                </strong>
              </span>
              <span title={proof?.topologyHash || proof?.proofDigest || ''}>
                Digest:{' '}
                <strong className="font-mono text-[#18181B] dark:text-slate-100">
                  {shortHash(proof?.topologyHash || proof?.proofDigest)}
                </strong>
              </span>
            </div>
          </div>

          {/* Proof Bundle JSON */}
          <details className="group bg-white dark:bg-slate-900 rounded-xl border border-[#E6E5E0] dark:border-slate-800 p-3.5 text-xs cursor-pointer">
            <summary className="font-medium text-[#18181B] dark:text-slate-100 flex items-center justify-between list-none">
              <span className="flex items-center gap-1.5 font-medium">
                <Code className="w-4 h-4 text-[#6B7280] dark:text-slate-400" />
                <span>Verifiable Proof Bundle (prism-privacy-proof-v1)</span>
              </span>
              <ChevronDown className="w-4 h-4 text-[#6B7280] dark:text-slate-400 group-open:rotate-180 transition-transform" />
            </summary>
            <pre className="mt-3 p-3 bg-[#18181B] dark:bg-slate-950 text-[#A7F3D0] dark:text-emerald-300 border border-transparent dark:border-slate-800 rounded-lg text-[11px] font-mono leading-relaxed overflow-x-auto max-h-56">
              {proofJson || 'Computing proof bundle...'}
            </pre>
          </details>

          {/* Stage 1 Abstract Topology */}
          <details className="group bg-white dark:bg-slate-900 rounded-xl border border-[#E6E5E0] dark:border-slate-800 p-3.5 text-xs cursor-pointer">
            <summary className="font-medium text-[#18181B] dark:text-slate-100 flex items-center justify-between list-none">
              <span className="flex items-center gap-1.5 font-medium">
                <Lock className="w-4 h-4 text-[#15803D] dark:text-emerald-400" />
                <span>
                  Stage 1 Abstract Topology {proof && topology ? `(${proof.topologyBytes} B)` : ''}
                </span>
              </span>
              <ChevronDown className="w-4 h-4 text-[#6B7280] dark:text-slate-400 group-open:rotate-180 transition-transform" />
            </summary>
            {topology ? (
              <div className="mt-3 space-y-2">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleCopy('topology')}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#6B7280] dark:text-slate-400 hover:text-[#18181B] dark:hover:text-slate-100 hover:bg-[#F4F4F5] dark:hover:bg-slate-800 transition-colors"
                    title="Copy Abstract Topology JSON"
                  >
                    {copiedTopo ? <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedTopo ? 'Copied' : 'Copy JSON'}</span>
                  </button>
                </div>
                <pre className="p-3 bg-[#18181B] dark:bg-slate-950 text-[#A7F3D0] dark:text-emerald-300 border border-transparent dark:border-slate-800 rounded-lg text-[11px] font-mono leading-relaxed overflow-x-auto max-h-56">
                  {topoJson}
                </pre>
              </div>
            ) : (
              <p className="mt-3 text-xs text-[#6B7280] dark:text-slate-400 italic">
                Stage 1 executes on-device when you run an analysis.
              </p>
            )}
          </details>

          {/* Stage 2 Reasoning Blueprint */}
          <details className="group bg-white dark:bg-slate-900 rounded-xl border border-[#E6E5E0] dark:border-slate-800 p-3.5 text-xs cursor-pointer">
            <summary className="font-medium text-[#18181B] dark:text-slate-100 flex items-center justify-between list-none">
              <span className="flex items-center gap-1.5 font-medium">
                <Code className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400" />
                <span>Stage 2 Reasoning Blueprint</span>
              </span>
              <ChevronDown className="w-4 h-4 text-[#6B7280] dark:text-slate-400 group-open:rotate-180 transition-transform" />
            </summary>
            {blueprint ? (
              <div className="mt-3 space-y-2">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleCopy('blueprint')}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#6B7280] dark:text-slate-400 hover:text-[#18181B] dark:hover:text-slate-100 hover:bg-[#F4F4F5] dark:hover:bg-slate-800 transition-colors"
                    title="Copy Blueprint JSON"
                  >
                    {copiedBp ? <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedBp ? 'Copied' : 'Copy JSON'}</span>
                  </button>
                </div>
                <pre className="p-3 bg-[#18181B] dark:bg-slate-950 text-[#A7F3D0] dark:text-emerald-300 border border-transparent dark:border-slate-800 rounded-lg text-[11px] font-mono leading-relaxed overflow-x-auto max-h-56">
                  {bpJson}
                </pre>
              </div>
            ) : (
              <p className="mt-3 text-xs text-[#6B7280] dark:text-slate-400 italic">
                Stage 2 synthesizes abstract logic over the sanitized topology.
              </p>
            )}
          </details>

          {verifyResult && (
            <div
              role="status"
              className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
                verifyResult.valid
                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#15803D] dark:bg-emerald-950/50 dark:border-emerald-800/70 dark:text-emerald-400'
                  : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C] dark:bg-red-950/50 dark:border-red-800/70 dark:text-red-400'
              }`}
            >
              {verifyResult.valid ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{verifyResult.reason}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-6 border-t border-[#F0EFEA] dark:border-slate-800 bg-[#F7F7F5] dark:bg-slate-950/80 flex flex-col gap-2">
          {onOpenLeakageSimulator && (
            <button
              type="button"
              onClick={onOpenLeakageSimulator}
              className="w-full py-2 px-3 bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#15803D] border border-[#A7F3D0] dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 dark:text-emerald-400 dark:border-emerald-800/70 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Run Privacy Leakage Simulator</span>
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadVerification}
              disabled={!proof || isNoRun}
              className="py-2.5 px-3 bg-[#18181B] hover:bg-[#27272A] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-sm cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Proof</span>
            </button>

            <button
              type="button"
              onClick={() => verifyInputRef.current?.click()}
              className="py-2.5 px-3 bg-white hover:bg-[#F4F4F5] dark:bg-slate-900 dark:hover:bg-slate-800 text-[#18181B] dark:text-slate-100 border border-[#E6E5E0] dark:border-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Verify Proof (.json)</span>
            </button>
            <input
              ref={verifyInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleVerifyUploadedFile(e)}
              className="hidden"
            />
          </div>
          <p className="text-center text-[11px] text-[#6B7280] dark:text-slate-500">
            Local SHA-256 integrity &amp; boundary audit (no remote attestation server).
          </p>
        </div>
      </section>
    </div>
  );
};

export default PrivacyReceiptDrawer;
