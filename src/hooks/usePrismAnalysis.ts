import React from 'react';
import { collection, getDocs } from 'firebase/firestore';
import type {
  CognitivePosture,
  DeviceContext,
  RemoteThresholds,
  AbstractTopology,
  ReasoningBlueprint,
  ScenarioFile,
  StageTelemetry,
  NanoAvailability,
} from '../types/prism';
import type { DiffTopology } from '../types/longitudinal';
import type { BenchmarkTopology, BenchmarkFinding } from '../types/benchmark';
import type { AskPrismMessage } from '../types/askPrism';
import type { CachedBlueprintRecord } from '../components/MobileBlueprintDrawer';
import type { PersistCompletedRunInput, ToastOptions } from './useVaultHistory';
import { runPrismPipeline, computeTopologyHash, cleanMarkdownFences } from '../lib/prism/engine';
import { checkNanoAvailability, monitorNanoDownload } from '../lib/prism/nanoStatus';
import {
  initializeFirebase,
  getFirebaseFirestore,
  getRemoteConfigThresholds,
} from '../lib/firebase/client';
import { deriveFallbackRedactionMap } from '../components/SafeExportModal';
import { askPrismFollowUp } from '../lib/prism/askPrism';
import { deriveExecutionMode } from '../components/ExecutionStatusBanner';

export interface ExportSnapshot {
  rawContent: string;
  documentTitle: string;
  redactionMap: Record<string, string>;
}

interface UsePrismAnalysisOptions {
  files: ScenarioFile[];
  posture: CognitivePosture;
  prompt: string;
  setPrompt: (prompt: string) => void;
  activeDiffTopology: DiffTopology | null;
  benchmarkSourceTitle: string;
  benchmarkReferenceText: string;
  showToast: (msg: string, opts?: ToastOptions) => void;
  onPersistCompletedRun: (run: PersistCompletedRunInput) => void;
}

export function usePrismAnalysis({
  files,
  posture,
  prompt,
  setPrompt,
  activeDiffTopology,
  benchmarkSourceTitle,
  benchmarkReferenceText,
  showToast,
  onPersistCompletedRun,
}: UsePrismAnalysisOptions) {
  const [isFirebaseReady, setIsFirebaseReady] = React.useState(false);
  const [nanoStatus, setNanoStatus] = React.useState<NanoAvailability>({
    supported: false,
    status: 'unavailable',
    downloadProgress: 0,
  });

  const [device, setDevice] = React.useState<DeviceContext>(() => {
    const navConn =
      typeof navigator !== 'undefined'
        ? (navigator as unknown as { connection?: { rtt?: number } }).connection
        : undefined;
    return {
      batteryLevel: 1.0,
      networkRttMs: typeof navConn?.rtt === 'number' && navConn.rtt > 0 ? navConn.rtt : 45,
      nanoAvailable: false,
      online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    };
  });

  const [thresholds, setThresholds] = React.useState<RemoteThresholds>(() =>
    getRemoteConfigThresholds()
  );

  const [isRunning, setIsRunning] = React.useState(false);
  const [activeStageIndex, setActiveStageIndex] = React.useState<number>(0);
  const [activeRunId, setActiveRunId] = React.useState<string | null>(null);
  const [topology, setTopology] = React.useState<AbstractTopology | null>(null);
  const [blueprint, setBlueprint] = React.useState<ReasoningBlueprint | null>(null);
  const [hydratedReport, setHydratedReport] = React.useState<string>('');
  const [telemetry, setTelemetry] = React.useState<StageTelemetry[] | null>(null);
  const [exportSnapshot, setExportSnapshot] = React.useState<ExportSnapshot | null>(null);
  const [cachedBlueprints, setCachedBlueprints] = React.useState<CachedBlueprintRecord[]>([]);
  const [benchmarkTopology, setBenchmarkTopology] = React.useState<BenchmarkTopology | null>(null);
  const [benchmarkFindings, setBenchmarkFindings] = React.useState<BenchmarkFinding[]>([]);
  const [askMessages, setAskMessages] = React.useState<AskPrismMessage[]>([]);
  const [isAskingPrism, setIsAskingPrism] = React.useState(false);
  const runEpochRef = React.useRef(0);

  const refreshBlueprintsFromFirestore = async () => {
    try {
      const db = getFirebaseFirestore();
      const snap = await getDocs(collection(db, 'blueprints'));
      const records: CachedBlueprintRecord[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        const hasValidSteps =
          Array.isArray(data?.steps) &&
          data.steps.every(
            (s: unknown) =>
              Boolean(
                s && typeof s === 'object' && typeof (s as { action?: unknown }).action === 'string'
              )
          );
        if (
          data &&
          data.schema === 'prism-blueprint-v1' &&
          typeof data.goal === 'string' &&
          hasValidSteps
        ) {
          records.push({
            topologyHash: docSnap.id,
            blueprint: data as ReasoningBlueprint,
            cachedAt: (data.cachedAt as number) || Date.now(),
          });
        }
      });
      if (records.length > 0) {
        setCachedBlueprints(records);
      }
    } catch {
      // Offline fallback: keep in-memory records
    }
  };

  React.useEffect(() => {
    // 1. Initialize Firebase services & fetch Remote Config thresholds
    initializeFirebase()
      .then(() => {
        setIsFirebaseReady(true);
        setThresholds(getRemoteConfigThresholds());
        refreshBlueprintsFromFirestore();
      })
      .catch((err) => {
        console.warn('[PRISM-OS] Firebase initialization deferred:', err);
      });

    // 2. Initial check & subscribe to Chrome Gemini Nano 4 availability & progress
    checkNanoAvailability().then((initial) => {
      setNanoStatus(initial);
      setDevice((prev) => ({
        ...prev,
        nanoAvailable: initial.status === 'available',
      }));
    });

    const unsubscribeNano = monitorNanoDownload((status) => {
      setNanoStatus(status);
      setDevice((prev) => ({
        ...prev,
        nanoAvailable: status.status === 'available',
      }));
    });

    // 3. Detect live browser online & battery if supported
    if (typeof navigator !== 'undefined') {
      const handleOnline = () => setDevice((prev) => ({ ...prev, online: true }));
      const handleOffline = () => setDevice((prev) => ({ ...prev, online: false }));
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);

      const navWithConn = navigator as unknown as {
        connection?: {
          rtt?: number;
          addEventListener?: (evt: string, fn: () => void) => void;
          removeEventListener?: (evt: string, fn: () => void) => void;
        };
      };
      const handleConnChange = () => {
        if (typeof navWithConn.connection?.rtt === 'number' && navWithConn.connection.rtt > 0) {
          setDevice((prev) => ({ ...prev, networkRttMs: navWithConn.connection!.rtt! }));
        }
      };
      if (navWithConn.connection?.addEventListener) {
        navWithConn.connection.addEventListener('change', handleConnChange);
      }

      const navWithBattery = navigator as unknown as {
        getBattery?: () => Promise<{
          level: number;
          addEventListener: (evt: string, fn: () => void) => void;
        }>;
      };
      if (navWithBattery.getBattery) {
        navWithBattery
          .getBattery()
          .then((battery) => {
            setDevice((prev) => ({ ...prev, batteryLevel: battery.level }));
            battery.addEventListener('levelchange', () => {
              setDevice((prev) => ({ ...prev, batteryLevel: battery.level }));
            });
          })
          .catch(() => {});
      }

      return () => {
        unsubscribeNano();
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
        if (navWithConn.connection?.removeEventListener) {
          navWithConn.connection.removeEventListener('change', handleConnChange);
        }
      };
    }

    return () => {
      unsubscribeNano();
    };
  }, []);

  const resetAnalysisState = () => {
    runEpochRef.current += 1;
    setTopology(null);
    setBlueprint(null);
    setHydratedReport('');
    setTelemetry(null);
    setBenchmarkTopology(null);
    setBenchmarkFindings([]);
    setAskMessages([]);
    setActiveRunId(null);
    setExportSnapshot(null);
  };

  const executePipeline = async (
    overrideDevice?: DeviceContext,
    overridePrompt?: string,
    overrideDiffTopology?: DiffTopology | null
  ) => {
    const validFiles = files.filter((f) => f.content && f.content.trim().length > 0);
    const combinedRawContent = validFiles
      .map((f) =>
        validFiles.length > 1 ? `=== FILE: ${f.name} ===\n${f.content.trim()}` : f.content.trim()
      )
      .join('\n\n');

    if (!combinedRawContent) {
      showToast('Please attach at least one file or paste raw notes before analyzing.');
      return;
    }

    const activePrompt = (overridePrompt || prompt).trim();
    if (!activePrompt) {
      showToast('Please type a question or select a goal for PRISM.');
      return;
    }

    const epoch = ++runEpochRef.current;
    setIsRunning(true);
    setActiveStageIndex(0);
    setHydratedReport('');
    setAskMessages([]);
    setActiveRunId(`run_${Date.now()}`);

    const activeDevice = overrideDevice || device;

    if (overridePrompt) {
      setPrompt(overridePrompt);
    }

    try {
      const result = await runPrismPipeline({
        rawContent: combinedRawContent,
        prompt: activePrompt,
        posture,
        device: activeDevice,
        thresholds,
        diffTopology:
          overrideDiffTopology !== undefined ? overrideDiffTopology : activeDiffTopology,
        referenceText: benchmarkReferenceText,
        referenceSourceTitle: benchmarkSourceTitle,
        onStageProgress: (stageIndex) => setActiveStageIndex(stageIndex),
      });

      if (epoch !== runEpochRef.current) return;

      const cleanReport = cleanMarkdownFences(result.hydratedReport);
      const runRedactionMap = deriveFallbackRedactionMap(combinedRawContent, result.topology);
      setTopology(result.topology);
      setBlueprint(result.blueprint);
      setHydratedReport(cleanReport);
      setExportSnapshot({
        rawContent: combinedRawContent,
        documentTitle: validFiles[0]?.name || 'prism-document',
        redactionMap: runRedactionMap,
      });
      setTelemetry(result.telemetry);
      setBenchmarkTopology(result.benchmarkTopology ?? null);
      setBenchmarkFindings(result.benchmarkFindings ?? []);

      const inferredDomain =
        result.topology.entities[0]?.type?.replace(/_/g, ' ') ||
        validFiles[0]?.category ||
        'general';
      onPersistCompletedRun({
        title: validFiles[0]?.name || activePrompt.slice(0, 48),
        domainTag: inferredDomain,
        combinedRawContent,
        hydratedReport: cleanReport,
        redactionMap: runRedactionMap,
      });

      const hash = await computeTopologyHash(result.topology);
      setCachedBlueprints((prev) => {
        if (prev.some((p) => p.topologyHash === hash)) return prev;
        return [
          {
            topologyHash: hash,
            blueprint: result.blueprint,
            cachedAt: Date.now(),
          },
          ...prev,
        ];
      });

      const execMode = deriveExecutionMode(result.telemetry);
      if (execMode) {
        showToast(execMode.toastMessage, {
          dotColor: execMode.dotColor,
          showReceiptLink: true,
          durationMs: 5000,
        });
      } else {
        showToast(`PRISM Pipeline Complete — 0 raw bytes sent to cloud.`, {
          showReceiptLink: true,
          durationMs: 5000,
        });
      }
    } catch (err: unknown) {
      console.error('Pipeline execution error:', err);
      showToast('Error executing pipeline. Scrubber fallback engaged.');
    } finally {
      setIsRunning(false);
      setActiveStageIndex(2);
    }
  };

  const handleFollowUpOffline = async (customPrompt?: string) => {
    const offlineDevice: DeviceContext = {
      ...device,
      online: false,
    };
    setDevice(offlineDevice);
    showToast('Air-gap engaged (online: false). Re-executing against Firestore SHA-256 cache...');
    await executePipeline(offlineDevice, customPrompt);
  };

  const handleAskPrism = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || !hydratedReport.trim()) return;

    const userMsg: AskPrismMessage = {
      id: `ask_u_${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
      inferenceSource: 'ON_DEVICE',
      bytesSentToCloud: 0,
      groundedCitations: [],
    };
    setAskMessages((prev) => [...prev, userMsg]);
    setIsAskingPrism(true);

    try {
      const reply = await askPrismFollowUp({
        question: trimmed,
        rawContent: exportSnapshot?.rawContent ?? '',
        hydratedReport,
        topology,
        blueprint,
        posture,
        device,
        thresholds,
        history: [...askMessages, userMsg],
        redactionMap: exportSnapshot?.redactionMap,
      });
      setAskMessages((prev) => [...prev, reply]);
    } finally {
      setIsAskingPrism(false);
    }
  };

  return {
    isFirebaseReady,
    nanoStatus,
    device,
    setDevice,
    cachedBlueprints,
    refreshBlueprintsFromFirestore,
    isRunning,
    activeStageIndex,
    activeRunId,
    topology,
    blueprint,
    setBlueprint,
    hydratedReport,
    telemetry,
    exportSnapshot,
    benchmarkTopology,
    benchmarkFindings,
    askMessages,
    isAskingPrism,
    executePipeline,
    handleFollowUpOffline,
    handleAskPrism,
    resetAnalysisState,
  };
}
