import type {
  CognitivePosture,
  DeviceContext,
  RemoteThresholds,
  PrismPipelineOutput,
  StageTelemetry,
} from '../../types/prism';
import type { DiffTopology } from '../../types/longitudinal';
import type { BenchmarkTopology, BenchmarkFinding } from '../../types/benchmark';
import { scrubPII } from './scrubber';
import { computeRoute } from './router';
import { sanitizeDiffTopology } from './diffEngine';
import {
  extractSubjectRatios,
  parseUserReferenceData,
  buildAnonymizedBenchmarkTopology,
} from './benchmarkExtractor';
import { createContentSanitizer, runStage1TopologyExtraction } from './engineStage1';
import { runStage2BlueprintReasoning } from './engineStage2';
import { runStage3LocalHydration } from './engineStage3';

export { parseCleanJson } from './parsingUtils';
export { sanitizeTopology } from './engineStage1';
export { computeTopologyHash } from './engineStage2';
export { cleanMarkdownFences } from './engineStage3';

export interface PrismRunOptions {
  rawContent: string;
  prompt: string;
  posture: CognitivePosture;
  device: DeviceContext;
  thresholds: RemoteThresholds;
  diffTopology?: DiffTopology | null;
  referenceText?: string;
  referenceSourceTitle?: string;
  onStageProgress?: (stageIndex: number, stageName: string) => void;
}

export interface PrismPipelineExtendedOutput extends PrismPipelineOutput {
  benchmarkTopology?: BenchmarkTopology | null;
  benchmarkFindings?: BenchmarkFinding[];
}

/**
 * Main 3-Stage PRISM Pipeline Entry Point.
 */
export async function runPrismPipeline(options: PrismRunOptions): Promise<PrismPipelineExtendedOutput> {
  const { rawContent, prompt, posture, device, thresholds, onStageProgress } = options;
  const sanitizeGoal = createContentSanitizer(`${rawContent}\n${prompt}`);
  const sanitizedGoal = sanitizeGoal(scrubPII(prompt)).trim() || 'Analyze anonymized topology';
  const decision = computeRoute(posture, device, thresholds);

  const telemetryList: StageTelemetry[] = [];

  // Stage 1: Local Topology Extraction
  const stage1 = await runStage1TopologyExtraction({
    rawContent,
    sanitizedGoal,
    useNano: decision.useNano,
    onStageProgress,
  });
  telemetryList.push(stage1.telemetry);

  // Build anonymized BenchmarkTopology and DiffTopology (0 bytes raw PII)
  const initialSubjectRatios = extractSubjectRatios(rawContent, '');
  const parsedReferenceMetrics = options.referenceText?.trim()
    ? parseUserReferenceData(options.referenceText, options.referenceSourceTitle || '')
    : [];
  const benchmarkTopology: BenchmarkTopology | null =
    initialSubjectRatios.length > 0 || parsedReferenceMetrics.length > 0
      ? buildAnonymizedBenchmarkTopology(
          initialSubjectRatios,
          parsedReferenceMetrics,
          options.referenceSourceTitle?.trim() || null
        )
      : null;

  const sanitizedDiffTopology =
    options.diffTopology && options.diffTopology.deltas.length > 0
      ? sanitizeDiffTopology(options.diffTopology)
      : null;

  // Stage 2: Blind Cloud Blueprint Generation
  const stage2 = await runStage2BlueprintReasoning({
    topology: stage1.topology,
    topoString: stage1.topoString,
    prompt,
    sanitizedGoal,
    sanitizeGoal,
    posture,
    decision,
    benchmarkTopology,
    sanitizedDiffTopology,
    onStageProgress,
  });
  telemetryList.push(stage2.telemetry);

  // Stage 3: Grounded Local Hydration
  const stage3 = await runStage3LocalHydration({
    rawContent,
    prompt,
    posture,
    decision,
    blueprint: stage2.blueprint,
    telemetryList,
    stage1Fallback: stage1.stage1Fallback,
    stage2InferenceSource: stage2.stage2InferenceSource,
    stage2CacheStatus: stage2.stage2CacheStatus,
    initialSubjectRatios,
    benchmarkTopology,
    cloudBenchmarkEvaluations: stage2.cloudBenchmarkEvaluations,
    onStageProgress,
  });
  telemetryList.push(stage3.telemetry);

  return {
    topology: stage1.topology,
    blueprint: stage2.blueprint,
    hydratedReport: stage3.hydratedReport,
    telemetry: [telemetryList[0]!, telemetryList[1]!, telemetryList[2]!],
    benchmarkTopology,
    benchmarkFindings: stage3.benchmarkFindings,
  };
}
