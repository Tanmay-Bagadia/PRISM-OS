import React from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import {
  FileText,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
  Upload,
  WifiOff,
  X,
  Cpu,
  Zap,
} from 'lucide-react-native';
import {
  PRISM_THEME,
  SAMPLE_BRIEFS,
  type ExecutionModeOption,
  type SampleBrief,
} from '../constants/prismUi';
import type { ScenarioFile } from '../types/prism';

export interface WorkspaceScreenProps {
  files: ScenarioFile[];
  onAddFile: (file: ScenarioFile) => void;
  onRemoveFile: (id: string) => void;
  pastedText: string;
  onChangePastedText: (text: string) => void;
  prompt: string;
  onChangePrompt: (text: string) => void;
  executionMode: ExecutionModeOption;
  onChangeExecutionMode: (mode: ExecutionModeOption) => void;
  isRunning: boolean;
  activeStageIndex: number;
  onAnalyze: () => Promise<void>;
  onSelectSample: (sample: SampleBrief) => void;
}

const EXECUTION_MODES: Array<{
  id: ExecutionModeOption;
  label: string;
  description: string;
  icon: 'lock' | 'cpu' | 'zap' | 'wifiOff';
}> = [
  {
    id: 'local',
    label: 'Local Only',
    description: '100% on-device processing. 0 bytes ever leave your phone.',
    icon: 'lock',
  },
  {
    id: 'hybrid',
    label: 'Smart Hybrid',
    description: 'Strips PII locally, sends only abstract graph for reasoning.',
    icon: 'cpu',
  },
  {
    id: 'deep',
    label: 'Deep Analysis',
    description: 'Uses Frontier cloud blueprint on anonymized topology.',
    icon: 'zap',
  },
  {
    id: 'offline',
    label: 'Offline Mode',
    description: 'Zero-network fallback using cached blueprints on device.',
    icon: 'wifiOff',
  },
];

const STAGE_PROGRESS_LABELS = [
  'Stage 1/3: Sanitizing raw data on device...',
  'Stage 2/3: Generating reasoning blueprint...',
  'Stage 3/3: Re-hydrating private report locally...',
];

function inferCategoryFromName(name: string): ScenarioFile['category'] {
  const lower = name.toLowerCase();
  if (lower.includes('lab') || lower.includes('health') || lower.includes('patient') || lower.includes('rx')) {
    return 'health';
  }
  if (lower.includes('msa') || lower.includes('contract') || lower.includes('legal') || lower.includes('nda')) {
    return 'legal';
  }
  return 'finance';
}

function renderModeIcon(icon: 'lock' | 'cpu' | 'zap' | 'wifiOff', active: boolean) {
  const color = active ? PRISM_THEME.emerald : PRISM_THEME.slate600;
  const size = 15;
  switch (icon) {
    case 'lock':
      return <Lock size={size} color={color} />;
    case 'cpu':
      return <Cpu size={size} color={color} />;
    case 'zap':
      return <Zap size={size} color={color} />;
    case 'wifiOff':
      return <WifiOff size={size} color={color} />;
  }
}

export function WorkspaceScreen({
  files,
  onAddFile,
  onRemoveFile,
  pastedText,
  onChangePastedText,
  prompt,
  onChangePrompt,
  executionMode,
  onChangeExecutionMode,
  isRunning,
  activeStageIndex,
  onAnalyze,
  onSelectSample,
}: WorkspaceScreenProps) {
  const [pickingFile, setPickingFile] = React.useState(false);

  const handlePickDocument = async () => {
    if (pickingFile || isRunning) return;
    setPickingFile(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'text/plain',
          'text/markdown',
          'text/csv',
          'application/json',
          'application/pdf',
          '*/*',
        ],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      const fileName = asset.name || `document_${Date.now()}.txt`;
      let content = '';

      const isPdf =
        fileName.toLowerCase().endsWith('.pdf') ||
        asset.mimeType === 'application/pdf';

      if (isPdf) {
        content = `[PDF Attached: ${fileName}, ${asset.size ?? 0} bytes] Ready for local text extraction.`;
      } else {
        try {
          content = await FileSystem.readAsStringAsync(asset.uri, {
            encoding: FileSystem.EncodingType.UTF8,
          });
        } catch {
          try {
            const response = await fetch(asset.uri);
            content = await response.text();
          } catch {
            content = `[Local File: ${fileName}] Content queued on device.`;
          }
        }
      }

      onAddFile({
        id: `doc-${Date.now()}`,
        name: fileName,
        description: `${Math.max(1, Math.round((asset.size ?? content.length) / 1024))} KB local file`,
        content: content || `[Empty file: ${fileName}]`,
        category: inferCategoryFromName(fileName),
      });
    } catch {
      Alert.alert(
        'File Picker Unavailable',
        'Could not open the document picker on this device. You can paste your text directly below.'
      );
    } finally {
      setPickingFile(false);
    }
  };

  const hasInput = files.length > 0 || pastedText.trim().length > 0;
  const stageLabel =
    STAGE_PROGRESS_LABELS[Math.min(activeStageIndex, STAGE_PROGRESS_LABELS.length - 1)];

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        keyboardShouldPersistTaps="handled"
      >
        {/* Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroBadgeRow}>
            <View style={styles.heroBadge}>
              <ShieldCheck size={14} color={PRISM_THEME.emerald} />
              <Text style={styles.heroBadgeText}>ZERO-TRUST ON-DEVICE</Text>
            </View>
            <Text style={styles.heroMetaText}>0B Raw PII Egress</Text>
          </View>
          <Text style={styles.heroTitle}>Private AI Workspace</Text>
          <Text style={styles.heroSubtitle}>
            Raw data stays on your device. Only anonymized structure is used for reasoning.
          </Text>
        </View>

        {/* One-Click Sample Briefs */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Sparkles size={15} color={PRISM_THEME.emerald} />
            <Text style={styles.sectionLabel}>Try a Sample Brief</Text>
          </View>
          <View style={styles.sampleRow}>
            {SAMPLE_BRIEFS.map((sample) => (
              <TouchableOpacity
                key={sample.id}
                style={styles.samplePill}
                activeOpacity={0.75}
                disabled={isRunning}
                onPress={() => onSelectSample(sample)}
              >
                <Text style={styles.samplePillBadge}>{sample.badge}</Text>
                <Text style={styles.samplePillTitle} numberOfLines={1}>
                  {sample.title}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Documents & Paste Input */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>1. Source Documents or Notes</Text>
            <TouchableOpacity
              style={styles.pickButton}
              activeOpacity={0.8}
              disabled={pickingFile || isRunning}
              onPress={handlePickDocument}
            >
              <Upload size={14} color={PRISM_THEME.emerald} />
              <Text style={styles.pickButtonText}>
                {pickingFile ? 'Opening...' : 'Pick File'}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.helperText}>
            Supports .txt, .md, .csv, .json, .log, and .pdf — processed strictly on your device.
          </Text>

          {files.length > 0 && (
            <View style={styles.chipsWrap}>
              {files.map((file) => (
                <View key={file.id} style={styles.fileChip}>
                  <FileText size={13} color={PRISM_THEME.emerald} />
                  <Text style={styles.fileChipText} numberOfLines={1}>
                    {file.name}
                  </Text>
                  <Pressable
                    hitSlop={8}
                    onPress={() => onRemoveFile(file.id)}
                    disabled={isRunning}
                  >
                    <X size={14} color={PRISM_THEME.slate600} />
                  </Pressable>
                </View>
              ))}
            </View>
          )}

          <TextInput
            style={styles.pasteInput}
            multiline
            numberOfLines={5}
            textAlignVertical="top"
            placeholder="Or paste confidential notes, lab results, financial figures, or contract clauses here..."
            placeholderTextColor={PRISM_THEME.slate400}
            value={pastedText}
            onChangeText={onChangePastedText}
            editable={!isRunning}
          />
        </View>

        {/* Analysis Goal */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>2. Analysis Goal</Text>
          <TextInput
            style={styles.promptInput}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            placeholder="What would you like PRISM-OS to check or summarize?"
            placeholderTextColor={PRISM_THEME.slate400}
            value={prompt}
            onChangeText={onChangePrompt}
            editable={!isRunning}
          />
        </View>

        {/* Execution Mode Selector */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>3. Privacy & Execution Mode</Text>
          <View style={styles.modeGrid}>
            {EXECUTION_MODES.map((mode) => {
              const active = executionMode === mode.id;
              return (
                <TouchableOpacity
                  key={mode.id}
                  style={[styles.modeOption, active && styles.modeOptionActive]}
                  activeOpacity={0.8}
                  disabled={isRunning}
                  onPress={() => onChangeExecutionMode(mode.id)}
                >
                  <View style={styles.modeHeader}>
                    {renderModeIcon(mode.icon, active)}
                    <Text style={[styles.modeLabel, active && styles.modeLabelActive]}>
                      {mode.label}
                    </Text>
                  </View>
                  <Text style={styles.modeDesc}>{mode.description}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Primary CTA */}
        <TouchableOpacity
          style={[
            styles.analyzeButton,
            (!hasInput || isRunning) && styles.analyzeButtonDisabled,
          ]}
          activeOpacity={0.85}
          disabled={!hasInput || isRunning}
          onPress={onAnalyze}
        >
          {isRunning ? (
            <View style={styles.analyzeRunningRow}>
              <ActivityIndicator size="small" color="#FFFFFF" />
              <Text style={styles.analyzeButtonText}>{stageLabel}</Text>
            </View>
          ) : (
            <View style={styles.analyzeRunningRow}>
              <Play size={17} color="#FFFFFF" fill="#FFFFFF" />
              <Text style={styles.analyzeButtonText}>Analyze Privately</Text>
            </View>
          )}
        </TouchableOpacity>

        {!hasInput && (
          <Text style={styles.footerHint}>
            Pick a file, paste text, or tap a sample brief above to begin.
          </Text>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: PRISM_THEME.bg,
  },
  container: {
    flex: 1,
    backgroundColor: PRISM_THEME.bg,
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 36,
    gap: 14,
  },
  heroCard: {
    backgroundColor: PRISM_THEME.emeraldTint,
    borderColor: PRISM_THEME.emeraldLight,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
  },
  heroBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: PRISM_THEME.emeraldLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: PRISM_THEME.emerald,
    letterSpacing: 0.4,
  },
  heroMetaText: {
    fontSize: 11,
    fontWeight: '600',
    color: PRISM_THEME.emerald,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: PRISM_THEME.slate900,
    marginBottom: 4,
  },
  heroSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: PRISM_THEME.slate700,
  },
  section: {
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: PRISM_THEME.slate700,
  },
  sampleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  samplePill: {
    backgroundColor: PRISM_THEME.card,
    borderColor: PRISM_THEME.slate200,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
    minWidth: '30%',
    flexGrow: 1,
  },
  samplePillBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: PRISM_THEME.emerald,
    marginBottom: 2,
  },
  samplePillTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: PRISM_THEME.slate900,
  },
  card: {
    backgroundColor: PRISM_THEME.card,
    borderColor: PRISM_THEME.slate200,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: PRISM_THEME.slate900,
  },
  helperText: {
    fontSize: 12,
    color: PRISM_THEME.slate600,
    lineHeight: 17,
  },
  pickButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: PRISM_THEME.emeraldTint,
    borderColor: PRISM_THEME.emeraldLight,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  pickButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: PRISM_THEME.emerald,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: PRISM_THEME.slate100,
    borderColor: PRISM_THEME.slate200,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: '100%',
  },
  fileChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: PRISM_THEME.slate700,
    maxWidth: 200,
  },
  pasteInput: {
    backgroundColor: PRISM_THEME.bg,
    borderColor: PRISM_THEME.slate200,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    fontSize: 13,
    color: PRISM_THEME.slate900,
    minHeight: 104,
  },
  promptInput: {
    backgroundColor: PRISM_THEME.bg,
    borderColor: PRISM_THEME.slate200,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    fontSize: 13,
    color: PRISM_THEME.slate900,
    minHeight: 72,
  },
  modeGrid: {
    gap: 8,
  },
  modeOption: {
    borderWidth: 1,
    borderColor: PRISM_THEME.slate200,
    backgroundColor: PRISM_THEME.bg,
    borderRadius: 10,
    padding: 10,
    gap: 3,
  },
  modeOptionActive: {
    borderColor: PRISM_THEME.emerald,
    backgroundColor: PRISM_THEME.emeraldTint,
  },
  modeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modeLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: PRISM_THEME.slate900,
  },
  modeLabelActive: {
    color: PRISM_THEME.emerald,
  },
  modeDesc: {
    fontSize: 12,
    color: PRISM_THEME.slate600,
    lineHeight: 16,
  },
  analyzeButton: {
    backgroundColor: PRISM_THEME.emerald,
    borderRadius: 12,
    paddingVertical: 15,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  analyzeButtonDisabled: {
    opacity: 0.55,
  },
  analyzeRunningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  analyzeButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  footerHint: {
    textAlign: 'center',
    fontSize: 12,
    color: PRISM_THEME.slate400,
  },
});

export default WorkspaceScreen;
