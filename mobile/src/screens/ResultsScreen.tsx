import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Cloud,
  Cpu,
  FileText,
  FlaskConical,
  ListChecks,
  MessageSquare,
  Scale,
  Share2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react-native';
import { PRISM_THEME } from '../constants/prismUi';
import type {
  AbstractTopology,
  ReasoningBlueprint,
  StageTelemetry,
} from '../types/prism';
import type { AskPrismMessage } from '../types/askPrism';
import type { BenchmarkFinding, BenchmarkTopology } from '../types/benchmark';
import type { LeakageSimulationReport } from '../types/leakageSim';
import type { PrivacyProofBundle } from '../types/privacyProof';
import type { ExportSnapshot } from '../hooks/usePrismAnalysis';
import { PrivacyReceiptSheet } from '../components/PrivacyReceiptSheet';
import { LeakageSimulatorModal } from '../components/LeakageSimulatorModal';
import { SafeExportSheet } from '../components/SafeExportSheet';
import { AskPrismSheet } from '../components/AskPrismSheet';

export interface ResultsScreenProps {
  isRunning: boolean;
  activeStageIndex: number;
  activeRunId: string | null;
  telemetry: StageTelemetry[] | null;
  topology: AbstractTopology | null;
  blueprint: ReasoningBlueprint | null;
  hydratedReport: string;
  exportSnapshot: ExportSnapshot | null;
  benchmarkTopology: BenchmarkTopology | null;
  benchmarkFindings: BenchmarkFinding[];
  privacyProof: PrivacyProofBundle | null;
  leakageReport: LeakageSimulationReport | null;
  askMessages: AskPrismMessage[];
  isAskingPrism: boolean;
  onAskPrism: (q: string) => Promise<void>;
  onNavigateToWorkspace: () => void;
}

interface IndicatorCardItem {
  id: string;
  label: string;
  valueDisplay: string;
  subtitle: string;
  badgeLabel: string;
  tone: 'emerald' | 'amber' | 'slate';
}

const themeRecord = PRISM_THEME as Record<string, unknown>;
const EMERALD =
  (typeof themeRecord.primary === 'string' && themeRecord.primary) ||
  (typeof themeRecord.emerald === 'string' && themeRecord.emerald) ||
  '#15803D';

const PIPELINE_STEPS: Array<{
  stageName: StageTelemetry['stageName'];
  title: string;
  fallbackSource: StageTelemetry['inferenceSource'];
}> = [
  { stageName: 'extract-topology', title: '1. Local Scrub', fallbackSource: 'ON_DEVICE' },
  { stageName: 'cloud-blueprint', title: '2. Cloud Topology • 0 B PII', fallbackSource: 'IN_CLOUD' },
  { stageName: 'hydrate-local', title: '3. Local Hydration', fallbackSource: 'ON_DEVICE' },
];

function getStandingTone(standing: string): 'emerald' | 'amber' | 'slate' {
  const lower = standing.toLowerCase();
  if (
    lower.includes('optimal') ||
    lower.includes('strong') ||
    lower.includes('healthy') ||
    lower.includes('above') ||
    lower.includes('good') ||
    lower.includes('normal')
  ) {
    return 'emerald';
  }
  if (
    lower.includes('risk') ||
    lower.includes('below') ||
    lower.includes('high') ||
    lower.includes('elevated') ||
    lower.includes('gap') ||
    lower.includes('watch') ||
    lower.includes('caution')
  ) {
    return 'amber';
  }
  return 'slate';
}

function cleanStepText(text: string): string {
  return text
    .replace(/\[[A-Za-z0-9_, -]+\]/g, '')
    .replace(/\bnode_\d+\b/gi, 'local record')
    .replace(/\b(?:Person|Organization|Company|Entity)_[A-Z0-9]+\b/g, 'local entity')
    .replace(/\*\*/g, '')
    .replace(/`+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export const ResultsScreen: React.FC<ResultsScreenProps> = ({
  isRunning,
  activeStageIndex,
  activeRunId,
  telemetry,
  topology,
  blueprint,
  hydratedReport,
  exportSnapshot,
  benchmarkTopology,
  benchmarkFindings,
  privacyProof,
  leakageReport,
  askMessages,
  isAskingPrism,
  onAskPrism,
  onNavigateToWorkspace,
}) => {
  const [completedStepIds, setCompletedStepIds] = useState<Record<string, boolean>>({});
  const [isReportExpanded, setIsReportExpanded] = useState(false);

  const [showPrivacyReceipt, setShowPrivacyReceipt] = useState(false);
  const [showLeakageModal, setShowLeakageModal] = useState(false);
  const [showBenchmarksModal, setShowBenchmarksModal] = useState(false);
  const [showAskPrism, setShowAskPrism] = useState(false);
  const [showSafeExport, setShowSafeExport] = useState(false);

  const indicators = useMemo<IndicatorCardItem[]>(() => {
    if (benchmarkFindings.length > 0) {
      return benchmarkFindings.map((finding, idx) => ({
        id: `${finding.ratioKey}-${idx}`,
        label: finding.label,
        valueDisplay: finding.observedDisplay,
        subtitle: `Target: ${finding.benchmarkDisplay}`,
        badgeLabel: finding.percentileOrStanding,
        tone: getStandingTone(finding.percentileOrStanding),
      }));
    }

    const items: IndicatorCardItem[] = [];
    if (topology) {
      for (const constraint of topology.constraints.slice(0, 6)) {
        items.push({
          id: `constraint-${items.length}`,
          label: 'Key Constraint',
          valueDisplay: cleanStepText(constraint),
          subtitle: 'Derived locally',
          badgeLabel: 'Verified',
          tone: 'slate',
        });
      }
      if (items.length === 0) {
        for (const entity of topology.entities.slice(0, 6)) {
          items.push({
            id: entity.id,
            label: entity.type,
            valueDisplay: entity.label,
            subtitle: `Abstract ID: ${entity.id}`,
            badgeLabel: '0 B PII',
            tone: 'emerald',
          });
        }
      }
    }
    return items;
  }, [benchmarkFindings, topology]);

  const planSteps = useMemo(() => {
    if (!blueprint?.steps) return [];
    return blueprint.steps.map((step, index) => ({
      id: step.id || `step-${index + 1}`,
      action: cleanStepText(step.action),
      output: cleanStepText(step.output),
    }));
  }, [blueprint]);

  const completedCount = useMemo(
    () => planSteps.filter((s) => completedStepIds[s.id]).length,
    [planSteps, completedStepIds]
  );

  const toggleStep = (id: string) => {
    setCompletedStepIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (!hydratedReport && !isRunning) {
    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyCard}>
          <View style={styles.emptyIconWrap}>
            <Sparkles size={28} color={EMERALD} />
          </View>
          <Text style={styles.emptyTitle}>No Analysis Results Yet</Text>
          <Text style={styles.emptyBody}>
            Run a private, zero-PII analysis on your local documents from the Workspace tab to view
            your pipeline trace, key indicators, and action plan here.
          </Text>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={onNavigateToWorkspace}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryButtonText}>Go to Workspace</Text>
            <ArrowRight size={16} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {isRunning && (
          <View style={styles.runningBanner}>
            <ActivityIndicator size="small" color={EMERALD} />
            <View style={styles.runningTextWrap}>
              <Text style={styles.runningTitle}>
                Running Stage {Math.min(activeStageIndex + 1, 3)} of 3…
              </Text>
              <Text style={styles.runningSubtitle}>
                {PIPELINE_STEPS[Math.min(activeStageIndex, 2)]?.title ?? 'Processing locally'}
              </Text>
            </View>
          </View>
        )}

        {/* 3-Step Hybrid Pipeline Trace */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <ShieldCheck size={18} color={EMERALD} />
            <Text style={styles.sectionTitle}>3-Step Hybrid Pipeline Trace</Text>
            {activeRunId ? (
              <Text style={styles.runIdBadge}>{activeRunId.slice(0, 8)}</Text>
            ) : null}
          </View>

          <View style={styles.traceList}>
            {PIPELINE_STEPS.map((meta, idx) => {
              const stage =
                telemetry?.find((t) => t.stageName === meta.stageName) ?? telemetry?.[idx];
              const source = stage?.inferenceSource ?? meta.fallbackSource;
              const isCloud = source === 'IN_CLOUD';
              const latency = stage ? `${stage.latencyMs} ms` : isRunning && activeStageIndex === idx ? 'Running…' : '—';
              const bytes = stage ? `${stage.bytesSentToCloud} B cloud` : '0 B cloud';

              return (
                <View key={meta.stageName} style={styles.traceRow}>
                  <View style={styles.traceLeft}>
                    <Text style={styles.traceTitle}>{meta.title}</Text>
                    <View style={styles.traceMetaRow}>
                      <View
                        style={[
                          styles.sourcePill,
                          isCloud ? styles.sourcePillCloud : styles.sourcePillLocal,
                        ]}
                      >
                        {isCloud ? (
                          <Cloud size={11} color="#1D4ED8" />
                        ) : (
                          <Cpu size={11} color={EMERALD} />
                        )}
                        <Text
                          style={[
                            styles.sourcePillText,
                            isCloud ? styles.sourceTextCloud : styles.sourceTextLocal,
                          ]}
                        >
                          {source}
                        </Text>
                      </View>
                      <Text style={styles.traceMetric}>{latency}</Text>
                      <Text style={styles.traceDot}>•</Text>
                      <Text style={styles.traceMetric}>{bytes}</Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* Action Pills Row */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.actionPillsRow}
        >
          <TouchableOpacity
            style={styles.actionPill}
            onPress={() => setShowPrivacyReceipt(true)}
            activeOpacity={0.8}
          >
            <ShieldCheck size={15} color={EMERALD} />
            <Text style={styles.actionPillText}>Privacy Receipt</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionPill}
            onPress={() => setShowLeakageModal(true)}
            activeOpacity={0.8}
          >
            <FlaskConical size={15} color="#0F172A" />
            <Text style={styles.actionPillText}>Leakage Simulator</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionPill}
            onPress={() => setShowBenchmarksModal(true)}
            activeOpacity={0.8}
          >
            <Scale size={15} color="#0F172A" />
            <Text style={styles.actionPillText}>
              Benchmarks{benchmarkFindings.length > 0 ? ` (${benchmarkFindings.length})` : ''}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionPill}
            onPress={() => setShowAskPrism(true)}
            activeOpacity={0.8}
          >
            <MessageSquare size={15} color={EMERALD} />
            <Text style={styles.actionPillText}>Ask PRISM</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionPill, styles.actionPillPrimary]}
            onPress={() => setShowSafeExport(true)}
            activeOpacity={0.8}
          >
            <Share2 size={15} color="#FFFFFF" />
            <Text style={[styles.actionPillText, styles.actionPillPrimaryText]}>Safe Export</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Key Indicators Grid */}
        {indicators.length > 0 && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Activity size={18} color={EMERALD} />
              <Text style={styles.sectionTitle}>Key Indicators</Text>
              <Text style={styles.countBadge}>{indicators.length}</Text>
            </View>

            <View style={styles.indicatorsGrid}>
              {indicators.map((item) => {
                const badgeStyle =
                  item.tone === 'emerald'
                    ? styles.badgeEmerald
                    : item.tone === 'amber'
                      ? styles.badgeAmber
                      : styles.badgeSlate;
                const badgeTextStyle =
                  item.tone === 'emerald'
                    ? styles.badgeTextEmerald
                    : item.tone === 'amber'
                      ? styles.badgeTextAmber
                      : styles.badgeTextSlate;

                return (
                  <View key={item.id} style={styles.indicatorCard}>
                    <View style={styles.indicatorTop}>
                      <Text style={styles.indicatorLabel} numberOfLines={1}>
                        {item.label}
                      </Text>
                      <View style={[styles.statusBadge, badgeStyle]}>
                        <Text style={[styles.statusBadgeText, badgeTextStyle]} numberOfLines={1}>
                          {item.badgeLabel}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.indicatorValue} numberOfLines={2}>
                      {item.valueDisplay}
                    </Text>
                    <Text style={styles.indicatorSubtitle} numberOfLines={1}>
                      {item.subtitle}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Actionable Focus Plan */}
        {planSteps.length > 0 && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <ListChecks size={18} color={EMERALD} />
              <Text style={styles.sectionTitle}>Actionable Focus Plan</Text>
              <Text style={styles.countBadge}>
                {completedCount}/{planSteps.length}
              </Text>
            </View>

            {blueprint?.goal ? (
              <Text style={styles.goalText}>{cleanStepText(blueprint.goal)}</Text>
            ) : null}

            <View style={styles.checklist}>
              {planSteps.map((step) => {
                const checked = Boolean(completedStepIds[step.id]);
                return (
                  <Pressable
                    key={step.id}
                    style={[styles.checkItem, checked && styles.checkItemDone]}
                    onPress={() => toggleStep(step.id)}
                  >
                    {checked ? (
                      <CheckCircle2 size={20} color={EMERALD} style={styles.checkIcon} />
                    ) : (
                      <Circle size={20} color="#94A3B8" style={styles.checkIcon} />
                    )}
                    <View style={styles.checkContent}>
                      <Text style={[styles.checkTitle, checked && styles.checkTitleDone]}>
                        {step.action}
                      </Text>
                      {step.output ? (
                        <Text style={styles.checkOutput}>Outcome: {step.output}</Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {/* Collapsible Full Report */}
        {hydratedReport ? (
          <View style={styles.sectionCard}>
            <TouchableOpacity
              style={styles.accordionHeader}
              onPress={() => setIsReportExpanded((prev) => !prev)}
              activeOpacity={0.75}
            >
              <View style={styles.accordionTitleRow}>
                <FileText size={18} color={EMERALD} />
                <Text style={styles.sectionTitle}>Full Report</Text>
              </View>
              {isReportExpanded ? (
                <ChevronUp size={20} color="#475569" />
              ) : (
                <ChevronDown size={20} color="#475569" />
              )}
            </TouchableOpacity>

            {isReportExpanded && (
              <View style={styles.reportBody}>
                <Text style={styles.reportText}>{hydratedReport}</Text>
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>

      {/* Benchmarks Modal */}
      <Modal
        visible={showBenchmarksModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowBenchmarksModal(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <View style={styles.modalTitleRow}>
              <Scale size={20} color={EMERALD} />
              <Text style={styles.modalTitle}>Benchmarks Comparison</Text>
            </View>
            <TouchableOpacity
              onPress={() => setShowBenchmarksModal(false)}
              style={styles.closeBtn}
            >
              <X size={20} color="#475569" />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.modalScroll}>
            {benchmarkTopology?.userProvidedSourceTitle ? (
              <View style={styles.sourceBanner}>
                <Text style={styles.sourceBannerLabel}>Reference Source</Text>
                <Text style={styles.sourceBannerValue}>
                  {benchmarkTopology.userProvidedSourceTitle}
                </Text>
              </View>
            ) : null}

            {benchmarkFindings.length === 0 ? (
              <View style={styles.emptyBenchmark}>
                <Text style={styles.emptyBenchmarkText}>
                  No benchmark findings available for this run yet. Add a reference benchmark in
                  Workspace or run a financial/health scenario to compare ratios.
                </Text>
              </View>
            ) : (
              benchmarkFindings.map((finding, idx) => {
                const tone = getStandingTone(finding.percentileOrStanding);
                const badgeStyle =
                  tone === 'emerald'
                    ? styles.badgeEmerald
                    : tone === 'amber'
                      ? styles.badgeAmber
                      : styles.badgeSlate;
                const badgeTextStyle =
                  tone === 'emerald'
                    ? styles.badgeTextEmerald
                    : tone === 'amber'
                      ? styles.badgeTextAmber
                      : styles.badgeTextSlate;

                return (
                  <View key={`${finding.ratioKey}-${idx}`} style={styles.benchmarkCard}>
                    <View style={styles.benchmarkHeader}>
                      <Text style={styles.benchmarkLabel}>{finding.label}</Text>
                      <View style={[styles.statusBadge, badgeStyle]}>
                        <Text style={[styles.statusBadgeText, badgeTextStyle]}>
                          {finding.percentileOrStanding}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.benchmarkMetricsRow}>
                      <View style={styles.benchmarkMetricCol}>
                        <Text style={styles.benchmarkMetricCaption}>Observed</Text>
                        <Text style={styles.benchmarkMetricVal}>{finding.observedDisplay}</Text>
                      </View>
                      <View style={styles.benchmarkMetricCol}>
                        <Text style={styles.benchmarkMetricCaption}>Benchmark</Text>
                        <Text style={styles.benchmarkMetricVal}>{finding.benchmarkDisplay}</Text>
                      </View>
                    </View>

                    <Text style={styles.benchmarkImpact}>{finding.localImpactSummary}</Text>
                    <Text style={styles.benchmarkCitation}>
                      Source: {finding.sourceCitation} ({finding.sourceType === 'USER_SUPPLIED' ? 'User-supplied' : 'Standard baseline'})
                    </Text>
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Worker 2C Modals & Sheets */}
      <PrivacyReceiptSheet
        visible={showPrivacyReceipt}
        onClose={() => setShowPrivacyReceipt(false)}
        proof={privacyProof}
        rawPreview={exportSnapshot?.rawContent}
        wirePreview={topology ? JSON.stringify(topology, null, 2) : undefined}
      />

      <LeakageSimulatorModal
        visible={showLeakageModal}
        onClose={() => setShowLeakageModal(false)}
        report={leakageReport}
      />

      <SafeExportSheet
        visible={showSafeExport}
        onClose={() => setShowSafeExport(false)}
        exportSnapshot={exportSnapshot}
        hydratedReport={hydratedReport}
        activeRunId={activeRunId}
      />

      <AskPrismSheet
        visible={showAskPrism}
        onClose={() => setShowAskPrism(false)}
        messages={askMessages}
        isAsking={isAskingPrism}
        onAsk={onAskPrism}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },
  emptyContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyBody: {
    fontSize: 14,
    lineHeight: 20,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 20,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: EMERALD,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  runningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  runningTextWrap: {
    flex: 1,
  },
  runningTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#065F46',
  },
  runningSubtitle: {
    fontSize: 12,
    color: '#047857',
    marginTop: 2,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
  },
  runIdBadge: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  countBadge: {
    fontSize: 12,
    fontWeight: '600',
    color: EMERALD,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  traceList: {
    gap: 8,
  },
  traceRow: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  traceLeft: {
    gap: 6,
  },
  traceTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  traceMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  sourcePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  sourcePillLocal: {
    backgroundColor: '#DCFCE7',
  },
  sourcePillCloud: {
    backgroundColor: '#DBEAFE',
  },
  sourcePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  sourceTextLocal: {
    color: '#166534',
  },
  sourceTextCloud: {
    color: '#1D4ED8',
  },
  traceMetric: {
    fontSize: 12,
    color: '#475569',
  },
  traceDot: {
    fontSize: 12,
    color: '#94A3B8',
  },
  actionPillsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  actionPillPrimary: {
    backgroundColor: EMERALD,
    borderColor: EMERALD,
  },
  actionPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  actionPillPrimaryText: {
    color: '#FFFFFF',
  },
  indicatorsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  indicatorCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  indicatorTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  indicatorLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    flex: 1,
  },
  statusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeEmerald: {
    backgroundColor: '#DCFCE7',
  },
  badgeAmber: {
    backgroundColor: '#FEF3C7',
  },
  badgeSlate: {
    backgroundColor: '#E2E8F0',
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  badgeTextEmerald: {
    color: '#166534',
  },
  badgeTextAmber: {
    color: '#92400E',
  },
  badgeTextSlate: {
    color: '#334155',
  },
  indicatorValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  indicatorSubtitle: {
    fontSize: 11,
    color: '#64748B',
  },
  goalText: {
    fontSize: 13,
    color: '#475569',
    marginBottom: 10,
    lineHeight: 18,
  },
  checklist: {
    gap: 8,
  },
  checkItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  checkItemDone: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  checkIcon: {
    marginTop: 1,
  },
  checkContent: {
    flex: 1,
    gap: 3,
  },
  checkTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: '#0F172A',
    lineHeight: 20,
  },
  checkTitleDone: {
    textDecorationLine: 'line-through',
    color: '#64748B',
  },
  checkOutput: {
    fontSize: 12,
    color: '#64748B',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  accordionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  reportBody: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  reportText: {
    fontSize: 14,
    lineHeight: 21,
    color: '#1E293B',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  modalScroll: {
    padding: 16,
    gap: 12,
  },
  sourceBanner: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  sourceBannerLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#047857',
    textTransform: 'uppercase',
  },
  sourceBannerValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#065F46',
    marginTop: 2,
  },
  emptyBenchmark: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyBenchmarkText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#475569',
    textAlign: 'center',
  },
  benchmarkCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  benchmarkHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  benchmarkLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
  },
  benchmarkMetricsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  benchmarkMetricCol: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 8,
  },
  benchmarkMetricCaption: {
    fontSize: 11,
    color: '#64748B',
  },
  benchmarkMetricVal: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  benchmarkImpact: {
    fontSize: 13,
    lineHeight: 18,
    color: '#334155',
  },
  benchmarkCitation: {
    fontSize: 11,
    color: '#64748B',
  },
});

export default ResultsScreen;
