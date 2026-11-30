import React from 'react';
import type { ReasoningBlueprint } from '../types/prism';
import { ListChecks, Check } from 'lucide-react';
import { cleanMarkdownFences } from '../lib/prism/engine';

export interface PlanItem {
  id: string;
  title: string;
  badge: string;
  badgeColor: 'amber' | 'green' | 'blue' | 'rose';
  timeline: string;
  description: string;
}

interface ActionableFocusPlanProps {
  blueprint: ReasoningBlueprint | null;
  hydratedReport?: string;
  checkedItemIds: Record<string, boolean>;
  onToggleItem: (id: string) => void;
  isRunning?: boolean;
}

function cleanPlanText(text: string): string {
  return text
    .replace(/\[HAS_METRIC\]/gi, 'key metrics')
    .replace(/\[[A-Za-z0-9_, -]+\]/g, '')
    .replace(/\bnode_\d+\b/gi, 'local record')
    .replace(/\b(?:Person|Organization|Company|Entity)_[A-Z0-9]+\b/g, 'local entity')
    .replace(/^(?:Step|Action)\s*\d+[:.\-–—]?\s*/i, '')
    .replace(/across\s*$/i, '')
    .replace(/[:.]+$/, '')
    .replace(/\*\*/g, '')
    .replace(/`+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Parses numbered human-readable action steps from result.hydratedReport
 * or falls back directly to blueprint.steps without hardcoded domain templates.
 */
export function extractPlanItems(
  hydratedReport?: string,
  blueprint?: ReasoningBlueprint | null
): PlanItem[] {
  const items: PlanItem[] = [];
  const badgeColors: PlanItem['badgeColor'][] = ['amber', 'green', 'blue', 'rose'];
  const timelines = ['Immediate', 'Phase 2', 'Strategic', 'Ongoing'];

  const cleanReport = cleanMarkdownFences(hydratedReport || '');

  if (cleanReport.length > 0) {
    // 1. Parse numbered bold directives (supports both "**Title:** Desc" and "**Title**: Desc")
    const directiveRegex = /(?:^|\n)\s*(\d+)\.\s+\*\*([^*]+?)\*\*\s*[:.\-–—]?\s*([^\n]+)/g;
    let directiveMatch: RegExpExecArray | null;
    let dIndex = 0;

    while ((directiveMatch = directiveRegex.exec(cleanReport)) !== null && dIndex < 4) {
      const title = cleanPlanText(directiveMatch[2] || '');
      const desc = (directiveMatch[3] || '').replace(/`+/g, '').trim();

      if (title && desc) {
        items.push({
          id: `plan_directive_${dIndex}`,
          title,
          badge: `Action ${dIndex + 1}`,
          badgeColor: badgeColors[dIndex % badgeColors.length] || 'green',
          timeline: timelines[dIndex % timelines.length] || 'Immediate',
          description: desc,
        });
        dIndex++;
      }
    }

    // 2. If no numbered directives found, parse explicit "### Step X: Title" headings
    if (items.length === 0) {
      const stepHeadingRegex = /(?:###|##)?\s*(?:\*\*|\b)?Step\s*(\d+)[:.\-–—]?\s*(?:\*\*)?\s*([^\n]+)/gi;
      let headingMatch: RegExpExecArray | null;
      let stepIndex = 0;

      while ((headingMatch = stepHeadingRegex.exec(cleanReport)) !== null && stepIndex < 4) {
        const cleanTitle = cleanPlanText(headingMatch[2] || '');
        const snippetStart = headingMatch.index + headingMatch[0].length;
        const nextHeading = cleanReport.indexOf('###', snippetStart);
        const snippet = cleanReport.slice(
          snippetStart,
          nextHeading > snippetStart ? nextHeading : snippetStart + 350
        );

        let description = '';
        const outputMatch = snippet.match(/\*\*Target Output:\*\*\s*([^\n]+)/i);
        if (outputMatch && outputMatch[1]) {
          description = outputMatch[1].trim();
        } else {
          const sentenceMatch = snippet.match(/[-*]?\s*([A-Z][^.\n]+(?:\.|\n))/);
          if (sentenceMatch && sentenceMatch[1]) {
            description = sentenceMatch[1].replace(/[-*]\s*/, '').trim();
          }
        }

        if (cleanTitle.length >= 4) {
          items.push({
            id: `plan_step_${stepIndex}`,
            title: cleanTitle,
            badge: `Step ${stepIndex + 1}`,
            badgeColor: badgeColors[stepIndex % badgeColors.length] || 'blue',
            timeline: timelines[stepIndex % timelines.length] || 'Immediate',
            description: description || 'Grounded locally on-device.',
          });
          stepIndex++;
        }
      }
    }
  }

  // 3. Fallback directly to blueprint.steps if report had no parseable directives/steps
  if (items.length === 0 && blueprint?.steps && blueprint.steps.length > 0) {
    blueprint.steps.slice(0, 4).forEach((step, idx) => {
      const cleanAction = cleanPlanText(step.action);
      if (!cleanAction) return;
      items.push({
        id: step.id || `step_${idx}`,
        title: cleanAction,
        badge: `Step ${idx + 1}`,
        badgeColor: badgeColors[idx % badgeColors.length] || 'blue',
        timeline: timelines[idx % timelines.length] || 'Immediate',
        description: `${step.output}. Grounded locally in device memory with zero data leakage.`,
      });
    });
  }

  return items;
}

export const ActionableFocusPlan: React.FC<ActionableFocusPlanProps> = ({
  blueprint,
  hydratedReport,
  checkedItemIds,
  onToggleItem,
  isRunning = false,
}) => {
  // Derive items dynamically from Stage 3 human-readable report steps
  const items: PlanItem[] = React.useMemo(() => {
    return extractPlanItems(hydratedReport, blueprint);
  }, [hydratedReport, blueprint]);

  const completedCount = items.filter((item) => checkedItemIds[item.id]).length;

  const getBadgeClass = (color: PlanItem['badgeColor']) => {
    switch (color) {
      case 'amber':
        return 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] dark:bg-amber-950/50 dark:border-amber-800/70 dark:text-amber-400';
      case 'green':
        return 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0] dark:bg-emerald-950/50 dark:border-emerald-800/70 dark:text-emerald-400';
      case 'rose':
        return 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3] dark:bg-red-950/50 dark:border-red-800/70 dark:text-red-400';
      case 'blue':
      default:
        return 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] dark:bg-blue-950/50 dark:border-blue-800/70 dark:text-blue-400';
    }
  };

  return (
    <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-[#E6E5E0] dark:border-slate-800 shadow-[0_1px_2px_0_rgba(24,24,27,0.03)] mb-8 transition-all">
      {/* Header */}
      <div className="flex items-start justify-between pb-5 border-b border-[#F0EFEA] dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h3 className="text-lg font-semibold text-[#18181B] dark:text-slate-100 tracking-tight">
              Actionable Focus Plan
            </h3>
            {items.length > 0 && (
              <span className="px-2 py-0.5 rounded text-[11px] font-semibold tracking-wider uppercase bg-[#ECFDF5] text-[#15803D] border border-[#A7F3D0] dark:bg-emerald-950/50 dark:border-emerald-800/70 dark:text-emerald-400">
                {items.length} {items.length === 1 ? 'Intervention' : 'Interventions'}
              </span>
            )}
          </div>
          <p className="text-xs text-[#6B7280] dark:text-slate-400">
            {items.length > 0
              ? 'Synthesized dynamically from on-device reasoning brief. Private to your device.'
              : 'Awaiting pipeline execution to synthesize actionable interventions.'}
          </p>
        </div>

        {items.length > 0 && (
          <div className="hidden sm:flex items-center text-xs text-[#6B7280] dark:text-slate-300 bg-[#F7F7F5] dark:bg-slate-800/70 px-2.5 py-1 rounded-lg border border-[#E6E5E0] dark:border-slate-700">
            <ListChecks className="w-4 h-4 mr-1 text-[#6B7280] dark:text-slate-400" />
            <span>
              {completedCount} of {items.length} completed
            </span>
          </div>
        )}
      </div>

      {/* Body: Empty State when no plan has been formulated yet */}
      {items.length === 0 ? (
        <div className="py-10 flex flex-col items-center justify-center text-center space-y-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#F7F7F5] dark:bg-slate-800/70 border border-[#E6E5E0] dark:border-slate-700 flex items-center justify-center text-[#6B7280] dark:text-slate-400">
            <ListChecks className="w-5 h-5 text-[#6B7280] dark:text-slate-400" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-[#18181B] dark:text-slate-100">
              {isRunning ? 'Synthesizing Focus Plan...' : 'Awaiting Plan Synthesis'}
            </h4>
            <p className="text-xs text-[#6B7280] dark:text-slate-400 max-w-md mt-1 leading-relaxed">
              {isRunning
                ? 'PRISM is formulating structured reasoning directives from your confidential context.'
                : 'Actionable focus items are synthesized on-device from Stage 3 grounded reports. Run the pipeline above to formulate a personalized plan.'}
            </p>
          </div>
        </div>
      ) : (
        /* Dynamic Human-Readable Checklist Items */
        <div className="divide-y divide-[#F0EFEA] dark:divide-slate-800 animate-in fade-in duration-200">
          {items.map((item) => {
            const isChecked = Boolean(checkedItemIds[item.id]);
            return (
              <div
                key={item.id}
                className="py-4.5 group flex items-start gap-3.5 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onToggleItem(item.id)}
                  className={`check-btn mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center transition-all shrink-0 focus:outline-none cursor-pointer ${
                    isChecked
                      ? 'bg-[#15803D] border-[#15803D] dark:bg-emerald-600 dark:border-emerald-600 text-white shadow-sm'
                      : 'border-[#D4D4D8] hover:border-[#15803D] bg-white dark:border-slate-700 dark:hover:border-emerald-500 dark:bg-slate-950'
                  }`}
                  aria-checked={isChecked}
                  role="checkbox"
                  title={isChecked ? 'Mark as incomplete' : 'Mark as complete'}
                >
                  <Check
                    className={`w-3 h-3 transition-opacity ${
                      isChecked ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                </button>

                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span
                      onClick={() => onToggleItem(item.id)}
                      className={`text-sm font-semibold tracking-tight transition-all cursor-pointer ${
                        isChecked
                          ? 'line-strike text-[#9CA3AF] dark:text-slate-500'
                          : 'text-[#18181B] group-hover:text-black dark:text-slate-100 dark:group-hover:text-white'
                      }`}
                    >
                      {item.title}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${getBadgeClass(
                        item.badgeColor
                      )}`}
                    >
                      {item.badge}
                    </span>
                    <span className="text-[11px] text-[#71717A] dark:text-slate-400">• {item.timeline}</span>
                  </div>

                  <p
                    className={`text-xs leading-relaxed transition-colors ${
                      isChecked ? 'text-[#9CA3AF] dark:text-slate-500' : 'text-[#4B5563] dark:text-slate-300'
                    }`}
                  >
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default ActionableFocusPlan;
