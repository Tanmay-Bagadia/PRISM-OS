import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Cloud,
  Send,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react-native';
import {
  PRISM_THEME,
  type AskPrismMessage,
} from '../ui-mocks/mockHooks';

export interface AskPrismSheetProps {
  visible: boolean;
  onClose: () => void;
  messages: AskPrismMessage[];
  isAsking: boolean;
  onAsk: (question: string) => Promise<void> | void;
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
  ...PRISM_THEME,
};

const QUICK_QUESTIONS = [
  'What are the top 3 risks?',
  'Summarize action items',
  'Which numbers changed most?',
];

export function AskPrismSheet({
  visible,
  onClose,
  messages,
  isAsking,
  onAsk,
}: AskPrismSheetProps) {
  const [draft, setDraft] = React.useState('');
  const listRef = React.useRef<FlatList<AskPrismMessage>>(null);

  const handleSubmit = async (questionText?: string) => {
    const trimmed = (questionText ?? draft).trim();
    if (!trimmed || isAsking) return;
    if (!questionText) {
      setDraft('');
    }
    await onAsk(trimmed);
  };

  React.useEffect(() => {
    if (messages.length > 0) {
      listRef.current?.scrollToEnd({ animated: true });
    }
  }, [messages.length]);

  const renderMessage = ({ item }: { item: AskPrismMessage }) => {
    const isUser = item.role === 'user';
    const isOnDevice = item.inferenceSource === 'ON_DEVICE';

    return (
      <View
        style={[
          styles.messageBubble,
          isUser ? styles.userBubble : styles.assistantBubble,
        ]}
      >
        <Text style={[styles.messageText, isUser && styles.userMessageText]}>
          {item.content}
        </Text>

        {!isUser && (
          <View style={styles.assistantMeta}>
            <View style={styles.sourceBadgeRow}>
              <View
                style={[
                  styles.sourcePill,
                  {
                    backgroundColor: isOnDevice ? THEME.emeraldBg : THEME.bg,
                    borderColor: isOnDevice ? THEME.emeraldBorder : THEME.border,
                  },
                ]}
              >
                {isOnDevice ? (
                  <Smartphone size={11} color={THEME.emerald} />
                ) : (
                  <Cloud size={11} color={THEME.subtle} />
                )}
                <Text
                  style={[
                    styles.sourcePillText,
                    { color: isOnDevice ? THEME.emerald : THEME.muted },
                  ]}
                >
                  {item.inferenceSource}
                </Text>
              </View>
              <Text style={styles.bytesText}>
                {item.bytesSentToCloud} B cloud
              </Text>
            </View>

            {item.groundedCitations.length > 0 && (
              <View style={styles.citationsRow}>
                {item.groundedCitations.map((citation, idx) => (
                  <View key={`${item.id}-cit-${idx}`} style={styles.citationPill}>
                    <Text style={styles.citationText}>{citation}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={styles.flexOne}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <Sparkles size={20} color={THEME.emerald} />
              <Text style={styles.headerTitle}>Ask PRISM (Grounded Q&A)</Text>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.closeButton}
              accessibilityLabel="Close Ask PRISM"
            >
              <X size={20} color={THEME.text} />
            </Pressable>
          </View>

          <View style={styles.chipsWrapper}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsContent}
            >
              {QUICK_QUESTIONS.map((q) => (
                <TouchableOpacity
                  key={q}
                  style={styles.chip}
                  disabled={isAsking}
                  onPress={() => handleSubmit(q)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.chipText}>{q}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessage}
            style={styles.thread}
            contentContainerStyle={styles.threadContent}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Sparkles size={26} color={THEME.emerald} />
                <Text style={styles.emptyTitle}>Ask a Grounded Follow-Up</Text>
                <Text style={styles.emptySubtitle}>
                  Questions are answered strictly from your local hydrated brief and
                  verified metrics—zero raw PII leaves your device.
                </Text>
              </View>
            }
          />

          <View style={styles.inputBar}>
            <TextInput
              style={styles.input}
              placeholder="Ask about risks, numbers, or next steps..."
              placeholderTextColor={THEME.subtle}
              value={draft}
              onChangeText={setDraft}
              editable={!isAsking}
              returnKeyType="send"
              onSubmitEditing={() => handleSubmit()}
            />
            <TouchableOpacity
              style={[
                styles.sendButton,
                (!draft.trim() || isAsking) && styles.sendButtonDisabled,
              ]}
              disabled={!draft.trim() || isAsking}
              onPress={() => handleSubmit()}
              activeOpacity={0.85}
            >
              {isAsking ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Send size={18} color="#FFFFFF" />
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: THEME.bg,
  },
  flexOne: {
    flex: 1,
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
  chipsWrapper: {
    backgroundColor: THEME.card,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
    paddingVertical: 10,
  },
  chipsContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  chip: {
    backgroundColor: '#F0FDF4',
    borderColor: THEME.emeraldBorder,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.emerald,
  },
  thread: {
    flex: 1,
  },
  threadContent: {
    padding: 16,
    gap: 12,
    flexGrow: 1,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 48,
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
  messageBubble: {
    maxWidth: '88%',
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: THEME.emerald,
  },
  assistantBubble: {
    alignSelf: 'flex-start',
    backgroundColor: THEME.card,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  messageText: {
    fontSize: 14,
    lineHeight: 20,
    color: THEME.text,
  },
  userMessageText: {
    color: '#FFFFFF',
  },
  assistantMeta: {
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: THEME.border,
    paddingTop: 8,
  },
  sourceBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sourcePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  sourcePillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  bytesText: {
    fontSize: 11,
    color: THEME.subtle,
    fontWeight: '600',
  },
  citationsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  citationPill: {
    backgroundColor: THEME.bg,
    borderColor: THEME.border,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  citationText: {
    fontSize: 11,
    color: THEME.muted,
    fontWeight: '600',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: THEME.card,
    borderTopWidth: 1,
    borderTopColor: THEME.border,
  },
  input: {
    flex: 1,
    backgroundColor: THEME.bg,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: THEME.text,
  },
  sendButton: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: THEME.emerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#94A3B8',
  },
});
