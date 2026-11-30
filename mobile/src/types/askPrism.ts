import type { InferenceSource } from './prism';

export type AskPrismRole = 'user' | 'assistant';

export interface AskPrismMessage {
  id: string;
  role: AskPrismRole;
  content: string;
  timestamp: string;
  inferenceSource: InferenceSource;
  bytesSentToCloud: number;
  groundedCitations: string[];
}
