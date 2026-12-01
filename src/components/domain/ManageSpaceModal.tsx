import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Layers, Pencil, Plus, Trash2, UtensilsCrossed } from 'lucide-react-native';
import type { Ban, DatabaseSnapshot, KhuVuc, TableType } from '@/types/database';
import {
  getTableTypeLabel,
  type AreaInput,
  type TableInput,
} from '@/domain/managementRules';
import { getTableStatusLabel } from '@/domain/businessRules';
import { confirmActionDialog } from '@/services/confirmDialog';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { ScrollableFrame } from '@/components/ui/ScrollableFrame';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface ManageSpaceModalProps {
  visible: boolean;
  snapshot: DatabaseSnapshot;
  onClose: () => void;
  onAddArea: (payload: AreaInput) => Promise<{ ok: boolean; message: string }>;
  onUpdateArea: (maKhuVuc: string, payload: AreaInput) => Promise<{ ok: boolean; message: string }>;
  onDeleteArea: (maKhuVuc: string) => Promise<{ ok: boolean; message: string }>;
  onAddTable: (payload: TableInput) => Promise<{ ok: boolean; message: string }>;
  onUpdateTable: (maBan: string, payload: TableInput) => Promise<{ ok: boolean; message: string }>;
  onDeleteTable: (maBan: string) => Promise<{ ok: boolean; message: string }>;
}

type SpaceTab = 'AREAS' | 'TABLES';
const TABLE_TYPES: TableType[] = ['Thuong', 'VIP', 'BanDai'];

export function ManageSpaceModal({
  visible,
  snapshot,
  onClose,
  onAddArea,
  onUpdateArea,
  onDeleteArea,
  onAddTable,
  onUpdateTable,
  onDeleteTable,
}: ManageSpaceModalProps) {
  const [tab, setTab] = useState<SpaceTab>('TABLES');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // Form Khu vực
  const [editingAreaId, setEditingAreaId] = useState<string | null>(null);
  const [areaCode, setAreaCode] = useState('');
  const [areaName, setAreaName] = useState('');
  const [areaCapacity, setAreaCapacity] = useState('40');
  const [areaDesc, setAreaDesc] = useState('');
  const [areaStatus, setAreaStatus] = useState<'HoatDong' | 'BaoTri'>('HoatDong');

  // Form Bàn ăn
  const [editingTableId, setEditingTableId] = useState<string | null>(null);
  const [tableCode, setTableCode] = useState('');
  const [tableName, setTableName] = useState('');
  const [tableAreaId, setTableAreaId] = useState('');
  const [tableType, setTableType] = useState<TableType>('Thuong');
  const [tableSeats, setTableSeats] = useState('4');

  const wasVisible = useRef(false);

  const resetAreaForm = () => {
    setEditingAreaId(null);
    setAreaCode('');
    setAreaName('');
    setAreaCapacity('40');
    setAreaDesc('');
    setAreaStatus('HoatDong');
  };

  const resetTableForm = () => {
    setEditingTableId(null);
    setTableCode('');
    setTableName('');
    setTableAreaId(snapshot.tbl_khu_vuc[0]?.ma_khu_vuc ?? '');
    setTableType('Thuong');
    setTableSeats('4');
  };

  useEffect(() => {
    const opened = visible && !wasVisible.current;
    wasVisible.current = visible;
    if (!opened) return;
    setFeedback(null);
    resetAreaForm();
    resetTableForm();
  }, [visible, snapshot.tbl_khu_vuc]);

  const startEditArea = (area: KhuVuc) => {
    setEditingAreaId(area.ma_khu_vuc);
    setAreaCode(area.ma_khu_vuc);
    setAreaName(area.ten_khu_vuc);
    setAreaCapacity(String(area.suc_chua_toi_da));
    setAreaDesc(area.mo_ta ?? '');
    setAreaStatus(area.trang_thai);
    setFeedback(null);
  };

  const startEditTable = (table: Ban) => {
    setEditingTableId(table.ma_ban);
    setTableCode(table.ma_ban);
    setTableName(table.ten_ban);
    setTableAreaId(table.ma_khu_vuc);
    setTableType(table.loai_ban);
    setTableSeats(String(table.so_ghe));
    setFeedback(null);
  };

  const handleSaveArea = async () => {
    setSubmitting(true);
    setFeedback(null);
    const payload: AreaInput = {
      ma_khu_vuc: editingAreaId ? undefined : areaCode.trim() || undefined,
      ten_khu_vuc: areaName.trim(),
      suc_chua_toi_da: Number(areaCapacity),
      mo_ta: areaDesc.trim() || null,
      trang_thai: areaStatus,
    };
    const res = editingAreaId
      ? await onUpdateArea(editingAreaId, payload)
      : await onAddArea(payload);
    setSubmitting(false);
    setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
    if (res.ok) resetAreaForm();
  };

  const handleDeleteAreaPress = (area: KhuVuc) => {
    confirmActionDialog({
      title: 'Xóa khu vực',
      message: `Bạn có chắc muốn xóa khu vực "${area.ten_khu_vuc}" (${area.ma_khu_vuc})?`,
      confirmText: 'Xóa khu vực',
      destructive: true,
      onConfirm: () => {
        setSubmitting(true);
        setFeedback(null);
        onDeleteArea(area.ma_khu_vuc).then((res) => {
          setSubmitting(false);
          setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
          if (res.ok && editingAreaId === area.ma_khu_vuc) resetAreaForm();
        });
      },
    });
  };

  const handleSaveTable = async () => {
    setSubmitting(true);
    setFeedback(null);
    const payload: TableInput = {
      ma_ban: editingTableId ? undefined : tableCode.trim() || undefined,
      ten_ban: tableName.trim(),
      ma_khu_vuc: tableAreaId || snapshot.tbl_khu_vuc[0]?.ma_khu_vuc || '',
      loai_ban: tableType,
      so_ghe: Number(tableSeats),
    };
    const res = editingTableId
      ? await onUpdateTable(editingTableId, payload)
      : await onAddTable(payload);
    setSubmitting(false);
    setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
    if (res.ok) resetTableForm();
  };

  const handleDeleteTablePress = (table: Ban) => {
    confirmActionDialog({
      title: 'Xóa bàn ăn',
      message: `Xác nhận xóa bàn "${table.ten_ban}" (${table.ma_ban})? Chỉ bàn trống chưa có lịch sử đơn hàng mới được xóa.`,
      confirmText: 'Xóa bàn',
      destructive: true,
      onConfirm: () => {
        setSubmitting(true);
        setFeedback(null);
        onDeleteTable(table.ma_ban).then((res) => {
          setSubmitting(false);
          setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
          if (res.ok && editingTableId === table.ma_ban) resetTableForm();
        });
      },
    });
  };

  const areaMap = new Map(snapshot.tbl_khu_vuc.map((k) => [k.ma_khu_vuc, k]));

  return (
    <BottomSheetModal
      visible={visible}
      title="Quản lý khu vực & bàn ăn"
      subtitle="Thêm, sửa hoặc xóa khu vực sảnh và bàn ăn vật lý (đồng bộ REST API)."
      maxHeight="92%"
      closeAccessibilityLabel="Đóng quản lý khu vực và bàn"
      onClose={onClose}
    >
      <View style={styles.segmentRow}>
        <Pressable
          onPress={() => {
            setTab('TABLES');
            setFeedback(null);
          }}
          style={[styles.segmentBtn, tab === 'TABLES' && styles.segmentBtnActive]}
          accessibilityRole="button"
        >
          <UtensilsCrossed size={14} color={tab === 'TABLES' ? colors.white : colors.inkSoft} />
          <Text style={[typography.smallBold, tab === 'TABLES' && { color: colors.white }]}>
            Bàn ăn ({snapshot.tbl_ban.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            setTab('AREAS');
            setFeedback(null);
          }}
          style={[styles.segmentBtn, tab === 'AREAS' && styles.segmentBtnActive]}
          accessibilityRole="button"
        >
          <Layers size={14} color={tab === 'AREAS' ? colors.white : colors.inkSoft} />
          <Text style={[typography.smallBold, tab === 'AREAS' && { color: colors.white }]}>
            Khu vực ({snapshot.tbl_khu_vuc.length})
          </Text>
        </Pressable>
      </View>

      {feedback ? (
        <View
          style={[
            styles.feedbackBox,
            feedback.type === 'error' ? styles.feedbackError : styles.feedbackSuccess,
          ]}
        >
          <Text
            style={[
              typography.captionBold,
              { color: feedback.type === 'error' ? colors.stServingInk : colors.stEmptyInk },
            ]}
          >
            {feedback.text}
          </Text>
        </View>
      ) : null}

      <ScrollView
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.body}
      >
        {tab === 'AREAS' ? (
          <>
            <AppCard warm style={styles.formCard}>
              <View style={styles.rowBetween}>
                <Text style={typography.h3}>
                  {editingAreaId ? `Sửa khu vực ${editingAreaId}` : 'Thêm khu vực mới'}
                </Text>
                {editingAreaId ? (
                  <Pressable onPress={resetAreaForm}>
                    <Text style={[typography.captionBold, { color: colors.primary }]}>Hủy sửa</Text>
                  </Pressable>
                ) : null}
              </View>

              {!editingAreaId ? (
                <View style={styles.field}>
                  <Text style={typography.captionBold}>Mã khu vực (tùy chọn)</Text>
                  <TextInput
                    value={areaCode}
                    onChangeText={setAreaCode}
                    placeholder="Để trống tự sinh (vd: KV-SANVUON)"
                    placeholderTextColor={colors.inkFaint}
                    autoCapitalize="characters"
                    style={styles.input}
                  />
                </View>
              ) : null}

              <View style={styles.field}>
                <Text style={typography.captionBold}>Tên khu vực *</Text>
                <TextInput
                  value={areaName}
                  onChangeText={setAreaName}
                  placeholder="vd: Sân Vườn Đèn Lồng Tầng 2"
                  placeholderTextColor={colors.inkFaint}
                  style={styles.input}
                />
              </View>

              <View style={styles.twoCol}>
                <View style={[styles.field, styles.flexOne]}>
                  <Text style={typography.captionBold}>Sức chứa tối đa *</Text>
                  <TextInput
                    value={areaCapacity}
                    onChangeText={setAreaCapacity}
                    keyboardType="numeric"
                    placeholder="40"
                    placeholderTextColor={colors.inkFaint}
                    style={styles.input}
                  />
                </View>
                <View style={[styles.field, styles.flexOne]}>
                  <Text style={typography.captionBold}>Trạng thái</Text>
                  <View style={styles.chipRow}>
                    {(['HoatDong', 'BaoTri'] as const).map((st) => (
                      <Pressable
                        key={st}
                        onPress={() => setAreaStatus(st)}
                        style={[styles.chip, areaStatus === st && styles.chipActive]}
                      >
                        <Text
                          style={[
                            typography.captionBold,
                            areaStatus === st && { color: colors.white },
                          ]}
                        >
                          {st === 'HoatDong' ? 'Hoạt động' : 'Bảo trì'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </View>

              <View style={styles.field}>
                <Text style={typography.captionBold}>Mô tả không gian</Text>
                <TextInput
                  value={areaDesc}
                  onChangeText={setAreaDesc}
                  placeholder="Ghi chú đặc điểm sảnh (tùy chọn)"
                  placeholderTextColor={colors.inkFaint}
                  style={styles.input}
                />
              </View>

              <AppButton
                label={editingAreaId ? 'Lưu cập nhật khu vực' : 'Thêm khu vực'}
                variant="primary"
                loading={submitting}
                icon={<Plus size={15} color={colors.white} />}
                onPress={handleSaveArea}
                fullWidth
              />
            </AppCard>

            <ScrollableFrame
              title="DANH SÁCH KHU VỰC HIỆN CÓ"
              itemCount={snapshot.tbl_khu_vuc.length}
              maxHeight={260}
            >
              {snapshot.tbl_khu_vuc.map((area) => {
                const count = snapshot.tbl_ban.filter((b) => b.ma_khu_vuc === area.ma_khu_vuc).length;
                return (
                  <View key={area.ma_khu_vuc} style={styles.listRow}>
                    <View style={styles.flexOne}>
                      <Text style={typography.smallBold}>{area.ten_khu_vuc}</Text>
                      <Text style={typography.caption}>
                        {area.ma_khu_vuc} · {count} bàn · Sức chứa {area.suc_chua_toi_da} khách
                      </Text>
                    </View>
                    <StatusBadge
                      label={area.trang_thai === 'HoatDong' ? 'Hoạt động' : 'Bảo trì'}
                      tone={area.trang_thai === 'HoatDong' ? 'empty' : 'booked'}
                    />
                    <Pressable
                      onPress={() => startEditArea(area)}
                      style={styles.iconBtn}
                      accessibilityLabel={`Sửa ${area.ten_khu_vuc}`}
                    >
                      <Pencil size={15} color={colors.ink} />
                    </Pressable>
                    <Pressable
                      onPress={() => handleDeleteAreaPress(area)}
                      style={styles.iconBtnDanger}
                      accessibilityLabel={`Xóa ${area.ten_khu_vuc}`}
                    >
                      <Trash2 size={15} color={colors.stServing} />
                    </Pressable>
                  </View>
                );
              })}
            </ScrollableFrame>
          </>
        ) : (
          <>
            <AppCard warm style={styles.formCard}>
              <View style={styles.rowBetween}>
                <Text style={typography.h3}>
                  {editingTableId ? `Sửa bàn ${editingTableId}` : 'Thêm bàn ăn mới'}
                </Text>
                {editingTableId ? (
                  <Pressable onPress={resetTableForm}>
                    <Text style={[typography.captionBold, { color: colors.primary }]}>Hủy sửa</Text>
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.twoCol}>
                {!editingTableId ? (
                  <View style={[styles.field, styles.flexOne]}>
                    <Text style={typography.captionBold}>Mã bàn (tùy chọn)</Text>
                    <TextInput
                      value={tableCode}
                      onChangeText={setTableCode}
                      placeholder="vd: B-205"
                      placeholderTextColor={colors.inkFaint}
                      autoCapitalize="characters"
                      style={styles.input}
                    />
                  </View>
                ) : null}
                <View style={[styles.field, styles.flexOne]}>
                  <Text style={typography.captionBold}>Tên bàn *</Text>
                  <TextInput
                    value={tableName}
                    onChangeText={setTableName}
                    placeholder="vd: Bàn 205 (Cửa sổ)"
                    placeholderTextColor={colors.inkFaint}
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.field}>
                <Text style={typography.captionBold}>Khu vực đặt bàn *</Text>
                <View style={styles.chipWrap}>
                  {snapshot.tbl_khu_vuc.map((kv) => (
                    <Pressable
                      key={kv.ma_khu_vuc}
                      onPress={() => setTableAreaId(kv.ma_khu_vuc)}
                      style={[styles.chip, tableAreaId === kv.ma_khu_vuc && styles.chipActive]}
                    >
                      <Text
                        style={[
                          typography.captionBold,
                          tableAreaId === kv.ma_khu_vuc && { color: colors.white },
                        ]}
                      >
                        {kv.ten_khu_vuc.split('(')[0].trim()}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.twoCol}>
                <View style={[styles.field, { flex: 1.5 }]}>
                  <Text style={typography.captionBold}>Loại bàn</Text>
                  <View style={styles.chipWrap}>
                    {TABLE_TYPES.map((tp) => (
                      <Pressable
                        key={tp}
                        onPress={() => setTableType(tp)}
                        style={[styles.chip, tableType === tp && styles.chipActive]}
                      >
                        <Text
                          style={[
                            typography.captionBold,
                            tableType === tp && { color: colors.white },
                          ]}
                        >
                          {tp === 'Thuong' ? 'Thường' : tp === 'VIP' ? 'VIP' : 'Bàn dài'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
                <View style={[styles.field, { flex: 0.7 }]}>
                  <Text style={typography.captionBold}>Số ghế *</Text>
                  <TextInput
                    value={tableSeats}
                    onChangeText={setTableSeats}
                    keyboardType="numeric"
                    placeholder="4"
                    placeholderTextColor={colors.inkFaint}
                    style={styles.input}
                  />
                </View>
              </View>

              <AppButton
                label={editingTableId ? 'Lưu cập nhật bàn' : 'Thêm bàn mới'}
                variant="primary"
                loading={submitting}
                icon={<Plus size={15} color={colors.white} />}
                onPress={handleSaveTable}
                fullWidth
              />
            </AppCard>

            <ScrollableFrame
              title="DANH SÁCH BÀN ĂN HIỆN CÓ"
              itemCount={snapshot.tbl_ban.length}
              maxHeight={260}
            >
              {snapshot.tbl_ban.map((ban) => (
                <View key={ban.ma_ban} style={styles.listRow}>
                  <View style={styles.flexOne}>
                    <Text style={typography.smallBold}>
                      {ban.ten_ban} ({ban.ma_ban})
                    </Text>
                    <Text style={typography.caption}>
                      {areaMap.get(ban.ma_khu_vuc)?.ten_khu_vuc.split('(')[0].trim() ?? ban.ma_khu_vuc}{' '}
                      · {getTableTypeLabel(ban.loai_ban)} · {ban.so_ghe} ghế ·{' '}
                      {getTableStatusLabel(ban.trang_thai_ban)}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => startEditTable(ban)}
                    style={styles.iconBtn}
                    accessibilityLabel={`Sửa ${ban.ten_ban}`}
                  >
                    <Pencil size={15} color={colors.ink} />
                  </Pressable>
                  <Pressable
                    onPress={() => handleDeleteTablePress(ban)}
                    style={styles.iconBtnDanger}
                    accessibilityLabel={`Xóa ${ban.ten_ban}`}
                  >
                    <Trash2 size={15} color={colors.stServing} />
                  </Pressable>
                </View>
              ))}
            </ScrollableFrame>
          </>
        )}
      </ScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  segmentRow: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  segmentBtn: {
    flex: 1,
    minHeight: touchTarget.compactHeight,
    borderRadius: radius.lg,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[1],
    paddingHorizontal: spacing[2],
  },
  segmentBtnActive: {
    backgroundColor: colors.chrome,
    borderColor: colors.chrome,
  },
  feedbackBox: {
    borderRadius: radius.md,
    padding: spacing[2],
    borderWidth: 1,
  },
  feedbackError: {
    backgroundColor: colors.stServingSoft,
    borderColor: colors.stServing,
  },
  feedbackSuccess: {
    backgroundColor: colors.stEmptySoft,
    borderColor: colors.stEmpty,
  },
  body: {
    gap: spacing[3],
    paddingBottom: spacing[4],
  },
  formCard: {
    gap: spacing[2],
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  field: {
    gap: 4,
  },
  input: {
    minHeight: touchTarget.compactHeight,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: radius.md,
    paddingHorizontal: spacing[3],
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.sm,
    color: colors.ink,
  },
  chipRow: {
    flexDirection: 'row',
    gap: spacing[1],
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[1],
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: spacing[2],
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing[2],
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.sunken,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnDanger: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.stServingSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
