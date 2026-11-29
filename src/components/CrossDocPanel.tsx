import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Files,
  Link2,
} from 'lucide-react';
import type { CrossDocAnalysis, CrossDocInsight } from '../types/crossDoc';

export interface CrossDocPanelProps {
  analysis: CrossDocAnalysis | null | undefined;
}

function getInsightContainerStyle(insight: CrossDocInsight): string {
  if (insight.kind === 'CONFLICT') {
    return insight.severity === 'HIGH'
      ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#18181B]'
      : 'bg-[#FFFBEB] border-[#FDE68A] text-[#18181B]';
  }
  if (insight.kind === 'LINKED_ENTITY') {
    return 'bg-[#EFF6FF]/60 border-[#BFDBFE] text-[#18181B]';
  }
  return 'bg-[#ECFDF5]/60 border-[#A7F3D0] text-[#18181B]';
}

function getInsightBadge(insight: CrossDocInsight): { label: string; className: string } {
  if (insight.kind === 'CONFLICT') {
    return insight.severity === 'HIGH'
      ? {
          label: 'High Conflict',
          className: 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]',
        }
      : {
          label: 'Conflict',
          className: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
        };
  }
  if (insight.kind === 'LINKED_ENTITY') {
    return {
      label: 'Linked Entity',
      className: 'bg-[#DBEAFE] text-[#1D4ED8] border-[#BFDBFE]',
    };
  }
  return {
    label: 'Corroborated',
    className: 'bg-[#D1FAE5] text-[#15803D] border-[#A7F3D0]',
  };
}

function renderInsightIcon(insight: CrossDocInsight) {
  if (insight.kind === 'CONFLICT') {
    return (
      <AlertTriangle
        className={`w-4 h-4 shrink-0 mt-0.5 ${
          insight.severity === 'HIGH' ? 'text-[#BE123C]' : 'text-[#B45309]'
        }`}
      />
    );
  }
  if (insight.kind === 'LINKED_ENTITY') {
    return <Link2 className="w-4 h-4 shrink-0 mt-0.5 text-[#1D4ED8]" />;
  }
  return <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#15803D]" />;
}

export const CrossDocPanel: React.FC<CrossDocPanelProps> = ({ analysis }) => {
  if (!analysis || analysis.fileCount < 2) {
    return null;
  }

  const orderedInsights = [
    ...analysis.insights.filter((i) => i.kind === 'CONFLICT'),
    ...analysis.insights.filter((i) => i.kind !== 'CONFLICT'),
  ];

  return (
    <section
      aria-label="Cross-Document Intelligence"
      className="bg-white rounded-2xl p-6 border border-[#E6E5E0] shadow-[0_1px_2px_0_rgba(24,24,27,0.03)] mb-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#E6E5E0]">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#F7F7F5] border border-[#E6E5E0] flex items-center justify-center shrink-0">
            <Files className="w-4 h-4 text-[#18181B]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-semibold text-[#18181B] tracking-tight">
                Cross-Document Intelligence
              </h3>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F7F7F5] text-[#18181B] border border-[#E6E5E0]">
                {analysis.fileCount} files
              </span>
            </div>
            <p className="text-xs text-[#6B7280] mt-0.5">{analysis.summary}</p>
          </div>
        </div>
      </div>

      {/* Shared Keys */}
      {analysis.sharedKeys.length > 0 && (
        <div className="mt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] mb-2">
            Shared Keys
          </p>
          <div className="flex flex-wrap gap-1.5">
            {analysis.sharedKeys.map((key) => (
              <span
                key={key}
                className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#F7F7F5] text-[#18181B] border border-[#E6E5E0]"
              >
                {key}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Insights */}
      {orderedInsights.length === 0 ? (
        <div className="mt-4 rounded-xl bg-[#F7F7F5] border border-[#E6E5E0] p-4 text-xs text-[#6B7280]">
          No shared keys or entity correlations detected across{' '}
          {analysis.fileNames.join(', ')}.
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          {orderedInsights.map((insight) => {
            const badge = getInsightBadge(insight);
            return (
              <div
                key={insight.id}
                className={`rounded-xl border p-3.5 ${getInsightContainerStyle(insight)}`}
              >
                <div className="flex items-start gap-2.5">
                  {renderInsightIcon(insight)}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-[#18181B]">
                        {insight.title}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider border ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-xs text-[#3F3F46] mt-1 break-words">
                      {insight.detail}
                    </p>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {insight.sourceFiles.map((fileName) => (
                        <span
                          key={fileName}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-white text-[#18181B] border border-[#E6E5E0]"
                        >
                          <FileText className="w-2.5 h-2.5 text-[#6B7280]" />
                          {fileName}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default CrossDocPanel;
