import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Calendar,
  CheckSquare,
  Folder,
  FolderPlus,
  GitCompare,
  Pencil,
  Square,
  Trash2,
  X,
} from 'lucide-react-native';
import { PRISM_THEME } from '../constants/prismUi';
import type { VaultFolder, VaultSession } from '../types/longitudinal';
import type { MultiRunMatrix } from '../lib/prism/diffEngine';

export interface VaultScreenProps {
  vaultSessions: VaultSession[];
  vaultFolders: VaultFolder[];
  selectedFolderId: string | null;
  onSelectFolder: (id: string | null) => void;
  onCreateFolder: (name: string) => Promise<void>;
  onRenameFolder: (id: string, name: string) => Promise<void>;
  onDeleteFolder: (id: string) => Promise<void>;
  onDeleteSession: (id: string) => Promise<void>;
  multiRunComparison: MultiRunMatrix | null;
  comparisonLabel: string | null;
  onCompareMultipleRuns: (sessions: VaultSession[]) => Promise<void>;
  onClearComparison: () => void;
}

const UNFILED_FOLDER_ID = '__unfiled__';
const MAX_COMPARE_RUNS = 6;

const themeRecord = PRISM_THEME as Record<string, unknown>;
const EMERALD =
  (typeof themeRecord.primary === 'string' && themeRecord.primary) ||
  (typeof themeRecord.emerald === 'string' && themeRecord.emerald) ||
  '#15803D';

function formatSessionDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatPercent(val: number): string {
  if (!Number.isFinite(val)) return '0%';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)}%`;
}

export const VaultScreen: React.FC<VaultScreenProps> = ({
  vaultSessions,
  vaultFolders,
  selectedFolderId,
  onSelectFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onDeleteSession,
  multiRunComparison,
  comparisonLabel,
  onCompareMultipleRuns,
  onClearComparison,
}) => {
  const [isMultiSelect, setIsMultiSelect] = useState(false);
  const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>([]);

  const [folderModalMode, setFolderModalMode] = useState<'create' | 'rename' | null>(null);
  const [folderInputName, setFolderInputName] = useState('');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);

  const activeFolder = useMemo(
    () => vaultFolders.find((f) => f.id === selectedFolderId) ?? null,
    [vaultFolders, selectedFolderId]
  );

  const filteredSessions = useMemo(() => {
    if (selectedFolderId === null) {
      return vaultSessions;
    }
    if (selectedFolderId === UNFILED_FOLDER_ID) {
      return vaultSessions.filter((s) => !s.folderId);
    }
    return vaultSessions.filter((s) => s.folderId === selectedFolderId);
  }, [vaultSessions, selectedFolderId]);

  const selectedSessions = useMemo(
    () => vaultSessions.filter((s) => selectedSessionIds.includes(s.id)),
    [vaultSessions, selectedSessionIds]
  );

  const toggleSelectSession = (id: string) => {
    setSelectedSessionIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= MAX_COMPARE_RUNS) {
        Alert.alert(
          'Selection Limit',
          `You can compare up to ${MAX_COMPARE_RUNS} runs at a time.`
        );
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleToggleMultiSelect = () => {
    setIsMultiSelect((prev) => {
      if (prev) {
        setSelectedSessionIds([]);
      }
      return !prev;
    });
  };

  const handleRunComparison = async () => {
    if (selectedSessions.length < 2) return;
    await onCompareMultipleRuns(selectedSessions);
  };

  const openCreateFolderModal = () => {
    setFolderInputName('');
    setEditingFolderId(null);
    setFolderModalMode('create');
  };

  const openRenameFolderModal = (folder: VaultFolder) => {
    setFolderInputName(folder.name);
    setEditingFolderId(folder.id);
    setFolderModalMode('rename');
  };

  const handleSaveFolderModal = async () => {
    const trimmed = folderInputName.trim();
    if (!trimmed) return;

    if (folderModalMode === 'create') {
      await onCreateFolder(trimmed);
    } else if (folderModalMode === 'rename' && editingFolderId) {
      await onRenameFolder(editingFolderId, trimmed);
    }
    setFolderModalMode(null);
    setFolderInputName('');
    setEditingFolderId(null);
  };

  const confirmDeleteFolder = (folder: VaultFolder) => {
    Alert.alert(
      'Delete Folder',
      `Delete "${folder.name}"? Saved runs inside will remain in Unfiled.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void onDeleteFolder(folder.id);
          },
        },
      ]
    );
  };

  const confirmDeleteSession = (session: VaultSession) => {
    Alert.alert('Delete Saved Run', `Remove "${session.title}" from your local Vault?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setSelectedSessionIds((prev) => prev.filter((id) => id !== session.id));
          void onDeleteSession(session.id);
        },
      },
    ]);
  };

  return (
    <View style={styles.root}>
      {/* Sticky Top Multi-Select Action Bar */}
      {isMultiSelect && (
        <View style={styles.compareBar}>
          <View style={styles.compareBarLeft}>
            <Text style={styles.compareBarTitle}>
              Compare ({selectedSessionIds.length} selected)
            </Text>
            <Text style={styles.compareBarHint}>Select 2–6 runs</Text>
          </View>
          <View style={styles.compareBarActions}>
            <TouchableOpacity
              style={styles.cancelSelectBtn}
              onPress={handleToggleMultiSelect}
              activeOpacity={0.75}
            >
              <Text style={styles.cancelSelectText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.compareRunBtn,
                selectedSessionIds.length < 2 && styles.compareRunBtnDisabled,
              ]}
              disabled={selectedSessionIds.length < 2}
              onPress={() => {
                void handleRunComparison();
              }}
              activeOpacity={0.8}
            >
              <GitCompare size={15} color="#FFFFFF" />
              <Text style={styles.compareRunText}>
                Compare ({selectedSessionIds.length} selected)
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Folder Chips Horizontal Bar */}
      <View style={styles.folderBarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.folderBar}
        >
          <TouchableOpacity
            style={[styles.folderChip, selectedFolderId === null && styles.folderChipActive]}
            onPress={() => onSelectFolder(null)}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.folderChipText,
                selectedFolderId === null && styles.folderChipTextActive,
              ]}
            >
              All Runs
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.folderChip,
              selectedFolderId === UNFILED_FOLDER_ID && styles.folderChipActive,
            ]}
            onPress={() => onSelectFolder(UNFILED_FOLDER_ID)}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.folderChipText,
                selectedFolderId === UNFILED_FOLDER_ID && styles.folderChipTextActive,
              ]}
            >
              Unfiled
            </Text>
          </TouchableOpacity>

          {vaultFolders.map((folder) => {
            const active = selectedFolderId === folder.id;
            return (
              <TouchableOpacity
                key={folder.id}
                style={[styles.folderChip, active && styles.folderChipActive]}
                onPress={() => onSelectFolder(folder.id)}
                onLongPress={() => openRenameFolderModal(folder)}
                activeOpacity={0.8}
              >
                <Folder size={13} color={active ? '#FFFFFF' : '#475569'} />
                <Text style={[styles.folderChipText, active && styles.folderChipTextActive]}>
                  {folder.name}
                </Text>
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity
            style={styles.newFolderChip}
            onPress={openCreateFolderModal}
            activeOpacity={0.8}
          >
            <FolderPlus size={14} color={EMERALD} />
            <Text style={styles.newFolderText}>+ New Folder</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Active Custom Folder Actions + Multi-Select Toggle */}
        <View style={styles.subToolbar}>
          {activeFolder ? (
            <View style={styles.folderActionsRow}>
              <TouchableOpacity
                style={styles.folderActionBtn}
                onPress={() => openRenameFolderModal(activeFolder)}
              >
                <Pencil size={13} color="#334155" />
                <Text style={styles.folderActionText}>Rename</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.folderActionBtn, styles.folderDeleteBtn]}
                onPress={() => confirmDeleteFolder(activeFolder)}
              >
                <Trash2 size={13} color="#DC2626" />
                <Text style={styles.folderDeleteText}>Delete</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <Text style={styles.sessionCountText}>
              {filteredSessions.length} {filteredSessions.length === 1 ? 'run' : 'runs'} stored
              locally
            </Text>
          )}

          {!isMultiSelect && vaultSessions.length >= 2 && (
            <TouchableOpacity
              style={styles.multiSelectTrigger}
              onPress={handleToggleMultiSelect}
              activeOpacity={0.8}
            >
              <GitCompare size={14} color={EMERALD} />
              <Text style={styles.multiSelectTriggerText}>Compare Runs</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Longitudinal Diff Matrix */}
        {multiRunComparison && multiRunComparison.runs.length > 0 && (
          <View style={styles.matrixCard}>
            <View style={styles.matrixHeader}>
              <View style={styles.matrixTitleWrap}>
                <GitCompare size={17} color={EMERALD} />
                <Text style={styles.matrixTitle} numberOfLines={1}>
                  {comparisonLabel ?? 'Longitudinal Diff Matrix'}
                </Text>
              </View>
              <TouchableOpacity onPress={onClearComparison} style={styles.clearMatrixBtn}>
                <X size={16} color="#475569" />
                <Text style={styles.clearMatrixText}>Clear</Text>
              </TouchableOpacity>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator>
              <View style={styles.matrixTable}>
                {/* Header Row */}
                <View style={[styles.matrixRow, styles.matrixHeaderRow]}>
                  <View style={[styles.matrixCell, styles.metricCol]}>
                    <Text style={styles.matrixColHeader}>Metric</Text>
                  </View>
                  {multiRunComparison.runs.map((run) => (
                    <View key={run.id} style={[styles.matrixCell, styles.runCol]}>
                      <Text style={styles.matrixColHeader} numberOfLines={1}>
                        {run.title}
                      </Text>
                      <Text style={styles.matrixColSub}>{formatSessionDate(run.timestamp)}</Text>
                    </View>
                  ))}
                  <View style={[styles.matrixCell, styles.deltaCol]}>
                    <Text style={styles.matrixColHeader}>Net Trend</Text>
                  </View>
                </View>

                {/* Data Rows */}
                {multiRunComparison.rows.map((row) => {
                  const direction = row.netDelta?.direction ?? 'UNCHANGED';
                  const badgeStyle =
                    direction === 'IMPROVED'
                      ? styles.badgeImproved
                      : direction === 'WORSENED'
                        ? styles.badgeWorsened
                        : styles.badgeUnchanged;
                  const badgeTextStyle =
                    direction === 'IMPROVED'
                      ? styles.badgeTextImproved
                      : direction === 'WORSENED'
                        ? styles.badgeTextWorsened
                        : styles.badgeTextUnchanged;

                  return (
                    <View key={row.name} style={styles.matrixRow}>
                      <View style={[styles.matrixCell, styles.metricCol]}>
                        <Text style={styles.metricNameText} numberOfLines={2}>
                          {row.name}
                        </Text>
                      </View>
                      {multiRunComparison.runs.map((run, idx) => (
                        <View key={`${row.name}-${run.id}`} style={[styles.matrixCell, styles.runCol]}>
                          <Text style={styles.metricValText}>{row.values[idx] ?? '—'}</Text>
                        </View>
                      ))}
                      <View style={[styles.matrixCell, styles.deltaCol]}>
                        <View style={[styles.deltaBadge, badgeStyle]}>
                          <Text style={[styles.deltaBadgeText, badgeTextStyle]}>{direction}</Text>
                        </View>
                        {row.netDelta ? (
                          <Text style={styles.deltaPctText}>
                            {formatPercent(row.netDelta.percentChange)}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        )}

        {/* Saved Run Cards */}
        {filteredSessions.length === 0 ? (
          <View style={styles.emptyCard}>
            <Folder size={28} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Saved Runs Here</Text>
            <Text style={styles.emptyBody}>
              Completed analyses are saved automatically to your on-device Vault with zero cloud
              storage of raw records.
            </Text>
          </View>
        ) : (
          filteredSessions.map((session) => {
            const selected = selectedSessionIds.includes(session.id);

            return (
              <Pressable
                key={session.id}
                style={[styles.runCard, selected && styles.runCardSelected]}
                onPress={() => {
                  if (isMultiSelect) {
                    toggleSelectSession(session.id);
                  }
                }}
              >
                <View style={styles.runCardTop}>
                  {isMultiSelect && (
                    <View style={styles.checkboxWrap}>
                      {selected ? (
                        <CheckSquare size={20} color={EMERALD} />
                      ) : (
                        <Square size={20} color="#94A3B8" />
                      )}
                    </View>
                  )}

                  <View style={styles.runCardHeaderText}>
                    <Text style={styles.runTitle} numberOfLines={2}>
                      {session.title}
                    </Text>
                    <View style={styles.runMetaRow}>
                      <View style={styles.domainBadge}>
                        <Text style={styles.domainBadgeText}>{session.domainTag}</Text>
                      </View>
                      <View style={styles.dateRow}>
                        <Calendar size={12} color="#64748B" />
                        <Text style={styles.dateText}>{formatSessionDate(session.timestamp)}</Text>
                      </View>
                    </View>
                  </View>

                  {!isMultiSelect && (
                    <TouchableOpacity
                      onPress={() => confirmDeleteSession(session)}
                      style={styles.deleteBtn}
                      hitSlop={8}
                    >
                      <Trash2 size={16} color="#94A3B8" />
                    </TouchableOpacity>
                  )}
                </View>

                {session.metrics.length > 0 && (
                  <View style={styles.metricsWrap}>
                    {session.metrics.slice(0, 5).map((metric, idx) => (
                      <View key={`${session.id}-m-${idx}`} style={styles.metricPill}>
                        <Text style={styles.metricPillName}>{metric.name}:</Text>
                        <Text style={styles.metricPillVal}>{metric.rawDisplay}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {/* Create / Rename Folder Modal (no window.prompt) */}
      <Modal
        visible={folderModalMode !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setFolderModalMode(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.dialogCard}>
            <Text style={styles.dialogTitle}>
              {folderModalMode === 'create' ? 'New Vault Folder' : 'Rename Folder'}
            </Text>
            <TextInput
              style={styles.dialogInput}
              value={folderInputName}
              onChangeText={setFolderInputName}
              placeholder="e.g., Q3 Lab Reports"
              placeholderTextColor="#94A3B8"
              autoFocus
            />
            <View style={styles.dialogActions}>
              <TouchableOpacity
                style={styles.dialogCancelBtn}
                onPress={() => setFolderModalMode(null)}
              >
                <Text style={styles.dialogCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.dialogSaveBtn,
                  !folderInputName.trim() && styles.dialogSaveBtnDisabled,
                ]}
                disabled={!folderInputName.trim()}
                onPress={() => {
                  void handleSaveFolderModal();
                }}
              >
                <Text style={styles.dialogSaveText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  compareBar: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  compareBarLeft: {
    flex: 1,
  },
  compareBarTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  compareBarHint: {
    color: '#94A3B8',
    fontSize: 11,
  },
  compareBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cancelSelectBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#1E293B',
  },
  cancelSelectText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
  },
  compareRunBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: EMERALD,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  compareRunBtnDisabled: {
    opacity: 0.45,
  },
  compareRunText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  folderBarWrap: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingTop: 10,
    paddingBottom: 8,
  },
  folderBar: {
    paddingHorizontal: 16,
    gap: 8,
    alignItems: 'center',
  },
  folderChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  folderChipActive: {
    backgroundColor: EMERALD,
  },
  folderChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  folderChipTextActive: {
    color: '#FFFFFF',
  },
  newFolderChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: EMERALD,
    borderStyle: 'dashed',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  newFolderText: {
    fontSize: 13,
    fontWeight: '600',
    color: EMERALD,
  },
  subToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginTop: 8,
  },
  sessionCountText: {
    fontSize: 12,
    color: '#64748B',
  },
  folderActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  folderActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  folderActionText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  folderDeleteBtn: {
    backgroundColor: '#FEF2F2',
  },
  folderDeleteText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
  },
  multiSelectTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  multiSelectTriggerText: {
    fontSize: 12,
    fontWeight: '700',
    color: EMERALD,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 12,
  },
  matrixCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  matrixHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  matrixTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  matrixTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
  },
  clearMatrixBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  clearMatrixText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  matrixTable: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    overflow: 'hidden',
  },
  matrixRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  matrixHeaderRow: {
    backgroundColor: '#F8FAFC',
  },
  matrixCell: {
    padding: 10,
    justifyContent: 'center',
  },
  metricCol: {
    width: 140,
    borderRightWidth: 1,
    borderRightColor: '#E2E8F0',
  },
  runCol: {
    width: 115,
    borderRightWidth: 1,
    borderRightColor: '#E2E8F0',
  },
  deltaCol: {
    width: 115,
    alignItems: 'flex-start',
    gap: 3,
  },
  matrixColHeader: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  matrixColSub: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
  metricNameText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
  },
  metricValText: {
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '500',
  },
  deltaBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeImproved: {
    backgroundColor: '#DCFCE7',
  },
  badgeWorsened: {
    backgroundColor: '#FEE2E2',
  },
  badgeUnchanged: {
    backgroundColor: '#F1F5F9',
  },
  deltaBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  badgeTextImproved: {
    color: '#15803D',
  },
  badgeTextWorsened: {
    color: '#DC2626',
  },
  badgeTextUnchanged: {
    color: '#475569',
  },
  deltaPctText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptyBody: {
    fontSize: 13,
    lineHeight: 19,
    color: '#64748B',
    textAlign: 'center',
  },
  runCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  runCardSelected: {
    borderColor: EMERALD,
    backgroundColor: '#F0FDF4',
  },
  runCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  checkboxWrap: {
    marginTop: 2,
  },
  runCardHeaderText: {
    flex: 1,
    gap: 6,
  },
  runTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  runMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  domainBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  domainBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#166534',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dateText: {
    fontSize: 12,
    color: '#64748B',
  },
  deleteBtn: {
    padding: 4,
  },
  metricsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metricPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  metricPillName: {
    fontSize: 12,
    color: '#64748B',
  },
  metricPillVal: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  dialogCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    gap: 14,
  },
  dialogTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  dialogInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  dialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  dialogCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  dialogCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
  dialogSaveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: EMERALD,
  },
  dialogSaveBtnDisabled: {
    opacity: 0.45,
  },
  dialogSaveText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});

export default VaultScreen;
