import React from 'react';
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MessageCircle,
  Share2,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import { PRISM_THEME } from '../constants/prismUi';
import type { ExportPrivacyMode } from '../types/export';
import type { ExportSnapshot } from '../hooks/usePrismAnalysis';
import { buildExportPayload } from '../lib/prism/exportFormatter';
import { validateExportPayload } from '../lib/prism/exportPrivacyValidator';

export interface SafeExportSheetProps {
  visible: boolean;
  onClose: () => void;
  hydratedReport: string;
  exportSnapshot: ExportSnapshot | null;
  activeRunId: string | null;
}

const THEME = {
  ...PRISM_THEME,
  emeraldBg: '#DCFCE7',
  emeraldBorder: '#86EFAC',
  border: '#E2E8F0',
  text: '#0F172A',
  muted: '#475569',
  subtle: '#64748B',
  amberBorder: '#FCD34D',
  redBorder: '#FCA5A5',
};

export function SafeExportSheet({
  visible,
  onClose,
  hydratedReport,
  exportSnapshot,
  activeRunId,
}: SafeExportSheetProps) {
  const [mode, setMode] = React.useState<ExportPrivacyMode>('MASKED_SAFE');
  const [unmaskedConfirmed, setUnmaskedConfirmed] = React.useState(false);

  React.useEffect(() => {
    if (!visible) {
      setMode('MASKED_SAFE');
      setUnmaskedConfirmed(false);
    }
  }, [visible]);

  const handleSelectMode = (nextMode: ExportPrivacyMode) => {
    setMode(nextMode);
    if (nextMode === 'MASKED_SAFE') {
      setUnmaskedConfirmed(false);
    }
  };

  const redactionMap = exportSnapshot?.redactionMap ?? {};

  const payload = React.useMemo(
    () =>
      buildExportPayload({
        mode,
        title: exportSnapshot?.documentTitle ?? 'PRISM-OS Report',
        hydratedReport,
        redactionMap,
      }),
    [mode, hydratedReport, exportSnapshot?.documentTitle, redactionMap]
  );

  const validation = React.useMemo(
    () =>
      validateExportPayload({
        payload,
        redactionMap,
        rawContent: exportSnapshot?.rawContent,
      }),
    [payload, redactionMap, exportSnapshot?.rawContent]
  );

  const isMasked = mode === 'MASKED_SAFE';
  const hasReport = hydratedReport.trim().length > 0;
  const canShareExternally =
    hasReport && validation.canShareExternally && (isMasked || unmaskedConfirmed);

  const handleNativeShare = async () => {
    if (!canShareExternally) return;
    try {
      await Share.share({
        title: payload.subject,
        message: payload.bodyText,
      });
    } catch (err) {
      Alert.alert(
        'Share Failed',
        err instanceof Error ? err.message : 'Unable to open the system share sheet.'
      );
    }
  };

  const handleWhatsAppShare = async () => {
    if (!canShareExternally) return;
    const url = 'whatsapp://send?text=' + encodeURIComponent(payload.bodyText);
    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        Alert.alert(
          'WhatsApp Not Installed',
          'WhatsApp is not available on this device. Use System Share or Email instead.'
        );
        return;
      }
      await Linking.openURL(url);
    } catch {
      Alert.alert(
        'WhatsApp Unavailable',
        'Could not open WhatsApp on this device. Use System Share instead.'
      );
    }
  };

  const handleEmailShare = async () => {
    if (!canShareExternally) return;
    const url =
      'mailto:?subject=' +
      encodeURIComponent(payload.subject) +
      '&body=' +
      encodeURIComponent(payload.bodyText);
    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        Alert.alert(
          'No Mail App Configured',
          'No default email client is configured on this device. Use System Share instead.'
        );
        return;
      }
      await Linking.openURL(url);
    } catch {
      Alert.alert(
        'Email Unavailable',
        'Could not open the email composer on this device.'
      );
    }
  };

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
            <Share2 size={20} color={THEME.emerald} />
            <Text style={styles.headerTitle}>Safe Export & Share</Text>
          </View>
          <Pressable
            onPress={onClose}
            style={styles.closeButton}
            accessibilityLabel="Close Safe Export"
          >
            <X size={20} color={THEME.text} />
          </Pressable>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.modeCard}>
            <Text style={styles.sectionTitle}>Privacy Export Mode</Text>
            <View style={styles.modeToggleRow}>
              <TouchableOpacity
                style={[styles.modeOption, isMasked && styles.modeOptionActiveSafe]}
                onPress={() => handleSelectMode('MASKED_SAFE')}
                activeOpacity={0.85}
              >
                <EyeOff size={16} color={isMasked ? THEME.emerald : THEME.subtle} />
                <Text style={[styles.modeOptionTitle, isMasked && { color: THEME.emerald }]}>
                  Masked (Zero-PII Safe)
                </Text>
                <Text style={styles.modeOptionSub}>Safe for external share</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modeOption, !isMasked && styles.modeOptionActiveWarn]}
                onPress={() => handleSelectMode('UNMASKED_LOCAL')}
                activeOpacity={0.85}
              >
                <Eye size={16} color={!isMasked ? THEME.amber : THEME.subtle} />
                <Text style={[styles.modeOptionTitle, !isMasked && { color: THEME.amber }]}>
                  Unmasked (Full Local)
                </Text>
                <Text style={styles.modeOptionSub}>Contains local PII</Text>
              </TouchableOpacity>
            </View>
          </View>

          {!isMasked && (
            <View style={styles.confirmCard}>
              <View style={styles.confirmHeader}>
                <ShieldAlert size={18} color={THEME.amber} />
                <Text style={styles.confirmTitle}>Explicit PII Acknowledgment Required</Text>
              </View>
              <Text style={styles.confirmBody}>
                Unmasked mode includes real names, organizations, and raw values from your
                device. Confirm you intend to share unredacted details externally.
              </Text>
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>
                  I understand this export contains unmasked local PII
                </Text>
                <Switch
                  value={unmaskedConfirmed}
                  onValueChange={setUnmaskedConfirmed}
                  trackColor={{ false: THEME.border, true: THEME.amber }}
                  thumbColor={THEME.card}
                />
              </View>
            </View>
          )}

          <View
            style={[
              styles.validationCard,
              {
                backgroundColor: validation.valid ? THEME.emeraldBg : THEME.redBg,
                borderColor: validation.valid ? THEME.emeraldBorder : THEME.redBorder,
              },
            ]}
          >
            <View style={styles.validationHeader}>
              {validation.valid ? (
                <ShieldCheck size={16} color={THEME.emerald} />
              ) : (
                <AlertTriangle size={16} color={THEME.red} />
              )}
              <Text
                style={[
                  styles.validationTitle,
                  { color: validation.valid ? THEME.emerald : THEME.red },
                ]}
              >
                {validation.summary}
              </Text>
            </View>
            <Text style={styles.validationMeta}>
              Run: {activeRunId || 'local-session'} • {payload.maskedEntityCount} masked
              entities • {payload.characterCount} chars
            </Text>
            {validation.findings.map((finding, idx) => (
              <View key={`${finding.code}-${idx}`} style={styles.findingRow}>
                <CheckCircle2
                  size={13}
                  color={finding.severity === 'block' ? THEME.red : THEME.amber}
                />
                <Text style={styles.findingText}>{finding.message}</Text>
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Export Preview</Text>
            <Text style={styles.previewSubject}>{payload.subject}</Text>
            <ScrollView style={styles.previewScroll} nestedScrollEnabled>
              <Text style={styles.previewBody} selectable>
                {hasReport ? payload.bodyText : 'No synthesized report available yet.'}
              </Text>
            </ScrollView>
          </View>

          <View style={styles.actionsCard}>
            <Text style={styles.sectionTitle}>Share Destination</Text>
            {!canShareExternally && (
              <View style={styles.lockedBanner}>
                <Lock size={14} color={THEME.muted} />
                <Text style={styles.lockedText}>
                  {!hasReport
                    ? 'Run an analysis to generate an exportable report.'
                    : !isMasked && !unmaskedConfirmed
                      ? 'Toggle the acknowledgment switch above to enable external sharing.'
                      : 'External sharing is blocked by privacy validation.'}
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={[
                styles.primaryShareButton,
                !canShareExternally && styles.disabledButton,
              ]}
              disabled={!canShareExternally}
              onPress={handleNativeShare}
              activeOpacity={0.85}
            >
              <Share2 size={18} color="#FFFFFF" />
              <Text style={styles.primaryShareText}>System Share Sheet</Text>
            </TouchableOpacity>

            <View style={styles.secondaryRow}>
              <TouchableOpacity
                style={[
                  styles.secondaryButton,
                  !canShareExternally && styles.disabledButtonOutline,
                ]}
                disabled={!canShareExternally}
                onPress={handleWhatsAppShare}
                activeOpacity={0.85}
              >
                <MessageCircle
                  size={16}
                  color={canShareExternally ? THEME.emerald : THEME.subtle}
                />
                <Text
                  style={[
                    styles.secondaryButtonText,
                    !canShareExternally && { color: THEME.subtle },
                  ]}
                >
                  WhatsApp
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.secondaryButton,
                  !canShareExternally && styles.disabledButtonOutline,
                ]}
                disabled={!canShareExternally}
                onPress={handleEmailShare}
                activeOpacity={0.85}
              >
                <Mail
                  size={16}
                  color={canShareExternally ? THEME.text : THEME.subtle}
                />
                <Text
                  style={[
                    styles.secondaryButtonText,
                    !canShareExternally && { color: THEME.subtle },
                  ]}
                >
                  Email
                </Text>
              </TouchableOpacity>
            </View>
          </View>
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
  modeCard: {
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
  modeToggleRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modeOption: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: THEME.border,
    backgroundColor: THEME.bg,
    padding: 10,
    gap: 4,
  },
  modeOptionActiveSafe: {
    borderColor: THEME.emerald,
    backgroundColor: '#F0FDF4',
  },
  modeOptionActiveWarn: {
    borderColor: THEME.amber,
    backgroundColor: THEME.amberBg,
  },
  modeOptionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: THEME.text,
  },
  modeOptionSub: {
    fontSize: 11,
    color: THEME.muted,
  },
  confirmCard: {
    backgroundColor: THEME.amberBg,
    borderColor: THEME.amberBorder,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  confirmHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  confirmTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: THEME.amber,
  },
  confirmBody: {
    fontSize: 12,
    color: THEME.text,
    lineHeight: 17,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 2,
  },
  switchLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: THEME.text,
  },
  validationCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  validationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  validationTitle: {
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  validationMeta: {
    fontSize: 11,
    color: THEME.muted,
  },
  findingRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 2,
  },
  findingText: {
    flex: 1,
    fontSize: 12,
    color: THEME.text,
  },
  card: {
    backgroundColor: THEME.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 14,
    gap: 8,
  },
  previewSubject: {
    fontSize: 13,
    fontWeight: '700',
    color: THEME.text,
  },
  previewScroll: {
    maxHeight: 180,
    backgroundColor: THEME.bg,
    borderRadius: 8,
    padding: 10,
  },
  previewBody: {
    fontSize: 12,
    color: THEME.muted,
    lineHeight: 18,
  },
  actionsCard: {
    backgroundColor: THEME.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 14,
    gap: 10,
  },
  lockedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: THEME.bg,
    borderRadius: 8,
    padding: 10,
  },
  lockedText: {
    flex: 1,
    fontSize: 12,
    color: THEME.muted,
  },
  primaryShareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: THEME.emerald,
    borderRadius: 10,
    paddingVertical: 13,
  },
  primaryShareText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  disabledButton: {
    backgroundColor: '#94A3B8',
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    paddingVertical: 11,
    backgroundColor: THEME.bg,
  },
  disabledButtonOutline: {
    opacity: 0.5,
  },
  secondaryButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: THEME.text,
  },
});
