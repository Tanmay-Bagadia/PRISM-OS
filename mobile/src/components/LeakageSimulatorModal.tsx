import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import {
  PRISM_THEME,
  type LeakageRiskLevel,
  type LeakageSimulationReport,
} from '../ui-mocks/mockHooks';

export interface LeakageSimulatorModalProps {
  visible: boolean;
  onClose: () => void;
  report: LeakageSimulationReport | null;
}

const THEME = {
  emerald: '#15803D',
  emeraldBg: '#DCFCE7',
  emeraldBorder: '#86EFAC',
  bg: '#F8FAFC',
  card: '#FFFFFF',
  border: '#E2E8F0',
  text: '#0F172A',
  muted: '#475569',
  subtle: '#64748B',
  amber: '#B45309',
  amberBg: '#FEF3C7',
  amberBorder: '#FCD34D',
  red: '#B91C1C',
  redBg: '#FEE2E2',
  redBorder: '#FCA5A5',
  ...PRISM_THEME,
};

function getRiskVisuals(risk: LeakageRiskLevel) {
  switch (risk) {
    case 'LOW':
      return {
        bg: THEME.emeraldBg,
        border: THEME.emeraldBorder,
        fg: THEME.emerald,
        label: 'LOW RISK',
      };
    case 'MODERATE':
      return {
        bg: THEME.amberBg,
        border: THEME.amberBorder,
        fg: THEME.amber,
        label: 'MODERATE RISK',
      };
    case 'HIGH':
      return {
        bg: THEME.redBg,
        border: THEME.redBorder,
        fg: THEME.red,
        label: 'HIGH RISK',
      };
  }
}

export function LeakageSimulatorModal({
  visible,
  onClose,
  report,
}: LeakageSimulatorModalProps) {
  const overallVisuals = report ? getRiskVisuals(report.overallRisk) : null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <ShieldAlert size={20} color={THEME.emerald} />
            <Text style={styles.headerTitle}>Adversarial Leakage Simulator</Text>
          </View>
          <Pressable
            onPress={onClose}
            style={styles.closeButton}
            accessibilityLabel="Close Leakage Simulator"
          >
            <X size={20} color={THEME.text} />
          </Pressable>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {!report ? (
            <View style={styles.emptyCard}>
              <ShieldCheck size={28} color={THEME.subtle} />
              <Text style={styles.emptyTitle}>No Leakage Simulation Yet</Text>
              <Text style={styles.emptySubtitle}>
                Run an analysis to stress-test the anonymized cloud topology against
                adversarial re-identification and canary probes.
              </Text>
            </View>
          ) : (
            <>
              {overallVisuals && (
                <View
                  style={[
                    styles.summaryCard,
                    {
                      backgroundColor: overallVisuals.bg,
                      borderColor: overallVisuals.border,
                    },
                  ]}
                >
                  <View style={styles.summaryTopRow}>
                    <View style={styles.scoreBlock}>
                      <Text style={[styles.scoreValue, { color: overallVisuals.fg }]}>
                        {report.score}
                        <Text style={styles.scoreDenominator}> / 100</Text>
                      </Text>
                      <Text style={styles.scoreCaption}>Estimated Leakage Risk</Text>
                    </View>
                    <View
                      style={[
                        styles.riskBadge,
                        { borderColor: overallVisuals.border, backgroundColor: THEME.card },
                      ]}
                    >
                      {report.overallRisk === 'LOW' ? (
                        <ShieldCheck size={14} color={overallVisuals.fg} />
                      ) : (
                        <AlertTriangle size={14} color={overallVisuals.fg} />
                      )}
                      <Text style={[styles.riskBadgeText, { color: overallVisuals.fg }]}>
                        {overallVisuals.label}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.noteText}>{report.reidentificationRiskNote}</Text>
                  <Text style={styles.metaText}>
                    Topology: {report.topologyBytes} B • {report.entityCount} abstracted entities •{' '}
                    {report.probes.length} probes executed
                  </Text>
                </View>
              )}

              <Text style={styles.sectionHeader}>Adversarial & Canary Probes</Text>

              {report.probes.map((probe) => {
                const probeVisuals = getRiskVisuals(probe.risk);
                return (
                  <View key={probe.id} style={styles.probeCard}>
                    <View style={styles.probeHeader}>
                      <Text style={styles.probeTitle}>{probe.attackVector}</Text>
                      <View
                        style={[
                          styles.probeBadge,
                          {
                            backgroundColor: probeVisuals.bg,
                            borderColor: probeVisuals.border,
                          },
                        ]}
                      >
                        {probe.risk === 'LOW' ? (
                          <CheckCircle2 size={12} color={probeVisuals.fg} />
                        ) : (
                          <AlertCircle size={12} color={probeVisuals.fg} />
                        )}
                        <Text style={[styles.probeBadgeText, { color: probeVisuals.fg }]}>
                          {probe.risk}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.targetField}>Target: {probe.targetField}</Text>
                    <Text style={styles.probeFinding}>{probe.finding}</Text>

                    <View style={styles.mitigationBox}>
                      <Text style={styles.mitigationLabel}>Mitigation</Text>
                      <Text style={styles.mitigationText}>{probe.mitigation}</Text>
                    </View>
                  </View>
                );
              })}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: THEME.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: THEME.card,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: THEME.text,
  },
  closeButton: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: THEME.bg,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 32,
  },
  emptyCard: {
    backgroundColor: THEME.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: THEME.text,
  },
  emptySubtitle: {
    fontSize: 13,
    color: THEME.muted,
    textAlign: 'center',
    lineHeight: 19,
  },
  summaryCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  scoreBlock: {
    gap: 2,
  },
  scoreValue: {
    fontSize: 26,
    fontWeight: '800',
  },
  scoreDenominator: {
    fontSize: 14,
    fontWeight: '600',
    color: THEME.muted,
  },
  scoreCaption: {
    fontSize: 12,
    color: THEME.muted,
    fontWeight: '600',
  },
  riskBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  riskBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  noteText: {
    fontSize: 13,
    color: THEME.text,
    lineHeight: 18,
  },
  metaText: {
    fontSize: 12,
    color: THEME.muted,
  },
  sectionHeader: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.text,
    marginTop: 4,
  },
  probeCard: {
    backgroundColor: THEME.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 14,
    gap: 8,
  },
  probeHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  probeTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: THEME.text,
  },
  probeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  probeBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  targetField: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.subtle,
  },
  probeFinding: {
    fontSize: 13,
    color: THEME.text,
    lineHeight: 18,
  },
  mitigationBox: {
    backgroundColor: THEME.bg,
    borderRadius: 8,
    padding: 10,
    gap: 2,
  },
  mitigationLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.subtle,
    textTransform: 'uppercase',
  },
  mitigationText: {
    fontSize: 12,
    color: THEME.muted,
    lineHeight: 17,
  },
});
