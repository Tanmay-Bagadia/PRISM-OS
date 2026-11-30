import React, { useState } from 'react';
import {
  MessageSquare,
  Send,
  ShieldCheck,
  Cloud,
  Sparkles,
  Loader2,
  FileText,
} from 'lucide-react';
import type { AskPrismMessage } from '../types/askPrism';

export interface AskPrismPanelProps {
  messages: AskPrismMessage[];
  onAsk: (question: string) => void | Promise<void>;
  isAsking?: boolean;
  disabled?: boolean;
}

const QUICK_ASK_CHIPS = [
  'What are the top risks or anomalies in this record?',
  'Which metrics need immediate follow-up?',
  'Summarize the recommended action steps',
] as const;

function cleanLatexArtifacts(text: string): string {
  return text
    .replace(/\\\[|\\\]|\\\(|\\\)/g, '')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\approx/g, '≈')
    .replace(/\\leq?/g, '≤')
    .replace(/\\geq?/g, '≥')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '$1 / $2')
    .replace(/\$([^$\n]{1,60})\$/g, (full, inner: string) =>
      /[\\^_{}=+\-*/<>]/.test(inner) ? inner : full
    );
}

function renderInlineFormatting(line: string, keyPrefix: string): React.ReactNode[] {
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={`${keyPrefix}_${idx}`} className="font-semibold text-[#18181B] dark:text-slate-100">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={`${keyPrefix}_${idx}`}
          className="px-1.5 py-0.5 rounded bg-[#F7F7F5] dark:bg-slate-800/70 border border-[#E6E5E0] dark:border-slate-700 font-mono text-[11px] text-[#18181B] dark:text-slate-100"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${keyPrefix}_${idx}`}>{token}</React.Fragment>;
  });
}

function renderFormattedMessage(content: string, isUser: boolean): React.ReactNode {
  if (isUser) {
    return <p className="whitespace-pre-wrap break-words">{content}</p>;
  }

  const cleaned = cleanLatexArtifacts(content);
  const lines = cleaned.split(/\r?\n/);
  const nodes: React.ReactNode[] = [];
  let listItems: { ordered: boolean; text: string }[] = [];

  const flushList = (keySeed: number) => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0]!.ordered;
    const ListTag = isOrdered ? 'ol' : 'ul';
    nodes.push(
      <ListTag
        key={`list_${keySeed}`}
        className={`${isOrdered ? 'list-decimal' : 'list-disc'} pl-5 space-y-1 my-1.5`}
      >
        {listItems.map((item, idx) => (
          <li key={`li_${keySeed}_${idx}`} className="break-words">
            {renderInlineFormatting(item.text, `li_${keySeed}_${idx}`)}
          </li>
        ))}
      </ListTag>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList(idx);
      return;
    }

    const bulletMatch = trimmed.match(/^(?:•|-|\*)\s+(.+)$/);
    if (bulletMatch && bulletMatch[1]) {
      if (listItems.length > 0 && listItems[0]!.ordered) flushList(idx);
      listItems.push({ ordered: false, text: bulletMatch[1] });
      return;
    }

    const orderedMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (orderedMatch && orderedMatch[1]) {
      if (listItems.length > 0 && !listItems[0]!.ordered) flushList(idx);
      listItems.push({ ordered: true, text: orderedMatch[1] });
      return;
    }

    flushList(idx);

    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch && headingMatch[1]) {
      nodes.push(
        <p key={`h_${idx}`} className="font-semibold text-[#18181B] dark:text-slate-100 mt-2 first:mt-0">
          {renderInlineFormatting(headingMatch[1], `h_${idx}`)}
        </p>
      );
      return;
    }

    nodes.push(
      <p key={`p_${idx}`} className="break-words">
        {renderInlineFormatting(trimmed, `p_${idx}`)}
      </p>
    );
  });

  flushList(lines.length);
  return <div className="space-y-1.5">{nodes}</div>;
}

export const AskPrismPanel: React.FC<AskPrismPanelProps> = ({
  messages,
  onAsk,
  isAsking = false,
  disabled = false,
}) => {
  const [question, setQuestion] = useState('');
  const isBlocked = disabled || isAsking;

  const submitQuestion = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || isBlocked) return;
    setQuestion('');
    await onAsk(trimmed);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitQuestion(question);
  };

  return (
    <section
      aria-label="Ask PRISM Conversational Workspace"
      className="bg-[#FFFFFF] dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-[#E6E5E0] dark:border-slate-800 shadow-[0_1px_2px_0_rgba(24,24,27,0.03)] mb-8"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#E6E5E0] dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <MessageSquare className="w-4 h-4 text-[#15803D] dark:text-emerald-400" />
            <h3 className="text-base sm:text-lg font-semibold text-[#18181B] dark:text-slate-100 tracking-tight">
              Ask PRISM
            </h3>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#ECFDF5] dark:bg-emerald-950/50 text-[#15803D] dark:text-emerald-400 border border-[#A7F3D0] dark:border-emerald-800/70">
              <ShieldCheck className="w-3 h-3" />
              Grounded Follow-Up
            </span>
          </div>
          <p className="text-xs text-[#6B7280] dark:text-slate-400">
            Ask follow-up questions grounded in your local record, blueprint, and report.
          </p>
        </div>
      </div>

      {/* Quick-Ask Chips */}
      <div className="flex flex-wrap gap-2 py-3.5 border-b border-[#F0EFEA] dark:border-slate-800">
        {QUICK_ASK_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={isBlocked}
            onClick={() => void submitQuestion(chip)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[#F7F7F5] dark:bg-slate-800/70 text-[#18181B] dark:text-slate-200 border border-[#E6E5E0] dark:border-slate-700 hover:border-[#15803D] dark:hover:border-emerald-700 hover:bg-[#ECFDF5] dark:hover:bg-emerald-950/50 hover:text-[#15803D] dark:hover:text-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer text-left"
          >
            <Sparkles className="w-3 h-3 text-[#15803D] dark:text-emerald-400 shrink-0" />
            <span>{chip}</span>
          </button>
        ))}
      </div>

      {/* Message Thread */}
      <div className="py-4 space-y-3 max-h-96 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="py-8 text-center space-y-1.5">
            <p className="text-sm font-medium text-[#18181B] dark:text-slate-100">
              {disabled
                ? 'Run an analysis to unlock grounded follow-up Q&A'
                : 'No follow-up questions yet'}
            </p>
            <p className="text-xs text-[#6B7280] dark:text-slate-400 max-w-md mx-auto">
              Select a quick-ask chip above or ask your own question. Vault and offline modes stay strictly on-device (0 B egress).
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            const isCloud = msg.inferenceSource === 'IN_CLOUD';

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[92%] sm:max-w-[85%] rounded-xl px-4 py-3 text-xs sm:text-sm leading-relaxed border ${
                    isUser
                      ? 'bg-[#18181B] dark:bg-emerald-600 text-white border-[#18181B] dark:border-emerald-500'
                      : 'bg-[#FFFFFF] dark:bg-slate-950/80 text-[#18181B] dark:text-slate-100 border-[#E6E5E0] dark:border-slate-800'
                  }`}
                >
                  {!isUser && (
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      {isCloud ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#EFF6FF] dark:bg-blue-950/50 text-[#1D4ED8] dark:text-blue-400 border border-[#BFDBFE] dark:border-blue-800/70">
                          <Cloud className="w-3 h-3" />
                          IN_CLOUD ({msg.bytesSentToCloud} B)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#ECFDF5] dark:bg-emerald-950/50 text-[#15803D] dark:text-emerald-400 border border-[#A7F3D0] dark:border-emerald-800/70">
                          <ShieldCheck className="w-3 h-3" />
                          ON_DEVICE (0 B)
                        </span>
                      )}
                    </div>
                  )}

                  {renderFormattedMessage(msg.content, isUser)}

                  {!isUser && msg.groundedCitations.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-[#F0EFEA] dark:border-slate-800 flex flex-wrap gap-1.5">
                      {msg.groundedCitations.map((citation, idx) => (
                        <span
                          key={`${msg.id}_cit_${idx}`}
                          title={citation}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F7F7F5] dark:bg-slate-800/70 border border-[#E6E5E0] dark:border-slate-700 text-[#4B5563] dark:text-slate-300 text-[11px] max-w-full"
                        >
                          <FileText className="w-3 h-3 text-[#15803D] dark:text-emerald-400 shrink-0" />
                          <span className="truncate max-w-[260px] sm:max-w-[360px]">
                            {citation}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {isAsking && (
          <div className="flex items-center gap-2 text-xs text-[#6B7280] dark:text-slate-400 px-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#15803D] dark:text-emerald-400" />
            <span>Synthesizing grounded response...</span>
          </div>
        )}
      </div>

      {/* Form Submit */}
      <form
        onSubmit={handleSubmit}
        className="pt-3 border-t border-[#E6E5E0] dark:border-slate-800 flex flex-col sm:flex-row gap-2"
      >
        <input
          id="prism-ask-followup-input"
          name="askQuestion"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={isBlocked}
          aria-label="Ask a follow-up question"
          placeholder={
            disabled
              ? 'Run an analysis first to ask follow-up questions...'
              : 'Ask a grounded follow-up question...'
          }
          className="flex-1 px-3.5 py-2 rounded-xl border border-[#E6E5E0] dark:border-slate-700 bg-[#FFFFFF] dark:bg-slate-950 text-sm text-[#18181B] dark:text-slate-100 placeholder:text-[#9CA3AF] dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#15803D] dark:focus:ring-emerald-500 focus:border-transparent disabled:bg-[#F7F7F5] dark:disabled:bg-slate-900 disabled:cursor-not-allowed"
        />
        <button
          type="submit"
          disabled={isBlocked || !question.trim()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#18181B] dark:bg-emerald-600 hover:bg-[#15803D] dark:hover:bg-emerald-500 text-white text-xs sm:text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
        >
          {isAsking ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          <span>Ask</span>
        </button>
      </form>
    </section>
  );
};

export default AskPrismPanel;
