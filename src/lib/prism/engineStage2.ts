import {
  getGenerativeModel,
  InferenceMode,
  SchemaType,
  ThinkingLevel,
  type GenerativeModel,
} from 'firebase/ai';
import {
  collection,
  doc,
  getDoc,
  getDocFromCache,
  setDoc,
  type DocumentReference,
} from 'firebase/firestore';
import type {
  AbstractTopology,
  CacheStatus,
  CognitivePosture,
  InferenceSource,
  ReasoningBlueprint,
  RouterDecision,
  StageTelemetry,
} from '../../types/prism';
import type { DiffTopology } from '../../types/longitudinal';
import type { BenchmarkTopology, CloudBenchmarkEvaluation } from '../../types/benchmark';
import {
  getFirebaseAI,
  getFirebaseFirestore,
  getRemoteConfigCloudModel,
} from '../firebase/client';
import { scrubPII } from './scrubber';
import { parseCleanJson, wrapLocalData } from './parsingUtils';

/**
 * Computes a deterministic SHA-256 hash string for an Abstract Topology.
 */
export async function computeTopologyHash(topology: AbstractTopology): Promise<string> {
  const serialized = JSON.stringify(topology);
  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    try {
      const buffer = new TextEncoder().encode(serialized);
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fallback below
    }
  }

  let h1 = 0xdeadbeef;
  let h2 = 0x41c64e6d;
  for (let i = 0; i < serialized.length; i++) {
    const ch = serialized.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return (p1 + p2).repeat(4);
}

/**
 * Dynamically synthesizes an executable ReasoningBlueprint from an AbstractTopology
 * and user prompt, avoiding static canned phrases.
 */
export function createDynamicBlueprint(topology: AbstractTopology, prompt: string): ReasoningBlueprint {
  const promptClean = prompt.trim() || 'Analyze local context';
  const entityLabels = topology.entities
    .map((e) => e.label.split(':')[0]?.trim())
    .filter((label): label is string => Boolean(label));
  const primaryEntity = entityLabels[0] || 'primary record';
  const secondaryEntities = entityLabels.slice(1, 3).join(' & ') || 'supporting indicators';
  const entityIds = topology.entities.map((e) => e.id);

  const steps = [
    {
      id: 'step_1_baseline',
      action: `Verify ${primaryEntity} baseline and flag out-of-range values`,
      inputs: entityIds.slice(0, Math.min(3, entityIds.length)),
      output: `Baseline summary for ${primaryEntity}`,
    },
    {
      id: 'step_2_correlate',
      action: `Correlate ${secondaryEntities} against "${promptClean.slice(0, 60)}"`,
      inputs: entityIds,
      output: `Cross-checked ${entityLabels.length || 1} local entities for "${promptClean.slice(0, 45)}"`,
    },
    {
      id: 'step_3_execute',
      action: `Address "${promptClean.slice(0, 75)}" using ${primaryEntity} findings`,
      inputs: ['step_1_baseline', 'step_2_correlate'],
      output: `Actionable next steps grounded in ${primaryEntity}`,
    },
  ];

  return {
    schema: 'prism-blueprint-v1',
    goal: promptClean,
    steps,
  };
}

/**
 * Reads a cached ReasoningBlueprint from Firestore local cache first (instant, zero network hang),
 * optionally falling back to server fetch with a bounded timeout when online.
 */
export async function readCachedBlueprint(
  blueprintDocRef: DocumentReference,
  allowNetwork: boolean
): Promise<ReasoningBlueprint | null> {
  try {
    const cacheSnap = await getDocFromCache(blueprintDocRef);
    if (cacheSnap.exists()) {
      const data = cacheSnap.data() as ReasoningBlueprint;
      if (data && data.schema === 'prism-blueprint-v1' && Array.isArray(data.steps)) {
        return data;
      }
    }
  } catch {
    // Not in local cache yet
  }

  if (!allowNetwork) return null;

  try {
    const snap = await Promise.race([
      getDoc(blueprintDocRef),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
    ]);
    if (snap && snap.exists()) {
      const data = snap.data() as ReasoningBlueprint;
      if (data && data.schema === 'prism-blueprint-v1' && Array.isArray(data.steps)) {
        return data;
      }
    }
  } catch {
    // Firestore cache read is resilient and non-blocking
  }
  return null;
}

/**
 * Synthesizes a structured ReasoningBlueprint on-device via Gemini Nano when offline or fallback.
 */
export async function generateNanoBlueprint(
  _topology: AbstractTopology,
  goal: string,
  topoString: string
): Promise<ReasoningBlueprint | null> {
  try {
    const ai = getFirebaseAI();
    const nanoModel: GenerativeModel = getGenerativeModel(ai, {
      mode: InferenceMode.ONLY_ON_DEVICE,
    });
    const nanoPrompt = `Formulate a structured Reasoning Blueprint to achieve the goal inside <LOCAL_DATA>.
Output JSON conforming to prism-blueprint-v1: { "schema": "prism-blueprint-v1", "goal": string, "steps": [{ "id": string, "action": string, "inputs": string[], "output": string }] }
Goal:
${wrapLocalData(goal)}
Topology:
${wrapLocalData(topoString)}`;
    const nanoResult = await nanoModel.generateContent(nanoPrompt);
    const nanoJson = nanoResult.response.text();
    const parsed = parseCleanJson<Partial<ReasoningBlueprint>>(nanoJson);

    if (parsed && Array.isArray(parsed.steps)) {
      parsed.schema = 'prism-blueprint-v1';
      if (!parsed.goal) parsed.goal = goal;
    }

    if (parsed && parsed.schema === 'prism-blueprint-v1' && Array.isArray(parsed.steps)) {
      return parsed as ReasoningBlueprint;
    }
  } catch {
    // Non-blocking fallback to createDynamicBlueprint
  }
  return null;
}

export interface Stage2Result {
  blueprint: ReasoningBlueprint;
  cloudBenchmarkEvaluations: CloudBenchmarkEvaluation[];
  telemetry: StageTelemetry;
  stage2InferenceSource: InferenceSource;
  stage2CacheStatus: CacheStatus;
}

/**
 * Stage 2: Blind Cloud Blueprint Generation (Structured JSON + Firestore Cache + Nano/Dynamic Fallback).
 */
export async function runStage2BlueprintReasoning(params: {
  topology: AbstractTopology;
  topoString: string;
  prompt: string;
  sanitizedGoal: string;
  sanitizeGoal: (str: string) => string;
  posture: CognitivePosture;
  decision: RouterDecision;
  benchmarkTopology: BenchmarkTopology | null;
  sanitizedDiffTopology: DiffTopology | null;
  onStageProgress?: (stageIndex: number, stageName: string) => void;
}): Promise<Stage2Result> {
  const {
    topology,
    topoString,
    prompt,
    sanitizedGoal,
    sanitizeGoal,
    posture,
    decision,
    benchmarkTopology,
    sanitizedDiffTopology,
    onStageProgress,
  } = params;

  onStageProgress?.(1, 'cloud-blueprint');
  const stage2Start = performance.now();
  let blueprint: ReasoningBlueprint;
  let stage2InferenceSource: InferenceSource = 'ON_DEVICE';
  let stage2BytesSent = 0;
  let stage2CacheStatus: CacheStatus = 'none';
  let stage2Fallback = false;

  const topologyHash = await computeTopologyHash({
    ...topology,
    constraints: [...topology.constraints, `goal:${sanitizedGoal}`],
  });
  const topologyByteLength = new TextEncoder().encode(topoString).length;

  const db = getFirebaseFirestore();
  const blueprintDocRef = doc(collection(db, 'blueprints'), topologyHash);

  let cloudBenchmarkEvaluations: CloudBenchmarkEvaluation[] = [];

  if (decision.useCloud) {
    stage2CacheStatus = 'miss';
    const benchmarkByteLength = benchmarkTopology
      ? new TextEncoder().encode(JSON.stringify(benchmarkTopology)).length
      : 0;
    const diffByteLength = sanitizedDiffTopology
      ? new TextEncoder().encode(JSON.stringify(sanitizedDiffTopology)).length
      : 0;
    stage2BytesSent = topologyByteLength + benchmarkByteLength + diffByteLength;

    try {
      const ai = getFirebaseAI();
      const envModel = import.meta.env.VITE_GEMINI_CLOUD_MODEL?.trim();
      const rcModel = getRemoteConfigCloudModel('gemini-3.5-flash');
      const candidateModels = Array.from(
        decision.effectivePosture === 'frontier'
          ? new Set([
              ...(envModel ? [envModel] : []),
              'gemini-3.5-flash',
              'gemini-3.5-flash-lite',
            ])
          : new Set([
              ...(envModel ? [envModel] : []),
              'gemini-3.5-flash',
              ...(rcModel ? [rcModel] : []),
              'gemini-3.5-flash-lite',
            ])
      );

      const diffSection = sanitizedDiffTopology
        ? `\nLongitudinal Trend Diff (prism-diff-v1, zero PII):\n${wrapLocalData(JSON.stringify(sanitizedDiffTopology))}\nAdapt your 3-step blueprint to address these observed metric trends.`
        : '';

      const benchmarkSection = benchmarkTopology
        ? `\nAnonymized Benchmark Topology (prism-benchmark-v1, zero PII):\n${wrapLocalData(JSON.stringify(benchmarkTopology))}\nSTRICT BENCHMARK GROUNDING INSTRUCTION:\nEvaluate subjectRatios strictly against the provided referenceMetrics. Preserve and return the exact sourceCitation for every item. Never fabricate statistics or ungrounded averages; if no reference metric exists for a ratio, omit it rather than guessing.`
        : '';

      const cloudPrompt = `
You are the PRISM Cloud Blueprint Reasoner.
You are given an abstract entity/relationship topology with zero PII or raw numbers.
Formulate a structured, high-precision Reasoning Blueprint (3-5 concrete steps) to achieve the anonymized goal inside <LOCAL_DATA>.
QUALITY & GROUNDING RULES:
- Strictly reuse ONLY the entity IDs/labels and constraints present in Topology; NEVER invent new placeholder names like "Amount_EIGHT_MILLION".
- Each step must specify a concrete analytical check, verification formula, or risk threshold (e.g. concentration ratio, runway formula, clause asymmetry, or clinical reference range) rather than generic advice.
- Explicitly set "schema": "prism-blueprint-v1" in the output JSON.
Goal:
${wrapLocalData(sanitizedGoal)}
Topology:
${wrapLocalData(topoString)}${diffSection}${benchmarkSection}
`;

      let lastCloudErr: unknown = null;
      let cloudParsed: (ReasoningBlueprint & { benchmarkEvaluations?: CloudBenchmarkEvaluation[] }) | null = null;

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
                responseMimeType: 'application/json',
                responseSchema: {
                  type: SchemaType.OBJECT,
                  properties: {
                    schema: { type: SchemaType.STRING },
                    goal: { type: SchemaType.STRING },
                    steps: {
                      type: SchemaType.ARRAY,
                      items: {
                        type: SchemaType.OBJECT,
                        properties: {
                          id: { type: SchemaType.STRING },
                          action: { type: SchemaType.STRING },
                          inputs: {
                            type: SchemaType.ARRAY,
                            items: { type: SchemaType.STRING },
                          },
                          output: { type: SchemaType.STRING },
                        },
                        required: ['id', 'action', 'inputs', 'output'],
                      },
                    },
                    benchmarkEvaluations: {
                      type: SchemaType.ARRAY,
                      items: {
                        type: SchemaType.OBJECT,
                        properties: {
                          ratioKey: { type: SchemaType.STRING },
                          standing: { type: SchemaType.STRING },
                          targetGapRatio: { type: SchemaType.NUMBER },
                          benchmarkValueDisplay: { type: SchemaType.STRING },
                          sourceCitation: { type: SchemaType.STRING },
                        },
                        required: ['ratioKey', 'standing', 'targetGapRatio', 'benchmarkValueDisplay', 'sourceCitation'],
                      },
                    },
                  },
                  required: ['schema', 'goal', 'steps'],
                },
              },
            },
          });

          const result = await cloudModel.generateContent(cloudPrompt);
          const rawSource = String(result.response.inferenceSource || 'IN_CLOUD').toUpperCase();
          stage2InferenceSource = rawSource === 'ON_DEVICE' ? 'ON_DEVICE' : 'IN_CLOUD';

          const jsonText = result.response.text();
          const parsed = parseCleanJson<Partial<ReasoningBlueprint> & { benchmarkEvaluations?: CloudBenchmarkEvaluation[] }>(jsonText);

          if (parsed && Array.isArray(parsed.steps)) {
            parsed.schema = 'prism-blueprint-v1';
            if (!parsed.goal) parsed.goal = sanitizedGoal;
          }

          if (parsed && parsed.schema === 'prism-blueprint-v1' && Array.isArray(parsed.steps)) {
            cloudParsed = parsed as ReasoningBlueprint & { benchmarkEvaluations?: CloudBenchmarkEvaluation[] };
            break;
          }
          throw new Error(`Cloud model ${modelName} returned unexpected blueprint schema`);
        } catch (modelErr) {
          lastCloudErr = modelErr;
          console.warn(`[PRISM Stage 2] Cloud model "${modelName}" failed, trying next:`, modelErr);
        }
      }

      if (!cloudParsed) {
        throw lastCloudErr || new Error('All cloud models failed');
      }
      if (Array.isArray(cloudParsed.benchmarkEvaluations)) {
        cloudBenchmarkEvaluations = cloudParsed.benchmarkEvaluations;
      }
      blueprint = {
        schema: cloudParsed.schema,
        goal: sanitizeGoal(scrubPII(cloudParsed.goal || sanitizedGoal)),
        steps: cloudParsed.steps,
      };

      void setDoc(blueprintDocRef, {
        ...blueprint,
        topologyHash,
        cachedAt: Date.now(),
      }).catch(() => {
        // Cache persistence write warning ignored
      });
    } catch (err) {
      console.error('[PRISM Stage 2 Cloud Error]:', err);
      stage2Fallback = true;
      stage2InferenceSource = 'ON_DEVICE';
      stage2BytesSent = 0;

      const cachedFallback = await readCachedBlueprint(blueprintDocRef, false);
      if (cachedFallback) {
        blueprint = cachedFallback;
        stage2CacheStatus = 'hit';
      } else {
        let nanoBp: ReasoningBlueprint | null = null;
        if (decision.useNano) {
          nanoBp = await generateNanoBlueprint(topology, prompt, topoString);
        }
        blueprint = nanoBp || createDynamicBlueprint(topology, prompt);
      }
    }
  } else if (posture === 'vault') {
    stage2CacheStatus = 'none';
    stage2Fallback = false;
    stage2InferenceSource = 'ON_DEVICE';
    stage2BytesSent = 0;
    let nanoBp: ReasoningBlueprint | null = null;
    if (decision.useNano) {
      nanoBp = await generateNanoBlueprint(topology, prompt, topoString);
    }
    blueprint = nanoBp || createDynamicBlueprint(topology, prompt);
  } else {
    const cachedBlueprintData = await readCachedBlueprint(blueprintDocRef, false);
    if (cachedBlueprintData) {
      blueprint = cachedBlueprintData;
      stage2CacheStatus = 'hit';
      stage2InferenceSource = 'ON_DEVICE';
      stage2BytesSent = 0;
    } else {
      stage2CacheStatus = 'miss';
      stage2Fallback = true;
      stage2InferenceSource = 'ON_DEVICE';
      stage2BytesSent = 0;
      let nanoBp: ReasoningBlueprint | null = null;
      if (decision.useNano) {
        nanoBp = await generateNanoBlueprint(topology, prompt, topoString);
      }
      blueprint = nanoBp || createDynamicBlueprint(topology, prompt);
    }
  }

  const stage2Latency = Math.round(performance.now() - stage2Start);
  const telemetry: StageTelemetry = {
    stageName: 'cloud-blueprint',
    inferenceSource: stage2InferenceSource,
    latencyMs: stage2Latency,
    bytesSentToCloud: stage2BytesSent,
    cacheStatus: stage2CacheStatus,
    fallbackUsed: stage2Fallback,
    payloadPreview: `${JSON.stringify(blueprint).slice(0, 90)}...`,
  };

  return {
    blueprint,
    cloudBenchmarkEvaluations,
    telemetry,
    stage2InferenceSource,
    stage2CacheStatus,
  };
}
