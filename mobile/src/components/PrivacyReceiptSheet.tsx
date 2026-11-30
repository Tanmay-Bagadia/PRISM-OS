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
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Info,
  Lock,
  ShieldCheck,
  Smartphone,
  X,
  XCircle,
} from 'lucide-react-native';
import {
  PRISM_THEME,
  type PrivacyProofBundle,
  type PrivacyProofVerdict,
} from '../ui-mocks/mockHooks';

export interface PrivacyReceiptSheetProps {
  visible: boolean;
  onClose: () => void;
  proof: PrivacyProofBundle | null;
  rawPreview?: string;
  wirePreview?: string;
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
  monoBg: '#0F172A',
  monoText: '#E2E8F0',
  ...PRISM_THEME,
};

const MONO_FONT = 'monospace';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getVerdictStyle(verdict: PrivacyProofVerdict) {
  switch (verdict) {
    case 'VERIFIED_ZERO_PII':
      return {
        label: 'VERIFIED_ZERO_PII',
        title: 'Zero Raw PII Egress Verified',
        bg: THEME.emeraldBg,
        border: THEME.emeraldBorder,
        fg: THEME.emerald,
        isWarning: false,
      };
    case 'VERIFIED_LOCAL_ONLY':
      return {
        label: 'VERIFIED_LOCAL_ONLY',
        title: '100% On-Device Execution',
        bg: THEME.emeraldBg,
        border: THEME.emeraldBorder,
        fg: THEME.emerald,
        isWarning: false,
      };
    case 'WARNING_RESIDUAL_PII':
      return {
        label: 'WARNING_RESIDUAL_PII',
        title: 'Residual PII Warning Detected',
        bg: THEME.redBg,
        border: THEME.redBorder,
        fg: THEME.red,
        isWarning: true,
      };
    default:
      return {
        label: 'NO_RUN',
        title: 'No Analysis Run Yet',
        bg: THEME.amberBg,
        border: THEME.amberBorder,
        fg: THEME.amber,
        isWarning: true,
      };
  }
}

export function PrivacyReceiptSheet({
  visible,
  onClose,
  proof,
  rawPreview,
  wirePreview,
}: PrivacyReceiptSheetProps) {
  const verdictMeta = proof ? getVerdictStyle(proof.verdict) : null;
  const topologyJson = React.useMemo(() => {
    if (!proof?.abstractTopology) {
      return '{\n  "status": "No abstract topology generated for this run"\n}';
    }
    return JSON.stringify(proof.abstractTopology, null, 2);
  }, [proof?.abstractTopology]);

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
            <ShieldCheck size={20} color={THEME.emerald} />
            <Text style={styles.headerTitle}>Privacy Proof Receipt</Text>
          </View>
          <Pressable
            onPress={onClose}
            style={styles.closeButton}
            accessibilityLabel="Close Privacy Proof Receipt"
          >
            <X size={20} color={THEME.text} />
          </Pressable>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {!proof ? (
            <View style={styles.emptyCard}>
              <Lock size={28} color={THEME.subtle} />
              <Text style={styles.emptyTitle}>No Privacy Receipt Available</Text>
              <Text style={styles.emptySubtitle}>
                Run an analysis first to inspect the cryptographic SHA-256 privacy proof,
                byte-level egress metrics, and anonymized cloud topology.
              </Text>
            </View>
          ) : (
            <>
              {verdictMeta && (
                <View
                  style={[
                    styles.verdictCard,
                    {
                      backgroundColor: verdictMeta.bg,
                      borderColor: verdictMeta.border,
                    },
                  ]}
                >
                  <View style={styles.verdictRow}>
                    {verdictMeta.isWarning ? (
                      <AlertTriangle size={18} color={verdictMeta.fg} />
                    ) : (
                      <ShieldCheck size={18} color={verdictMeta.fg} />
                    )}
                    <Text style={[styles.verdictBadge, { color: verdictMeta.fg }]}>
                      {verdictMeta.label}
                    </Text>
                  </View>
                  <Text style={[styles.verdictTitle, { color: verdictMeta.fg }]}>
                    {verdictMeta.title}
                  </Text>
                  <Text style={styles.verdictMeta}>
                    Run {proof.runId} • {proof.documents.length} doc(s) • {proof.totalLatencyMs} ms
                  </Text>
                </View>
              )}

              <View style={styles.metricsRow}>
                <View style={styles.metricBox}>
                  <View style={styles.metricLabelRow}>
                    <Smartphone size={14} color={THEME.emerald} />
                    <Text style={styles.metricLabel}>Local Bytes Kept</Text>
                  </View>
                  <Text style={styles.metricValue}>{formatBytes(proof.localBytesKept)}</Text>
                </View>
                <View style={styles.metricBox}>
                  <View style={styles.metricLabelRow}>
                    <Cloud size={14} color={THEME.subtle} />
                    <Text style={styles.metricLabel}>Cloud Bytes Sent</Text>
                  </View>
                  <Text style={styles.metricValue}>{formatBytes(proof.cloudBytesSent)}</Text>
                </View>
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>SHA-256 Privacy Proof Digest</Text>
                <View style={styles.monoBox}>
                  <Text style={styles.monoText} selectable>
                    {proof.proofDigest || 'Unavailable'}
                  </Text>
                </View>
                {proof.topologyHash ? (
                  <Text style={styles.hashSubtext} selectable>
                    Topology SHA-256: {proof.topologyHash}
                  </Text>
                ) : null}
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Boundary Verification Checks</Text>
                {proof.checks.map((check) => (
                  <View key={check.id} style={styles.checkRow}>
                    {check.passed ? (
                      <CheckCircle2 size={16} color={THEME.emerald} style={styles.checkIcon} />
                    ) : (
                      <XCircle size={16} color={THEME.red} style={styles.checkIcon} />
                    )}
                    <View style={styles.checkTextCol}>
                      <Text style={styles.checkLabel}>{check.label}</Text>
                      <Text style={styles.checkDetail}>{check.detail}</Text>
                    </View>
                  </View>
                ))}
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Raw-vs-Wire Comparison</Text>
                <View style={styles.compareCard}>
                  <View style={styles.compareHeader}>
                    <Smartphone size={14} color={THEME.text} />
                    <Text style={styles.compareTitle}>On-Device Raw Input</Text>
                    <View style={styles.localPill}>
                      <Text style={styles.localPillText}>STAYS ON DEVICE</Text>
                    </View>
                  </View>
                  <Text style={styles.compareBody} numberOfLines={6}>
                    {rawPreview?.trim()
                      ? rawPreview
                      : 'Raw document text is held strictly in on-device memory and never transmitted.'}
                  </Text>
                </View>

                <View style={[styles.compareCard, styles.wireCompareCard]}>
                  <View style={styles.compareHeader}>
                    <Cloud size={14} color={THEME.emerald} />
                    <Text style={styles.compareTitle}>
                      Cloud Wire Payload • {proof.rawPiiLeakCount} B PII
                    </Text>
                    <View style={styles.wirePill}>
                      <Text style={styles.wirePillText}>STAGE 2 WIRE</Text>
                    </View>
                  </View>
                  <Text style={styles.compareBody} numberOfLines={6}>
                    {wirePreview?.trim()
                      ? wirePreview
                      : proof.abstractTopology
                        ? `Abstracted ${proof.abstractTopology.entities?.length ?? 0} entities and ${proof.abstractTopology.metrics?.length ?? 0} metrics using opaque IDs.`
                        : '0 bytes sent to cloud (local-only execution).'}
                  </Text>
                </View>
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Anonymized Topology JSON Viewer</Text>
                <ScrollView
                  horizontal
                  style={styles.jsonScroll}
                  contentContainerStyle={styles.jsonScrollContent}
                >
                  <Text style={styles.monoText} selectable>
                    {topologyJson}
                  </Text>
                </ScrollView>
              </View>

              <View style={styles.noticeBox}>
                <Info size={16} color={THEME.amber} style={styles.noticeIcon} />
                <Text style={styles.noticeText}>
                  Defense-in-depth note: Local redaction and pattern checks are designed to strip
                  personal names, IDs, contact details, and raw financial figures before cloud
                  synthesis. They reduce risk but cannot guarantee against all indirect
                  re-identification—always review the anonymized wire topology above before
                  sending sensitive records.
                </Text>
              </View>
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
    gap: 14,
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
  verdictCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 4,
  },
  verdictRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  verdictBadge: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  verdictTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 2,
  },
  verdictMeta: {
    fontSize: 12,
    color: THEME.muted,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  metricBox: {
    flex: 1,
    backgroundColor: THEME.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 12,
    gap: 6,
  },
  metricLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.subtle,
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '700',
    color: THEME.text,
  },
  card: {
    backgroundColor: THEME.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 14,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.text,
  },
  monoBox: {
    backgroundColor: THEME.monoBg,
    borderRadius: 8,
    padding: 10,
  },
  monoText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    lineHeight: 16,
    color: THEME.monoText,
  },
  hashSubtext: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    color: THEME.subtle,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  checkIcon: {
    marginTop: 2,
  },
  checkTextCol: {
    flex: 1,
    gap: 2,
  },
  checkLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.text,
  },
  checkDetail: {
    fontSize: 12,
    color: THEME.muted,
    lineHeight: 17,
  },
  compareCard: {
    backgroundColor: THEME.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 10,
    gap: 6,
  },
  wireCompareCard: {
    borderColor: THEME.emeraldBorder,
    backgroundColor: '#F0FDF4',
  },
  compareHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  compareTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.text,
    flex: 1,
  },
  localPill: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  localPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: THEME.text,
  },
  wirePill: {
    backgroundColor: THEME.emeraldBg,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  wirePillText: {
    fontSize: 10,
    fontWeight: '700',
    color: THEME.emerald,
  },
  compareBody: {
    fontSize: 12,
    color: THEME.muted,
    lineHeight: 17,
  },
  jsonScroll: {
    backgroundColor: THEME.monoBg,
    borderRadius: 8,
    maxHeight: 220,
  },
  jsonScrollContent: {
    padding: 10,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: THEME.amberBg,
    borderColor: THEME.amberBorder,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  noticeIcon: {
    marginTop: 2,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    color: THEME.amber,
    lineHeight: 17,
  },
});
