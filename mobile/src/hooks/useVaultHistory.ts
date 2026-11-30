import React from 'react';
import type { ScenarioFile } from '../types/prism';
import type {
  VaultSession,
  VaultFolder,
  MetricDelta,
  DiffTopology,
} from '../types/longitudinal';
import {
  saveVaultSession,
  listVaultSessions,
  deleteVaultSession,
  clearVaultSessions,
  createVaultFolder,
  listVaultFolders,
  renameVaultFolder,
  deleteVaultFolder,
  moveSessionToFolder,
} from '../lib/storage/localHistoryVault';
import {
  extractMetricsFromReport,
  computeMetricDeltas,
  computeMultiRunMatrix,
  buildAnonymizedDiffTopology,
  type MultiRunMatrix,
} from '../lib/prism/diffEngine';

export interface ToastOptions {
  dotColor?: string;
  showReceiptLink?: boolean;
  durationMs?: number;
}

export interface PersistCompletedRunInput {
  title: string;
  domainTag: string;
  combinedRawContent: string;
  hydratedReport: string;
  redactionMap: Record<string, string>;
}

interface UseVaultHistoryOptions {
  files: ScenarioFile[];
  prompt: string;
  getHydratedReport: () => string;
  showToast: (msg: string, opts?: ToastOptions) => void;
  onCloseHistory: () => void;
  onExecuteWithDiff: (diffTopo: DiffTopology) => Promise<void>;
}

export function useVaultHistory({
  files,
  prompt,
  getHydratedReport,
  showToast,
  onCloseHistory,
  onExecuteWithDiff,
}: UseVaultHistoryOptions) {
  const [vaultSessions, setVaultSessions] = React.useState<VaultSession[]>([]);
  const [vaultFolders, setVaultFolders] = React.useState<VaultFolder[]>([]);
  const [selectedFolderId, setSelectedFolderId] = React.useState<string | null>(null);
  const [lastSavedSessionId, setLastSavedSessionId] = React.useState<string | null>(null);
  const [metricDeltas, setMetricDeltas] = React.useState<MetricDelta[]>([]);
  const [multiRunComparison, setMultiRunComparison] = React.useState<MultiRunMatrix | null>(null);
  const [comparedSession, setComparedSession] = React.useState<VaultSession | null>(null);
  const [comparisonLabel, setComparisonLabel] = React.useState<string | null>(null);
  const [activeDiffTopology, setActiveDiffTopology] = React.useState<DiffTopology | null>(null);

  // Load locally persisted SQLite longitudinal sessions & folders
  React.useEffect(() => {
    listVaultSessions()
      .then((sessions) => setVaultSessions(sessions))
      .catch(() => {});
    listVaultFolders()
      .then((folders) => setVaultFolders(folders))
      .catch(() => {});
  }, []);

  const clearComparison = () => {
    setComparedSession(null);
    setComparisonLabel(null);
    setMetricDeltas([]);
    setMultiRunComparison(null);
    setActiveDiffTopology(null);
  };

  const resetSessionVaultState = () => {
    setSelectedFolderId(null);
    setLastSavedSessionId(null);
    clearComparison();
  };

  const persistCompletedRun = ({
    title,
    domainTag,
    combinedRawContent,
    hydratedReport: cleanReport,
    redactionMap,
  }: PersistCompletedRunInput) => {
    const extractedMetrics = extractMetricsFromReport(cleanReport, combinedRawContent);
    const newSession: VaultSession = {
      id: `session_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      title,
      domainTag,
      folderId: selectedFolderId,
      metrics: extractedMetrics,
      rawSnippet: combinedRawContent.slice(0, 180),
      hydratedReport: cleanReport,
      redactionMap,
    };
    setLastSavedSessionId(newSession.id);
    void saveVaultSession(newSession)
      .then(() => listVaultSessions())
      .then((updated) => setVaultSessions(updated))
      .catch(() => {});
  };

  const handleCreateFolder = async (name: string, color?: string) => {
    const folder = await createVaultFolder(name, color);
    const updated = await listVaultFolders();
    setVaultFolders(updated);
    showToast(`Created folder "${folder.name}"`);
  };

  const handleRenameFolder = async (id: string, name: string) => {
    await renameVaultFolder(id, name);
    const updated = await listVaultFolders();
    setVaultFolders(updated);
  };

  const handleDeleteFolder = async (id: string) => {
    await deleteVaultFolder(id);
    const [updatedFolders, updatedSessions] = await Promise.all([
      listVaultFolders(),
      listVaultSessions(),
    ]);
    setVaultFolders(updatedFolders);
    setVaultSessions(updatedSessions);
    if (selectedFolderId === id) {
      setSelectedFolderId(null);
    }
    showToast('Deleted folder (saved runs moved to Unfiled)');
  };

  const handleMoveSessionToFolder = async (sessionId: string, folderId: string | null) => {
    await moveSessionToFolder(sessionId, folderId);
    const updated = await listVaultSessions();
    setVaultSessions(updated);
    if (lastSavedSessionId === sessionId) {
      setSelectedFolderId(folderId);
    }
  };

  const handleAssignCurrentSessionFolder = (folderId: string | null) => {
    setSelectedFolderId(folderId);
    if (lastSavedSessionId) {
      void handleMoveSessionToFolder(lastSavedSessionId, folderId).then(() => {
        const folderName = vaultFolders.find((f) => f.id === folderId)?.name || 'Unfiled';
        showToast(`Saved run to "${folderName}"`);
      });
    }
  };

  const handleDeleteVaultSession = (id: string) => {
    void deleteVaultSession(id)
      .then(() => listVaultSessions())
      .then((updated) => setVaultSessions(updated))
      .catch(() => {});
    if (comparedSession?.id === id) {
      clearComparison();
    }
    if (lastSavedSessionId === id) {
      setLastSavedSessionId(null);
    }
  };

  const handleClearAllVault = () => {
    void clearVaultSessions()
      .then(() => setVaultSessions([]))
      .catch(() => {});
    clearComparison();
    setLastSavedSessionId(null);
    showToast('Cleared all local SQLite vault history');
  };

  const handleCompareRuns = async (baselineSession: VaultSession, targetSession: VaultSession) => {
    const deltas = computeMetricDeltas(baselineSession.metrics, targetSession.metrics);
    const diffTopo = buildAnonymizedDiffTopology(
      deltas,
      `Comparing ${baselineSession.timestamp.slice(0, 10)} vs ${targetSession.timestamp.slice(0, 10)}`
    );

    setMultiRunComparison(null);
    setComparedSession(targetSession);
    setComparisonLabel(`${baselineSession.title} → ${targetSession.title}`);
    setMetricDeltas(deltas);
    setActiveDiffTopology(diffTopo);
    onCloseHistory();

    if (deltas.length > 0 && prompt.trim()) {
      showToast(
        `Computed ${deltas.length} metric delta(s) (${baselineSession.title} → ${targetSession.title}). Adapting blueprint...`
      );
      await onExecuteWithDiff(diffTopo);
    } else {
      showToast(
        `Compared "${baselineSession.title}" → "${targetSession.title}" (${deltas.length} delta${deltas.length === 1 ? '' : 's'})`
      );
    }
  };

  const handleCompareMultipleRuns = async (selectedSessions: VaultSession[]) => {
    if (selectedSessions.length < 2) return;
    if (selectedSessions.length === 2) {
      await handleCompareRuns(selectedSessions[0]!, selectedSessions[1]!);
      return;
    }

    const matrix = computeMultiRunMatrix(selectedSessions);
    const first = matrix.runs[0]!;
    const last = matrix.runs[matrix.runs.length - 1]!;
    const diffTopo = buildAnonymizedDiffTopology(
      matrix.netDeltas,
      `Multi-run trajectory across ${matrix.runs.length} runs (${first.timestamp.slice(0, 10)} → ${last.timestamp.slice(0, 10)})`
    );

    setMultiRunComparison(matrix);
    setComparedSession(selectedSessions[selectedSessions.length - 1] ?? null);
    setComparisonLabel(`${matrix.runs.length} Runs (${first.title} → ${last.title})`);
    setMetricDeltas(matrix.netDeltas);
    setActiveDiffTopology(diffTopo);
    onCloseHistory();

    if (matrix.netDeltas.length > 0 && prompt.trim()) {
      showToast(
        `Computed ${matrix.runs.length}-run trajectory (${matrix.netDeltas.length} net delta(s)). Adapting blueprint...`
      );
      await onExecuteWithDiff(diffTopo);
    } else {
      showToast(
        `Compared ${matrix.runs.length} runs (${matrix.rows.length} shared metric${matrix.rows.length === 1 ? '' : 's'})`
      );
    }
  };

  const handleCompareWithCurrent = async (pastSession: VaultSession) => {
    const combinedRawContent = files
      .filter((f) => f.content && f.content.trim().length > 0)
      .map((f) => (files.length > 1 ? `=== FILE: ${f.name} ===\n${f.content.trim()}` : f.content.trim()))
      .join('\n\n');

    const currentMetrics = extractMetricsFromReport(getHydratedReport(), combinedRawContent);
    const deltas = computeMetricDeltas(pastSession.metrics, currentMetrics);
    const diffTopo = buildAnonymizedDiffTopology(
      deltas,
      `Comparing ${pastSession.timestamp.slice(0, 10)} vs current`
    );

    setComparedSession(pastSession);
    setComparisonLabel(pastSession.title);
    setMetricDeltas(deltas);
    setActiveDiffTopology(diffTopo);
    onCloseHistory();

    if (deltas.length > 0 && prompt.trim()) {
      showToast(`Computed ${deltas.length} longitudinal metric delta(s). Adapting blueprint...`);
      await onExecuteWithDiff(diffTopo);
    } else {
      showToast(`Compared against "${pastSession.title}"`);
    }
  };

  return {
    vaultSessions,
    vaultFolders,
    selectedFolderId,
    lastSavedSessionId,
    comparedSession,
    comparisonLabel,
    metricDeltas,
    multiRunComparison,
    activeDiffTopology,
    handleCreateFolder,
    handleRenameFolder,
    handleDeleteFolder,
    handleMoveSessionToFolder,
    handleAssignCurrentSessionFolder,
    handleCompareRuns,
    handleCompareMultipleRuns,
    handleCompareWithCurrent,
    handleDeleteVaultSession,
    handleClearAllVault,
    clearComparison,
    resetSessionVaultState,
    persistCompletedRun,
  };
}
