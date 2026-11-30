import type { AbstractTopology, ReasoningBlueprint, StageTelemetry } from './prism';

export type PrivacyProofVerdict =
  | 'VERIFIED_ZERO_PII'
  | 'VERIFIED_LOCAL_ONLY'
  | 'WARNING_RESIDUAL_PII'
  | 'NO_RUN';

export interface PrivacyBoundaryCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface PrivacyProofBundle {
  schema: 'prism-privacy-proof-v1';
  runId: string;
  generatedAt: string;
  verdict: PrivacyProofVerdict;
  localBytesKept: number;
  cloudBytesSent: number;
  rawPiiLeakCount: number;
  totalLatencyMs: number;
  topologyBytes: number;
  topologyHash: string | null;
  blueprintHash: string | null;
  proofDigest: string;
  checks: PrivacyBoundaryCheck[];
  stages: StageTelemetry[];
  documents: string[];
  abstractTopology: AbstractTopology | null;
  reasoningBlueprint: ReasoningBlueprint | null;
  benchmarkTopologyIncluded: boolean;
  diffTopologyIncluded: boolean;
}

export interface ProofVerificationResult {
  valid: boolean;
  reason: string;
}
