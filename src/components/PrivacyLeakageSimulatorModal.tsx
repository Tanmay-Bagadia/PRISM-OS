import React from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  X,
  FlaskConical,
  CheckCircle2,
} from 'lucide-react';
import type { AbstractTopology } from '../types/prism';
import type { BenchmarkTopology } from '../types/benchmark';
import type { DiffTopology } from '../types/longitudinal';
import type { LeakageRiskLevel } from '../types/leakageSim';
import {
  runSyntheticCanaryProbe,
  simulatePrivacyLeakage,
  type SyntheticCanaryProbeResult,
} from '../lib/prism/leakageSimulator';

export interface PrivacyLeakageSimulatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  topology: AbstractTopology | null;
  benchmarkTopology?: BenchmarkTopology | null;
  diffTopology?: DiffTopology | null;
  rawContent?: string;
  redactionMap?: Record<string, string>;
}

const RISK_STYLE: Record<
  LeakageRiskLevel,
  { badge: string; bar: string; border: string; label: string }
> = {
  LOW: {
    badge: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
    bar: 'bg-[#15803D]',
    border: 'border-[#A7F3D0]',
    label: 'Low Risk',
  },
  MODERATE: {
    badge: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    bar: 'bg-[#D97706]',
    border: 'border-[#FDE68A]',
    label: 'Moderate Risk',
  },
  HIGH: {
    badge: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    bar: 'bg-[#DC2626]',
    border: 'border-[#FECACA]',
    label: 'High Risk',
  },
};

export const PrivacyLeakageSimulatorModal: React.FC<PrivacyLeakageSimulatorModalProps> = ({
  isOpen,
  onClose,
  topology,
  benchmarkTopology = null,
  diffTopology = null,
  rawContent,
  redactionMap,
}) => {
  const [canaryResult, setCanaryResult] = React.useState<SyntheticCanaryProbeResult | null>(null);
  const closeBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      previousFocusRef.current =
        typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
      const timer = setTimeout(() => closeBtnRef.current?.focus(), 0);
      return () => clearTimeout(timer);
    }
    setCanaryResult(null);
    if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [isOpen]);

  React.useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const report = React.useMemo(
    () =>
      simulatePrivacyLeakage({
        topology,
        benchmarkTopology,
        diffTopology,
        rawContent,
        redactionMap,
      }),
    [topology, benchmarkTopology, diffTopology, rawContent, redactionMap]
  );

  if (!isOpen) return null;

  const overallStyle = RISK_STYLE[report.overallRisk];

  const handleRunCanary = () => {
    setCanaryResult(runSyntheticCanaryProbe());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#18181B]/30 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="leakage-simulator-title"
        className="relative z-10 w-full max-w-2xl max-h-[88vh] bg-white rounded-2xl border border-[#E6E5E0] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="p-5 border-b border-[#F0EFEA] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F7F7F5] border border-[#E6E5E0] flex items-center justify-center">
              {report.overallRisk === 'LOW' ? (
                <ShieldCheck className="w-5 h-5 text-[#15803D]" />
              ) : (
                <ShieldAlert
                  className={`w-5 h-5 ${
                    report.overallRisk === 'HIGH' ? 'text-[#B91C1C]' : 'text-[#B45309]'
                  }`}
                />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 id="leakage-simulator-title" className="text-sm font-semibold text-[#18181B]">
                  Adversarial Privacy Leakage Simulator
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${overallStyle.badge}`}
                >
                  {report.overallRisk}
                </span>
              </div>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Offline red-team audit across quasi-identifiers, semantic labels, graph density &amp; boundary leaks
              </p>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close privacy leakage simulator"
            className="w-8 h-8 rounded-lg hover:bg-[#F4F4F5] text-[#6B7280] hover:text-[#18181B] flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-5 bg-[#FAFAF9]">
          {/* Risk Score Meter */}
          <section className="p-4 rounded-xl bg-white border border-[#E6E5E0] space-y-3">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#6B7280]">
                  Re-Identification Risk Score
                </div>
                <div className="text-2xl font-semibold text-[#18181B] tabular-nums mt-0.5">
                  {report.score}
                  <span className="text-xs font-normal text-[#6B7280]"> / 100</span>
                </div>
              </div>
              <div className="text-right text-xs font-mono text-[#6B7280] tabular-nums space-y-0.5">
                <div>{report.topologyBytes} / 2048 B</div>
                <div>{report.entityCount} entities</div>
              </div>
            </div>

            <div
              role="progressbar"
              aria-label="Leakage risk score"
              aria-valuenow={report.score}
              aria-valuemin={0}
              aria-valuemax={100}
              className="w-full h-2.5 rounded-full bg-[#F4F4F5] overflow-hidden"
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${overallStyle.bar}`}
                style={{ width: `${Math.max(4, report.score)}%` }}
              />
            </div>

            <p className="text-xs text-[#374151] leading-relaxed">
              {report.reidentificationRiskNote}
            </p>
          </section>

          {/* Per-Probe Findings + Mitigations */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-mono uppercase tracking-wider text-[#6B7280]">
              Adversarial Vector Probes ({report.probes.length})
            </h3>
            <div className="space-y-2.5">
              {report.probes.map((probe) => {
                const style = RISK_STYLE[probe.risk];
                return (
                  <div
                    key={probe.id}
                    className={`p-3.5 rounded-xl bg-white border ${
                      probe.risk === 'LOW' ? 'border-[#E6E5E0]' : style.border
                    } space-y-2`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 min-w-0">
                        {probe.risk === 'LOW' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                        ) : (
                          <AlertTriangle
                            className={`w-3.5 h-3.5 shrink-0 ${
                              probe.risk === 'HIGH' ? 'text-[#B91C1C]' : 'text-[#B45309]'
                            }`}
                          />
                        )}
                        <span className="text-xs font-mono font-semibold text-[#18181B] truncate">
                          {probe.attackVector}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${style.badge}`}
                      >
                        {probe.risk}
                      </span>
                    </div>

                    <div className="text-[11px] font-mono text-[#6B7280]">
                      Target: {probe.targetField}
                    </div>
                    <p className="text-xs text-[#18181B] leading-relaxed">{probe.finding}</p>
                    <div className="text-[11px] text-[#4B5563] bg-[#F7F7F5] rounded-lg px-2.5 py-1.5 border border-[#EFECE6]">
                      <span className="font-semibold text-[#18181B]">Mitigation:</span>{' '}
                      {probe.mitigation}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Interactive Synthetic Canary Probe */}
          <section className="p-4 rounded-xl bg-white border border-[#E6E5E0] space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h3 className="text-xs font-semibold text-[#18181B] flex items-center gap-1.5">
                  <FlaskConical className="w-3.5 h-3.5 text-[#15803D]" />
                  <span>Synthetic Canary Boundary Probe</span>
                </h3>
                <p className="text-[11px] text-[#6B7280] mt-0.5">
                  Injects an in-memory PII canary through scrubPII + sanitizeTopology to verify 0 leaked tokens.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunCanary}
                className="px-3 py-1.5 rounded-lg bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium transition-colors shrink-0"
              >
                Run Synthetic Canary Probe
              </button>
            </div>

            {canaryResult && (
              <div
                className={`p-3 rounded-lg border text-xs space-y-2 ${
                  canaryResult.passed
                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#14532D]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#7F1D1D]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-mono font-semibold">
                  <span>
                    {canaryResult.passed
                      ? 'CANARY PASSED — 0 Leaked Tokens'
                      : `CANARY FAILED — ${canaryResult.leakedTokens.length} Leaked Token(s)`}
                  </span>
                </div>
                {canaryResult.leakedTokens.length > 0 && (
                  <div className="text-[11px] font-mono">
                    Leaked: {canaryResult.leakedTokens.join(', ')}
                  </div>
                )}
                <pre className="p-2.5 rounded bg-white/80 border border-black/10 text-[11px] font-mono text-[#18181B] overflow-x-auto whitespace-pre-wrap break-all">
                  {canaryResult.sanitizedPreview}
                </pre>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
