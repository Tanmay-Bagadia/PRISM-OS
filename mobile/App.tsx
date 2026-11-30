import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Archive, FileSearch, ShieldCheck } from 'lucide-react-native';
import { WorkspaceScreen } from './src/screens/WorkspaceScreen';
import { ResultsScreen } from './src/screens/ResultsScreen';
import { VaultScreen } from './src/screens/VaultScreen';
import {
  PRISM_THEME,
  postureFromExecutionMode,
  type ExecutionModeOption,
  type SampleBrief,
} from './src/constants/prismUi';
import type { DeviceContext, ScenarioFile } from './src/types/prism';
import type { PrivacyProofBundle } from './src/types/privacyProof';
import type { LeakageSimulationReport } from './src/types/leakageSim';
import { usePrismAnalysis } from './src/hooks/usePrismAnalysis';
import { useVaultHistory, type ToastOptions } from './src/hooks/useVaultHistory';
import { buildPrivacyProof } from './src/lib/prism/privacyProof';
import { simulatePrivacyLeakage } from './src/lib/prism/leakageSimulator';

export type RootTabParamList = {
  Workspace: undefined;
  Results: undefined;
  Vault: undefined;
};

const Tab = createBottomTabNavigator<RootTabParamList>();
export const navigationRef = createNavigationContainerRef<RootTabParamList>();

export default function App() {
  const [files, setFiles] = React.useState<ScenarioFile[]>([]);
  const [pastedText, setPastedText] = React.useState('');
  const [prompt, setPrompt] = React.useState('');
  const [executionMode, setExecutionMode] = React.useState<ExecutionModeOption>('hybrid');

  const [toast, setToast] = React.useState<{
    message: string;
    dotColor: string;
  } | null>(null);
  const toastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = React.useCallback((msg: string, opts?: ToastOptions) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({
      message: msg,
      dotColor: opts?.dotColor ?? PRISM_THEME.emeraldBright,
    });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, opts?.durationMs ?? 3200);
  }, []);

  React.useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const effectiveFiles = React.useMemo<ScenarioFile[]>(() => {
    const trimmed = pastedText.trim();
    if (!trimmed) return files;
    return [
      ...files,
      {
        id: 'pasted-input',
        name: 'Pasted_Notes.txt',
        description: 'Pasted workspace text',
        content: trimmed,
        category: files[0]?.category ?? 'finance',
      },
    ];
  }, [files, pastedText]);

  const hydratedReportRef = React.useRef('');
  const executePipelineRef = React.useRef<
    ((overrideDevice?: DeviceContext, overridePrompt?: string) => Promise<void>) | null
  >(null);
  const [selectedFolderId, setSelectedFolderId] = React.useState<string | null>(null);
  const [privacyProof, setPrivacyProof] = React.useState<PrivacyProofBundle | null>(null);

  const vault = useVaultHistory({
    files: effectiveFiles,
    prompt,
    getHydratedReport: () => hydratedReportRef.current,
    showToast,
    onCloseHistory: () => {
      if (navigationRef.isReady()) {
        navigationRef.navigate('Results');
      }
    },
    onExecuteWithDiff: async () => {
      if (executePipelineRef.current) {
        await executePipelineRef.current(undefined, prompt);
      }
    },
  });

  const analysis = usePrismAnalysis({
    files: effectiveFiles,
    posture: postureFromExecutionMode(executionMode),
    prompt,
    setPrompt,
    activeDiffTopology: vault.activeDiffTopology,
    benchmarkSourceTitle: '',
    benchmarkReferenceText: '',
    showToast,
    onPersistCompletedRun: vault.persistCompletedRun,
  });

  hydratedReportRef.current = analysis.hydratedReport;
  executePipelineRef.current = analysis.executePipeline;

  React.useEffect(() => {
    let cancelled = false;
    if (!analysis.telemetry && !analysis.topology && !analysis.blueprint) {
      setPrivacyProof(null);
      return;
    }
    buildPrivacyProof({
      runId: analysis.activeRunId,
      topology: analysis.topology,
      blueprint: analysis.blueprint,
      telemetry: analysis.telemetry,
      activeFileNames: effectiveFiles.map((f) => f.name),
      rawContentBytes: analysis.exportSnapshot?.rawContent.length ?? 0,
      redactionMap: analysis.exportSnapshot?.redactionMap,
      benchmarkTopology: analysis.benchmarkTopology,
      diffTopology: vault.activeDiffTopology,
    })
      .then((bundle) => {
        if (!cancelled) setPrivacyProof(bundle);
      })
      .catch(() => {
        if (!cancelled) setPrivacyProof(null);
      });
    return () => {
      cancelled = true;
    };
  }, [
    analysis.activeRunId,
    analysis.topology,
    analysis.blueprint,
    analysis.telemetry,
    analysis.exportSnapshot,
    analysis.benchmarkTopology,
    vault.activeDiffTopology,
    effectiveFiles,
  ]);

  const leakageReport = React.useMemo<LeakageSimulationReport | null>(() => {
    if (!analysis.topology && !analysis.benchmarkTopology && !vault.activeDiffTopology) {
      return null;
    }
    return simulatePrivacyLeakage({
      topology: analysis.topology,
      benchmarkTopology: analysis.benchmarkTopology,
      diffTopology: vault.activeDiffTopology,
      rawContent: analysis.exportSnapshot?.rawContent,
      redactionMap: analysis.exportSnapshot?.redactionMap,
    });
  }, [
    analysis.topology,
    analysis.benchmarkTopology,
    vault.activeDiffTopology,
    analysis.exportSnapshot,
  ]);

  const handleAddFile = React.useCallback((file: ScenarioFile) => {
    setFiles((prev) => [...prev, file]);
  }, []);

  const handleRemoveFile = React.useCallback((id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const handleSelectSample = React.useCallback(
    (sample: SampleBrief) => {
      setFiles([sample.file]);
      setPastedText('');
      setPrompt(sample.prompt);
      showToast(`Loaded "${sample.title}" sample`);
    },
    [showToast]
  );

  const handleAnalyze = React.useCallback(async () => {
    const overrideDevice: DeviceContext | undefined =
      executionMode === 'offline'
        ? { ...analysis.device, online: false }
        : !analysis.device.online
          ? { ...analysis.device, online: true }
          : undefined;
    await analysis.executePipeline(overrideDevice, prompt);
    if (navigationRef.isReady()) {
      navigationRef.navigate('Results');
    }
  }, [analysis, prompt, executionMode]);

  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        <NavigationContainer ref={navigationRef}>
          <Tab.Navigator
            screenOptions={{
              tabBarActiveTintColor: '#15803D',
              tabBarInactiveTintColor: '#64748B',
              tabBarStyle: styles.tabBar,
              tabBarLabelStyle: styles.tabLabel,
              headerStyle: styles.header,
              headerTitleStyle: styles.headerTitle,
              headerShadowVisible: false,
            }}
          >
            <Tab.Screen
              name="Workspace"
              options={{
                title: 'PRISM-OS',
                tabBarLabel: 'Workspace',
                tabBarIcon: ({ color, size }) => (
                  <ShieldCheck size={size} color={color} />
                ),
              }}
            >
              {() => (
                <WorkspaceScreen
                  files={files}
                  onAddFile={handleAddFile}
                  onRemoveFile={handleRemoveFile}
                  pastedText={pastedText}
                  onChangePastedText={setPastedText}
                  prompt={prompt}
                  onChangePrompt={setPrompt}
                  executionMode={executionMode}
                  onChangeExecutionMode={setExecutionMode}
                  isRunning={analysis.isRunning}
                  activeStageIndex={analysis.activeStageIndex}
                  onAnalyze={handleAnalyze}
                  onSelectSample={handleSelectSample}
                />
              )}
            </Tab.Screen>

            <Tab.Screen
              name="Results"
              options={{
                title: 'Analysis Results',
                tabBarLabel: 'Results',
                tabBarIcon: ({ color, size }) => (
                  <FileSearch size={size} color={color} />
                ),
              }}
            >
              {() => (
                <ResultsScreen
                  isRunning={analysis.isRunning}
                  activeStageIndex={analysis.activeStageIndex}
                  activeRunId={analysis.activeRunId}
                  telemetry={analysis.telemetry}
                  topology={analysis.topology}
                  blueprint={analysis.blueprint}
                  hydratedReport={analysis.hydratedReport}
                  exportSnapshot={analysis.exportSnapshot}
                  benchmarkTopology={analysis.benchmarkTopology}
                  benchmarkFindings={analysis.benchmarkFindings}
                  privacyProof={privacyProof}
                  leakageReport={leakageReport}
                  askMessages={analysis.askMessages}
                  isAskingPrism={analysis.isAskingPrism}
                  onAskPrism={analysis.handleAskPrism}
                  onNavigateToWorkspace={() => {
                    if (navigationRef.isReady()) {
                      navigationRef.navigate('Workspace');
                    }
                  }}
                />
              )}
            </Tab.Screen>

            <Tab.Screen
              name="Vault"
              options={{
                title: 'Local Vault',
                tabBarLabel: 'Vault',
                tabBarIcon: ({ color, size }) => (
                  <Archive size={size} color={color} />
                ),
              }}
            >
              {() => (
                <VaultScreen
                  vaultSessions={vault.vaultSessions}
                  vaultFolders={vault.vaultFolders}
                  selectedFolderId={selectedFolderId}
                  onSelectFolder={setSelectedFolderId}
                  onCreateFolder={vault.handleCreateFolder}
                  onRenameFolder={vault.handleRenameFolder}
                  onDeleteFolder={vault.handleDeleteFolder}
                  onDeleteSession={async (id) => {
                    vault.handleDeleteVaultSession(id);
                  }}
                  multiRunComparison={vault.multiRunComparison}
                  comparisonLabel={vault.comparisonLabel}
                  onCompareMultipleRuns={vault.handleCompareMultipleRuns}
                  onClearComparison={vault.clearComparison}
                />
              )}
            </Tab.Screen>
          </Tab.Navigator>
        </NavigationContainer>

        {toast && (
          <View pointerEvents="none" style={styles.toastWrap}>
            <View style={styles.toastBanner}>
              <View style={[styles.toastDot, { backgroundColor: toast.dotColor }]} />
              <Text style={styles.toastText} numberOfLines={2}>
                {toast.message}
              </Text>
            </View>
          </View>
        )}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: PRISM_THEME.bg,
  },
  header: {
    backgroundColor: PRISM_THEME.card,
    borderBottomWidth: 1,
    borderBottomColor: PRISM_THEME.slate200,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: PRISM_THEME.slate900,
  },
  tabBar: {
    backgroundColor: PRISM_THEME.card,
    borderTopColor: PRISM_THEME.slate200,
    borderTopWidth: 1,
    paddingTop: 4,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  toastWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 84,
    alignItems: 'center',
  },
  toastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: PRISM_THEME.slate900,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    maxWidth: '100%',
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  toastDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  },
});
