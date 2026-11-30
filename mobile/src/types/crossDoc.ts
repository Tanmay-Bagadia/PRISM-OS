export type CrossDocConflictSeverity = 'HIGH' | 'MEDIUM' | 'INFO';

export interface CrossDocInsight {
  id: string;
  title: string;
  kind: 'CONFLICT' | 'LINKED_ENTITY' | 'CORROBORATION';
  severity: CrossDocConflictSeverity;
  sourceFiles: string[];
  detail: string;
}

export interface CrossDocAnalysis {
  fileCount: number;
  fileNames: string[];
  sharedKeys: string[];
  insights: CrossDocInsight[];
  summary: string;
}
