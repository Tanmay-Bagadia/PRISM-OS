import React from 'react';
import type {
  CognitivePosture,
  DeviceContext,
  ScenarioFile,
} from './types/prism';
import type { VaultSession, DiffTopology } from './types/longitudinal';
import { TelemetryBar } from './components/TelemetryBar';
import { RelayWorkspace } from './components/RelayWorkspace';
import { ExecutionToast } from './components/ExecutionStatusBanner';
import {
  hasCompletedTutorial,
  markTutorialCompleted,
} from './lib/prism/tutorialSteps';
import { useVaultHistory, type ToastOptions } from './hooks/useVaultHistory';
import { usePrismAnalysis } from './hooks/usePrismAnalysis';
import { useTheme } from './hooks/useTheme';

const PrivacyReceiptDrawer = React.lazy(() =>
  import('./components/PrivacyReceiptDrawer').then((m) => ({ default: m.PrivacyReceiptDrawer }))
);
const PrivacyLeakageSimulatorModal = React.lazy(() =>
  import('./components/PrivacyLeakageSimulatorModal').then((m) => ({
    default: m.PrivacyLeakageSimulatorModal,
  }))
);
const SafeExportModal = React.lazy(() =>
  import('./components/SafeExportModal').then((m) => ({ default: m.SafeExportModal }))
);
const HistoryTimelineDrawer = React.lazy(() =>
  import('./components/HistoryTimelineDrawer').then((m) => ({ default: m.HistoryTimelineDrawer }))
);
const InteractiveTutorialOverlay = React.lazy(() =>
  import('./components/InteractiveTutorialOverlay').then((m) => ({
    default: m.InteractiveTutorialOverlay,
  }))
);
const MobileBlueprintDrawer = React.lazy(() =>
  import('./components/MobileBlueprintDrawer').then((m) => ({ default: m.MobileBlueprintDrawer }))
);

export const App: React.FC = () => {
  const { isDark, toggleTheme } = useTheme();
  const [files, setFiles] = React.useState<ScenarioFile[]>([]);
  const [activeFileId, setActiveFileId] = React.useState<string>('');
  const [posture, setPosture] = React.useState<CognitivePosture>('vault');
  const [prompt, setPrompt] = React.useState<string>('');
  const [benchmarkSourceTitle, setBenchmarkSourceTitle] = React.useState<string>('');
  const [benchmarkReferenceText, setBenchmarkReferenceText] = React.useState<string>('');
  const [sessionKey, setSessionKey] = React.useState(0);

  const [isPrivacyReceiptOpen, setIsPrivacyReceiptOpen] = React.useState(false);
  const [isLeakageSimOpen, setIsLeakageSimOpen] = React.useState(false);
  const [isSafeExportOpen, setIsSafeExportOpen] = React.useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = React.useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = React.useState(false);
  const [isTutorialOpen, setIsTutorialOpen] = React.useState<boolean>(() => !hasCompletedTutorial());
  const [exportTargetSession, setExportTargetSession] = React.useState<VaultSession | null>(null);

  const [toastState, setToastState] = React.useState<{
    message: string;
    dotColor?: string;
    showReceiptLink?: boolean;
  } | null>(null);
  const toastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string, opts?: ToastOptions) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastState({
      message: msg,
      dotColor: opts?.dotColor,
      showReceiptLink: opts?.showReceiptLink,
    });
    toastTimerRef.current = setTimeout(() => setToastState(null), opts?.durationMs ?? 3500);
  };

  const hydratedReportRef = React.useRef('');
  const executePipelineRef = React.useRef<
    | ((
        overrideDevice?: DeviceContext,
        overridePrompt?: string,
        overrideDiffTopology?: DiffTopology | null
      ) => Promise<void>)
    | undefined
  >(undefined);

  const vault = useVaultHistory({
    files,
    prompt,
    getHydratedReport: () => hydratedReportRef.current,
    showToast,
    onCloseHistory: () => setIsHistoryOpen(false),
    onExecuteWithDiff: async (diffTopo) => {
      await executePipelineRef.current?.(undefined, undefined, diffTopo);
    },
  });

  const analysis = usePrismAnalysis({
    files,
    posture,
    prompt,
    setPrompt,
    activeDiffTopology: vault.activeDiffTopology,
    benchmarkSourceTitle,
    benchmarkReferenceText,
    showToast,
    onPersistCompletedRun: vault.persistCompletedRun,
  });

  hydratedReportRef.current = analysis.hydratedReport;
  executePipelineRef.current = analysis.executePipeline;

  const activeFileNames = React.useMemo(() => files.map((f) => f.name), [files]);

  const handleUpdateFileContent = (fileId: string, newContent: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, content: newContent } : f))
    );
  };

  const handleAddCustomFile = (newFile: ScenarioFile) => {
    setFiles((prev) => {
      const existingIdx = prev.findIndex((f) => f.name === newFile.name);
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = newFile;
        return copy;
      }
      return [newFile, ...prev];
    });
    setActiveFileId(newFile.id);
    showToast(`Loaded "${newFile.name}" into local memory`);
  };

  const handleRemoveFile = (fileId: string) => {
    setFiles((prev) => {
      const remaining = prev.filter((f) => f.id !== fileId);
      if (activeFileId === fileId) {
        setActiveFileId(remaining[0]?.id || '');
      }
      return remaining;
    });
    showToast('File removed from local memory');
  };

  const handleClearSession = () => {
    analysis.resetAnalysisState();
    vault.resetSessionVaultState();
    setSessionKey((k) => k + 1);
    setFiles([]);
    setActiveFileId('');
    setPrompt('');
    setBenchmarkSourceTitle('');
    setBenchmarkReferenceText('');
    setIsPrivacyReceiptOpen(false);
    setIsLeakageSimOpen(false);
    setIsSafeExportOpen(false);
    setExportTargetSession(null);
    showToast('Workspace reset. Saved History & Trends preserved on-device.');
  };

  const handleLoadDemoSample = () => {
    const demoContent = [
      'Quarterly Operations & Resource Summary (Synthetic Sample)',
      'Monthly Operating Outflow: $48,000',
      'Available Liquidity Reserve: $576,000 (12.0 months coverage)',
      'Underutilized Compute Capacity: 28%',
      'Primary Review Item: Vendor SLA renewal window closes in 30 days',
    ].join('\n');
    const demoFile: ScenarioFile = {
      id: `demo_${Date.now()}`,
      name: 'Sample_Operations_Brief.txt',
      description: 'Neutral synthetic walkthrough sample',
      category: 'finance',
      content: demoContent,
    };
    setFiles([demoFile]);
    setActiveFileId(demoFile.id);
    setPrompt('Summarize key metrics, identify operational risks, and recommend prioritized next steps.');
    showToast('Loaded neutral demo brief locally. Click "Analyze Privately" to test.');
  };

  const handleToggleOffline = () => {
    const newOnline = !analysis.device.online;
    analysis.setDevice((prev) => ({ ...prev, online: newOnline }));
    showToast(newOnline ? 'Connected to Network' : 'Air-Gap Offline Engaged (Local Cache Only)');
  };

  const hasActiveSession =
    files.length > 0 || prompt.length > 0 || Boolean(analysis.topology || analysis.blueprint);

  return (
    <div className="min-h-screen bg-[#F7F7F5] dark:bg-slate-950 text-[#18181B] dark:text-slate-100 flex flex-col font-sans selection:bg-[#ECFDF5] selection:text-[#15803D] dark:selection:bg-emerald-950 dark:selection:text-emerald-300 pb-28 sm:pb-36 transition-colors">
      <ExecutionToast
        message={toastState?.message || null}
        dotColor={toastState?.dotColor}
        showReceiptLink={toastState?.showReceiptLink}
        onViewReceipt={() => setIsPrivacyReceiptOpen(true)}
        onDismiss={() => setToastState(null)}
      />

      <TelemetryBar
        nanoStatus={analysis.nanoStatus}
        device={analysis.device}
        onUpdateDevice={(updated) => analysis.setDevice((prev) => ({ ...prev, ...updated }))}
        telemetry={analysis.telemetry}
        isRunning={analysis.isRunning}
        activeStageIndex={analysis.activeStageIndex}
        onOpenDrawer={() => setIsDrawerOpen(true)}
        blueprintCount={analysis.cachedBlueprints.length}
        isFirebaseReady={analysis.isFirebaseReady}
        onOpenPrivacyReceipt={() => setIsPrivacyReceiptOpen(true)}
        onOpenSafeExport={() => {
          setExportTargetSession(null);
          setIsSafeExportOpen(true);
        }}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onOpenTutorial={() => setIsTutorialOpen(true)}
        historyCount={vault.vaultSessions.length}
        onToggleOffline={handleToggleOffline}
        onClearSession={handleClearSession}
        hasActiveSession={hasActiveSession}
        canExport={Boolean(analysis.hydratedReport.trim()) && !analysis.isRunning}
        isDark={isDark}
        onToggleTheme={toggleTheme}
      />

      <RelayWorkspace
        sessionKey={sessionKey}
        files={files}
        activeFileId={activeFileId}
        onSelectFile={setActiveFileId}
        onUpdateFileContent={handleUpdateFileContent}
        onAddCustomFile={handleAddCustomFile}
        onRemoveFile={handleRemoveFile}
        posture={posture}
        onChangePosture={setPosture}
        prompt={prompt}
        onChangePrompt={setPrompt}
        onRunPipeline={() => analysis.executePipeline()}
        isRunning={analysis.isRunning}
        activeStageIndex={analysis.activeStageIndex}
        topology={analysis.topology}
        blueprint={analysis.blueprint}
        hydratedReport={analysis.hydratedReport}
        telemetry={analysis.telemetry}
        onFollowUpOffline={analysis.handleFollowUpOffline}
        isOfflineMode={!analysis.device.online}
        onOpenSafeExport={() => {
          setExportTargetSession(null);
          setIsSafeExportOpen(true);
        }}
        metricDeltas={vault.metricDeltas}
        multiRunComparison={vault.multiRunComparison}
        comparedSessionTitle={vault.comparisonLabel || vault.comparedSession?.title || null}
        onClearComparison={vault.clearComparison}
        onReplanWithTrend={() =>
          analysis.executePipeline(undefined, undefined, vault.activeDiffTopology)
        }
        folders={vault.vaultFolders}
        activeSessionFolderId={vault.selectedFolderId}
        onAssignSessionFolder={vault.handleAssignCurrentSessionFolder}
        benchmarkSourceTitle={benchmarkSourceTitle}
        onChangeBenchmarkSourceTitle={setBenchmarkSourceTitle}
        benchmarkReferenceText={benchmarkReferenceText}
        onChangeBenchmarkReferenceText={setBenchmarkReferenceText}
        benchmarkFindings={analysis.benchmarkFindings}
        askMessages={analysis.askMessages}
        onAskPrism={(q) => void analysis.handleAskPrism(q)}
        isAskingPrism={analysis.isAskingPrism}
        onToggleOffline={handleToggleOffline}
      />

      <React.Suspense fallback={null}>
        <PrivacyReceiptDrawer
          isOpen={isPrivacyReceiptOpen}
          onClose={() => setIsPrivacyReceiptOpen(false)}
          activeRunId={analysis.activeRunId || vault.lastSavedSessionId}
          topology={analysis.topology}
          blueprint={analysis.blueprint}
          telemetry={analysis.telemetry}
          activeFileNames={activeFileNames}
          rawContentBytes={
            analysis.exportSnapshot?.rawContent
              ? new TextEncoder().encode(analysis.exportSnapshot.rawContent).length
              : 0
          }
          redactionMap={analysis.exportSnapshot?.redactionMap}
          benchmarkTopology={analysis.benchmarkTopology}
          diffTopology={vault.activeDiffTopology}
          onOpenLeakageSimulator={() => {
            setIsPrivacyReceiptOpen(false);
            setIsLeakageSimOpen(true);
          }}
        />

        <PrivacyLeakageSimulatorModal
          isOpen={isLeakageSimOpen}
          onClose={() => setIsLeakageSimOpen(false)}
          topology={analysis.topology}
          benchmarkTopology={analysis.benchmarkTopology}
          diffTopology={vault.activeDiffTopology}
          rawContent={analysis.exportSnapshot?.rawContent ?? ''}
          redactionMap={analysis.exportSnapshot?.redactionMap}
        />

        <SafeExportModal
          isOpen={isSafeExportOpen}
          onClose={() => {
            setIsSafeExportOpen(false);
            setExportTargetSession(null);
          }}
          activeRunId={
            exportTargetSession
              ? exportTargetSession.id
              : analysis.activeRunId || vault.lastSavedSessionId
          }
          isPipelineRunning={exportTargetSession ? false : analysis.isRunning}
          rawContent={
            exportTargetSession
              ? exportTargetSession.rawSnippet
              : analysis.exportSnapshot?.rawContent ?? ''
          }
          hydratedReport={
            exportTargetSession ? exportTargetSession.hydratedReport : analysis.hydratedReport
          }
          topology={exportTargetSession ? null : analysis.topology}
          documentTitle={
            exportTargetSession
              ? exportTargetSession.title
              : analysis.exportSnapshot?.documentTitle || files[0]?.name || 'prism-document'
          }
          redactionMap={
            exportTargetSession
              ? exportTargetSession.redactionMap
              : analysis.exportSnapshot?.redactionMap
          }
          benchmarkFindings={exportTargetSession ? [] : analysis.benchmarkFindings}
          metricDeltas={exportTargetSession ? [] : vault.metricDeltas}
        />

        <HistoryTimelineDrawer
          isOpen={isHistoryOpen}
          onClose={() => setIsHistoryOpen(false)}
          sessions={vault.vaultSessions}
          folders={vault.vaultFolders}
          onDeleteSession={vault.handleDeleteVaultSession}
          onClearAll={vault.handleClearAllVault}
          onCreateFolder={vault.handleCreateFolder}
          onRenameFolder={vault.handleRenameFolder}
          onDeleteFolder={vault.handleDeleteFolder}
          onMoveSessionToFolder={vault.handleMoveSessionToFolder}
          onCompareRuns={vault.handleCompareRuns}
          onCompareMultipleRuns={vault.handleCompareMultipleRuns}
          onCompareWithCurrent={vault.handleCompareWithCurrent}
          onExportSession={(session) => {
            setExportTargetSession(session);
            setIsHistoryOpen(false);
            setIsSafeExportOpen(true);
          }}
          canCompare={Boolean(
            analysis.hydratedReport || files.some((f) => f.content.trim().length > 0)
          )}
          activeComparedSessionId={vault.comparedSession?.id || null}
        />

        <MobileBlueprintDrawer
          isOpen={isDrawerOpen}
          onClose={() => setIsDrawerOpen(false)}
          cachedBlueprints={analysis.cachedBlueprints}
          onSelectBlueprint={(bp) => {
            analysis.setBlueprint(bp);
            showToast(`Loaded Blueprint: "${bp.goal.slice(0, 30)}..."`);
          }}
          onRefreshFromFirestore={analysis.refreshBlueprintsFromFirestore}
        />

        <InteractiveTutorialOverlay
          isOpen={isTutorialOpen}
          onClose={() => {
            markTutorialCompleted();
            setIsTutorialOpen(false);
          }}
          onComplete={() => {
            markTutorialCompleted();
            setIsTutorialOpen(false);
          }}
          onLoadDemoSample={handleLoadDemoSample}
        />
      </React.Suspense>
    </div>
  );
};

export default App;
