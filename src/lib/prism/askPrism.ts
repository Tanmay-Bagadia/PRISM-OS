import {
  getGenerativeModel,
  InferenceMode,
  ThinkingLevel,
  type GenerativeModel,
} from 'firebase/ai';
import type {
  AbstractTopology,
  CognitivePosture,
  DeviceContext,
  InferenceSource,
  ReasoningBlueprint,
  RemoteThresholds,
} from '../../types/prism';
import type { AskPrismMessage } from '../../types/askPrism';
import { getFirebaseAI } from '../firebase/client';
import { computeRoute } from './router';
import { scrubPII } from './scrubber';
import { escapeRegExp } from './parsingUtils';

export interface AskPrismOptions {
  question: string;
  rawContent: string;
  hydratedReport: string;
  topology: AbstractTopology | null;
  blueprint: ReasoningBlueprint | null;
  posture: CognitivePosture;
  device: DeviceContext;
  thresholds: RemoteThresholds;
  history?: AskPrismMessage[];
  redactionMap?: Record<string, string>;
}

function hydrateAskResponse(text: string, redactionMap?: Record<string, string>): string {
  if (!text || !redactionMap) return text;
  const entries = Object.entries(redactionMap)
    .filter(([raw, token]) => raw.trim().length > 0 && token.trim().length > 0)
    .sort(([, a], [, b]) => b.length - a.length);

  let hydrated = text;
  for (const [rawValue, abstractToken] of entries) {
    const escaped = escapeRegExp(abstractToken);
    const re = new RegExp(`\\b${escaped}\\b`, 'g');
    hydrated = hydrated.replace(re, rawValue);
  }
  return hydrated;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'was', 'were', 'what', 'how', 'why', 'when',
  'where', 'who', 'which', 'with', 'from', 'that', 'this', 'about', 'into',
  'have', 'has', 'had', 'can', 'does', 'did', 'will', 'would', 'should',
  'could', 'there', 'their', 'they', 'them', 'then', 'than', 'also', 'been',
  'being', 'more', 'most', 'some', 'such', 'only', 'very', 'much', 'many',
]);

function isVitestOrNode(): boolean {
  return (
    typeof window === 'undefined' ||
    import.meta.env.MODE === 'test' ||
    Boolean(import.meta.env.VITEST)
  );
}

function createMessage(
  content: string,
  inferenceSource: InferenceSource,
  bytesSentToCloud: number,
  groundedCitations: string[]
): AskPrismMessage {
  return {
    id: `ask_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    role: 'assistant',
    content,
    timestamp: new Date().toISOString(),
    inferenceSource,
    bytesSentToCloud,
    groundedCitations,
  };
}

function extractKeywords(question: string): string[] {
  const tokens = question
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));

  if (tokens.length > 0) {
    return Array.from(new Set(tokens));
  }

  return Array.from(
    new Set(
      question
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 2)
    )
  );
}

function cleanLine(line: string): string {
  return line
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[-*•]\s+/, '')
    .replace(/\*\*/g, '')
    .replace(/`+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function scoreLines(
  text: string,
  keywords: string[],
  sourceBonus: number
): Array<{ line: string; score: number; index: number }> {
  if (!text) return [];
  const lines = text.split(/\r?\n/);
  const scored: Array<{ line: string; score: number; index: number }> = [];

  for (let i = 0; i < lines.length; i++) {
    const cleaned = cleanLine(lines[i] ?? '');
    if (cleaned.length < 4 || /^[-=_*]{3,}$/.test(cleaned)) continue;

    const lower = cleaned.toLowerCase();
    let hits = 0;
    for (const kw of keywords) {
      if (lower.includes(kw)) hits++;
    }

    if (hits > 0) {
      scored.push({ line: cleaned, score: hits + sourceBonus, index: i });
    }
  }

  return scored;
}

/**
 * Extracts relevant local lines matching keywords in `question` from
 * `rawContent` and `hydratedReport`, prioritizing raw local facts.
 */
export function extractGroundedCitations(
  question: string,
  rawContent: string,
  hydratedReport: string,
  maxCitations = 5
): string[] {
  const keywords = extractKeywords(question);
  const rawMatches = scoreLines(rawContent, keywords, 0.5);
  const reportMatches = scoreLines(hydratedReport, keywords, 0);
  const combined = [...rawMatches, ...reportMatches].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.index - b.index;
  });

  const seen = new Set<string>();
  const citations: string[] = [];

  for (const item of combined) {
    const key = item.line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    citations.push(
      item.line.length > 180 ? `${item.line.slice(0, 177)}...` : item.line
    );
    if (citations.length >= maxCitations) break;
  }

  // Fallback to top substantive raw/report lines if no keywords matched directly
  if (citations.length === 0) {
    const fallbackLines = `${rawContent}\n${hydratedReport}`
      .split(/\r?\n/)
      .map(cleanLine)
      .filter((l) => l.length >= 6 && !/^[-=_*]{3,}$/.test(l));

    for (const line of fallbackLines) {
      const key = line.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      citations.push(line.length > 180 ? `${line.slice(0, 177)}...` : line);
      if (citations.length >= Math.min(3, maxCitations)) break;
    }
  }

  return citations;
}

function extractMatchingReportSections(
  question: string,
  hydratedReport: string
): string[] {
  if (!hydratedReport.trim()) return [];
  const keywords = extractKeywords(question);
  const matches = scoreLines(hydratedReport, keywords, 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((m) => m.line);

  if (matches.length > 0) return matches;

  return hydratedReport
    .split(/\r?\n/)
    .map(cleanLine)
    .filter((l) => l.length >= 8 && !/^[-=_*]{3,}$/.test(l))
    .slice(0, 2);
}

function synthesizeLocalGroundedAnswer(
  question: string,
  rawContent: string,
  hydratedReport: string,
  blueprint: ReasoningBlueprint | null,
  groundedCitations: string[]
): string {
  const keywords = extractKeywords(question);
  const rawCitations = scoreLines(rawContent, keywords, 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((m) => m.line);

  const evidenceLines = rawCitations.length > 0 ? rawCitations : groundedCitations.slice(0, 3);
  const reportSections = extractMatchingReportSections(question, hydratedReport);

  const rankedSteps = (blueprint?.steps ?? [])
    .map((step) => {
      const text = `${step.action} ${step.output}`.toLowerCase();
      const hits = keywords.reduce((acc, kw) => acc + (text.includes(kw) ? 1 : 0), 0);
      return { step, hits };
    })
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 2)
    .map((item) => item.step);

  const parts: string[] = [];

  if (evidenceLines.length > 0) {
    parts.push(
      `Based on your local record, the most relevant findings are:\n${evidenceLines.map((line) => `• ${line}`).join('\n')}`
    );
  } else {
    parts.push('No direct matching lines were found in the local record for this specific query.');
  }

  if (reportSections.length > 0) {
    parts.push(
      `From the synthesized analysis:\n${reportSections.map((sec) => `• ${sec}`).join('\n')}`
    );
  }

  if (rankedSteps.length > 0) {
    parts.push(
      `Recommended actions from the plan:\n${rankedSteps
        .map((s) => `• ${s.action} — ${s.output}`)
        .join('\n')}`
    );
  }

  return parts.join('\n\n');
}

function buildCloudPrompt(
  scrubbedQuestion: string,
  topology: AbstractTopology | null,
  blueprint: ReasoningBlueprint | null,
  scrubbedReportExcerpt?: string
): string {
  // Zero-trust boundary: ONLY scrubbedQuestion, abstract topology, blueprint, and scrubbed excerpt leave the device.
  const payload = {
    question: scrubbedQuestion,
    topology,
    blueprint,
    scrubbedReportExcerpt: scrubbedReportExcerpt || undefined,
  };
  return [
    'You are the PRISM-OS conversational analyst.',
    'Answer the anonymized follow-up question clearly and concisely using ONLY the abstract topology, reasoning blueprint, and scrubbed report excerpt below.',
    'Formatting rules: Use clean plain Markdown (short paragraphs, **bold** key labels, and bulleted lists). Never use LaTeX math syntax (no \\(...\\), \\[...\\], \\times, or $...$ math delimiters); write plain numbers, percentages, and operators.',
    'Strictly reuse only the entity/metric tokens present in the payload; never invent new placeholder names or fabricate raw values.',
    JSON.stringify(payload),
  ].join('\n');
}

function buildNanoPrompt(
  question: string,
  groundedCitations: string[],
  blueprint: ReasoningBlueprint | null,
  hydratedReport: string,
  history?: AskPrismMessage[]
): string {
  const recentHistory = (history ?? [])
    .slice(-4)
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join('\n');

  return [
    'Answer the user question concisely using ONLY the grounded local context below.',
    `Question: ${question}`,
    groundedCitations.length > 0
      ? `Matched Local Lines:\n${groundedCitations.map((c) => `- ${c}`).join('\n')}`
      : '',
    blueprint?.steps?.length
      ? `Blueprint Steps:\n${blueprint.steps.map((s) => `- ${s.action}: ${s.output}`).join('\n')}`
      : '',
    hydratedReport ? `Report Excerpt:\n${hydratedReport.slice(0, 1200)}` : '',
    recentHistory ? `Recent Conversation:\n${recentHistory}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Answers a conversational follow-up question under PRISM-OS zero-trust routing.
 * Vault and offline routes stay strictly ON_DEVICE with 0 cloud bytes.
 */
export async function askPrismFollowUp(
  options: AskPrismOptions
): Promise<AskPrismMessage> {
  const question = (options.question || '').trim();
  const rawContent = options.rawContent || '';
  const hydratedReport = options.hydratedReport || '';

  if (!question) {
    return createMessage(
      'Please enter a follow-up question about your local document or analysis.',
      'ON_DEVICE',
      0,
      []
    );
  }

  const groundedCitations = extractGroundedCitations(
    question,
    rawContent,
    hydratedReport
  );
  const decision = computeRoute(
    options.posture,
    options.device,
    options.thresholds
  );

  // Stage 2 Cloud Follow-Up (strictly scrubbed question + abstract topology + blueprint + scrubbed excerpt)
  if (decision.useCloud) {
    const scrubbedQuestion = scrubPII(question);
    const scrubbedExcerpt = hydratedReport.trim()
      ? scrubPII(hydratedReport.slice(0, 1800))
      : '';
    const cloudPrompt = buildCloudPrompt(
      scrubbedQuestion,
      options.topology,
      options.blueprint,
      scrubbedExcerpt
    );

    if (!isVitestOrNode()) {
      const ai = getFirebaseAI();
      const envModel = import.meta.env.VITE_GEMINI_CLOUD_MODEL?.trim();
      const candidateModels = Array.from(
        new Set([...(envModel ? [envModel] : []), 'gemini-3.5-flash', 'gemini-3.5-flash-lite'])
      );

      for (const modelName of candidateModels) {
        try {
          const cloudModel: GenerativeModel = getGenerativeModel(ai, {
            mode: InferenceMode.ONLY_IN_CLOUD,
            inCloudParams: {
              model: modelName,
              generationConfig: {
                thinkingConfig: {
                  thinkingLevel:
                    decision.effectivePosture === 'frontier'
                      ? ThinkingLevel.HIGH
                      : ThinkingLevel.LOW,
                },
              },
            },
          });

          const result = await cloudModel.generateContent(cloudPrompt);
          const text = result.response.text().trim();
          if (text) {
            const rawSource = String(
              result.response.inferenceSource || 'IN_CLOUD'
            ).toUpperCase();
            const inferenceSource: InferenceSource =
              rawSource === 'ON_DEVICE' ? 'ON_DEVICE' : 'IN_CLOUD';
            const bytesSentToCloud =
              inferenceSource === 'IN_CLOUD'
                ? new TextEncoder().encode(cloudPrompt).length
                : 0;
            return createMessage(
              hydrateAskResponse(text, options.redactionMap),
              inferenceSource,
              bytesSentToCloud,
              groundedCitations
            );
          }
        } catch {
          // Try next model in fallback chain
        }
      }
    }
  }

  // On-Device Nano Follow-Up (when available and not in Vitest/Node)
  if (decision.useNano && !isVitestOrNode()) {
    try {
      const ai = getFirebaseAI();
      const nanoModel: GenerativeModel = getGenerativeModel(ai, {
        mode: InferenceMode.ONLY_ON_DEVICE,
      });
      const nanoPrompt = buildNanoPrompt(
        question,
        groundedCitations,
        options.blueprint,
        hydratedReport,
        options.history
      );
      const result = await nanoModel.generateContent(nanoPrompt);
      const text = result.response.text().trim();
      if (text) {
        return createMessage(text, 'ON_DEVICE', 0, groundedCitations);
      }
    } catch {
      // Fall through to deterministic local grounded synthesis
    }
  }

  // Deterministic Local Grounded Synthesis (0 bytes sent to cloud)
  const localAnswer = synthesizeLocalGroundedAnswer(
    question,
    rawContent,
    hydratedReport,
    options.blueprint,
    groundedCitations
  );
  return createMessage(localAnswer, 'ON_DEVICE', 0, groundedCitations);
}
