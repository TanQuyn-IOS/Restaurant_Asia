import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Clock, Pencil, Plus, Users } from 'lucide-react-native';
import type { CaLamViec, DatabaseSnapshot, NhanVien, RoleCode } from '@/types/database';
import { formatVnd } from '@/domain/businessRules';
import {
  getStaffPositionLabel,
  getStaffStatusLabel,
  parseShiftHours,
  type UpsertShiftDefinitionInput,
  type UpsertStaffInput,
} from '@/domain/managementRules';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { ScrollableFrame } from '@/components/ui/ScrollableFrame';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface ManageHrCatalogModalProps {
  visible: boolean;
  snapshot: DatabaseSnapshot;
  actorRole: RoleCode | undefined | null;
  onClose: () => void;
  onUpsertStaff: (
    payload: UpsertStaffInput,
    targetStaffId?: string,
  ) => Promise<{ ok: boolean; message: string }>;
  onUpsertShiftDefinition: (
    payload: UpsertShiftDefinitionInput,
  ) => Promise<{ ok: boolean; message: string }>;
}

type CatalogTab = 'STAFF' | 'SHIFTS';
const EDITABLE_POSITIONS: Array<Exclude<NhanVien['chuc_vu'], 'ChuNhaHang'>> = [
  'PhucVu',
  'Bep',
  'ThuNgan',
  'HR',
  'QuanLy',
];
const STAFF_STATUSES: NhanVien['trang_thai_lam_viec'][] = [
  'DangLamViec',
  'TamNghi',
  'DaNghiViec',
];

export function ManageHrCatalogModal({
  visible,
  snapshot,
  actorRole,
  onClose,
  onUpsertStaff,
  onUpsertShiftDefinition,
}: ManageHrCatalogModalProps) {
  const [tab, setTab] = useState<CatalogTab>('STAFF');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // Form Nhân viên
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [editingIsOwner, setEditingIsOwner] = useState(false);
  const [hoTen, setHoTen] = useState('');
  const [phone, setPhone] = useState('');
  const [cccd, setCccd] = useState('');
  const [ngaySinh, setNgaySinh] = useState('2000-05-15');
  const [chucVu, setChucVu] = useState<NhanVien['chuc_vu']>('PhucVu');
  const [luongCa, setLuongCa] = useState('220000');
  const [trangThai, setTrangThai] = useState<NhanVien['trang_thai_lam_viec']>('DangLamViec');

  // Form Khung ca làm việc
  const [editingShiftCode, setEditingShiftCode] = useState<string | null>(null);
  const [shiftCode, setShiftCode] = useState('');
  const [shiftName, setShiftName] = useState('');
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('14:00');
  const [rate, setRate] = useState('1.0');
  const [shiftDesc, setShiftDesc] = useState('');

  const wasVisible = useRef(false);

  const resetStaffForm = () => {
    setEditingStaffId(null);
    setEditingIsOwner(false);
    setHoTen('');
    setPhone('');
    setCccd('');
    setNgaySinh('2000-05-15');
    setChucVu('PhucVu');
    setLuongCa('220000');
    setTrangThai('DangLamViec');
  };

  const resetShiftForm = () => {
    setEditingShiftCode(null);
    setShiftCode('');
    setShiftName('');
    setStartTime('10:00');
    setEndTime('14:00');
    setRate('1.0');
    setShiftDesc('');
  };

  useEffect(() => {
    const opened = visible && !wasVisible.current;
    wasVisible.current = visible;
    if (!opened) return;
    setFeedback(null);
    resetStaffForm();
    resetShiftForm();
  }, [visible]);

  const startEditStaff = (nv: NhanVien) => {
    setEditingStaffId(nv.ma_nhan_vien);
    setEditingIsOwner(nv.chuc_vu === 'ChuNhaHang');
    setHoTen(nv.ho_ten);
    setPhone(nv.so_dien_thoai);
    setCccd(nv.cccd);
    setNgaySinh(nv.ngay_sinh);
    setChucVu(nv.chuc_vu);
    setLuongCa(String(nv.luong_co_ban_ca));
    setTrangThai(nv.trang_thai_lam_viec);
    setFeedback(null);
  };

  const startEditShift = (ca: CaLamViec) => {
    setEditingShiftCode(ca.ma_ca);
    setShiftCode(ca.ma_ca);
    setShiftName(ca.ten_ca);
    setStartTime(ca.gio_bat_dau.slice(0, 5));
    setEndTime(ca.gio_ket_thuc.slice(0, 5));
    setRate(String(ca.he_so_luong_ca));
    setShiftDesc(ca.mo_ta ?? '');
    setFeedback(null);
  };

  const handleSaveStaff = async () => {
    setSubmitting(true);
    setFeedback(null);
    const res = await onUpsertStaff(
      {
        ho_ten: hoTen.trim(),
        so_dien_thoai: phone.trim(),
        cccd: cccd.trim(),
        ngay_sinh: ngaySinh.trim(),
        chuc_vu: chucVu,
        luong_co_ban_ca: Number(luongCa),
        trang_thai_lam_viec: trangThai,
      },
      editingStaffId ?? undefined,
    );
    setSubmitting(false);
    setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
    if (res.ok) resetStaffForm();
  };

  const handleSaveShift = async () => {
    setSubmitting(true);
    setFeedback(null);
    const res = await onUpsertShiftDefinition({
      ma_ca: editingShiftCode ?? (shiftCode.trim() || undefined),
      ten_ca: shiftName.trim(),
      gio_bat_dau: startTime.trim(),
      gio_ket_thuc: endTime.trim(),
      he_so_luong_ca: Number(rate),
      mo_ta: shiftDesc.trim() || null,
    });
    setSubmitting(false);
    setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
    if (res.ok) resetShiftForm();
  };

  return (
    <BottomSheetModal
      visible={visible}
      title="Hồ sơ nhân viên & Khung ca"
      subtitle="Thêm hoặc chỉnh sửa hồ sơ nhân sự và danh mục khung giờ ca làm việc."
      maxHeight="92%"
      closeAccessibilityLabel="Đóng quản lý hồ sơ nhân sự và khung ca"
      onClose={onClose}
    >
      <View style={styles.segmentRow}>
        <Pressable
          onPress={() => {
            setTab('STAFF');
            setFeedback(null);
          }}
          style={[styles.segmentBtn, tab === 'STAFF' && styles.segmentBtnActive]}
          accessibilityRole="button"
        >
          <Users size={14} color={tab === 'STAFF' ? colors.white : colors.inkSoft} />
          <Text style={[typography.smallBold, tab === 'STAFF' && { color: colors.white }]}>
            Hồ sơ NV ({snapshot.tbl_nhan_vien.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            setTab('SHIFTS');
            setFeedback(null);
          }}
          style={[styles.segmentBtn, tab === 'SHIFTS' && styles.segmentBtnActive]}
          accessibilityRole="button"
        >
          <Clock size={14} color={tab === 'SHIFTS' ? colors.white : colors.inkSoft} />
          <Text style={[typography.smallBold, tab === 'SHIFTS' && { color: colors.white }]}>
            Khung ca ({snapshot.tbl_ca_lam_viec.length})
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
        {tab === 'STAFF' ? (
          <>
            <AppCard warm style={styles.formCard}>
              <View style={styles.rowBetween}>
                <Text style={typography.h3}>
                  {editingStaffId ? `Sửa nhân viên ${editingStaffId}` : 'Thêm hồ sơ nhân viên'}
                </Text>
                {editingStaffId ? (
                  <Pressable onPress={resetStaffForm}>
                    <Text style={[typography.captionBold, { color: colors.primary }]}>Hủy sửa</Text>
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.field}>
                <Text style={typography.captionBold}>Họ và tên *</Text>
                <TextInput
                  value={hoTen}
                  onChangeText={setHoTen}
                  placeholder="vd: Nguyễn Minh Anh"
                  placeholderTextColor={colors.inkFaint}
                  style={styles.input}
                />
              </View>

              <View style={styles.twoCol}>
                <View style={[styles.field, styles.flexOne]}>
                  <Text style={typography.captionBold}>Số điện thoại *</Text>
                  <TextInput
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                    placeholder="0905123456"
                    placeholderTextColor={colors.inkFaint}
                    style={styles.input}
                  />
                </View>
                <View style={[styles.field, styles.flexOne]}>
                  <Text style={typography.captionBold}>CCCD (9/12 số) *</Text>
                  <TextInput
                    value={cccd}
                    onChangeText={setCccd}
                    keyboardType="numeric"
                    placeholder="048200001234"
                    placeholderTextColor={colors.inkFaint}
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.twoCol}>
                <View style={[styles.field, styles.flexOne]}>
                  <Text style={typography.captionBold}>Ngày sinh (YYYY-MM-DD) *</Text>
                  <TextInput
                    value={ngaySinh}
                    onChangeText={setNgaySinh}
                    placeholder="2000-05-15"
                    placeholderTextColor={colors.inkFaint}
                    style={styles.input}
                  />
                </View>
                <View style={[styles.field, styles.flexOne]}>
                  <Text style={typography.captionBold}>Lương cơ bản / ca (đ) *</Text>
                  <TextInput
                    value={luongCa}
                    onChangeText={setLuongCa}
                    keyboardType="numeric"
                    placeholder="220000"
                    placeholderTextColor={colors.inkFaint}
                    style={styles.input}
                  />
                </View>
              </View>

              {!editingIsOwner ? (
                <View style={styles.field}>
                  <Text style={typography.captionBold}>Chức vụ bộ phận *</Text>
                  <View style={styles.chipWrap}>
                    {EDITABLE_POSITIONS.map((pos) => (
                      <Pressable
                        key={pos}
                        onPress={() => setChucVu(pos)}
                        style={[styles.chip, chucVu === pos && styles.chipActive]}
                      >
                        <Text
                          style={[
                            typography.captionBold,
                            chucVu === pos && { color: colors.white },
                          ]}
                        >
                          {getStaffPositionLabel(pos)}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : (
                <Text style={[typography.caption, { color: colors.goldInk }]}>
                  Chức vụ Chủ nhà hàng được bảo vệ cố định.
                </Text>
              )}

              <View style={styles.field}>
                <Text style={typography.captionBold}>Trạng thái làm việc</Text>
                <View style={styles.chipWrap}>
                  {STAFF_STATUSES.map((st) => (
                    <Pressable
                      key={st}
                      onPress={() => setTrangThai(st)}
                      style={[styles.chip, trangThai === st && styles.chipActive]}
                    >
                      <Text
                        style={[
                          typography.captionBold,
                          trangThai === st && { color: colors.white },
                        ]}
                      >
                        {getStaffStatusLabel(st)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <AppButton
                label={editingStaffId ? 'Lưu cập nhật nhân viên' : 'Thêm hồ sơ nhân viên'}
                variant="primary"
                loading={submitting}
                icon={<Plus size={15} color={colors.white} />}
                onPress={handleSaveStaff}
                fullWidth
              />
            </AppCard>

            <ScrollableFrame
              title="DANH SÁCH NHÂN VIÊN"
              itemCount={snapshot.tbl_nhan_vien.length}
              maxHeight={240}
            >
              {snapshot.tbl_nhan_vien.map((nv) => {
                const canEdit = nv.chuc_vu !== 'ChuNhaHang' || actorRole === 'Owner';
                return (
                  <View key={nv.ma_nhan_vien} style={styles.listRow}>
                    <View style={styles.flexOne}>
                      <Text style={typography.smallBold}>{nv.ho_ten}</Text>
                      <Text style={typography.caption}>
                        {nv.ma_nhan_vien} · {getStaffPositionLabel(nv.chuc_vu)} ·{' '}
                        {formatVnd(nv.luong_co_ban_ca)}/ca
                      </Text>
                    </View>
                    <StatusBadge
                      label={getStaffStatusLabel(nv.trang_thai_lam_viec)}
                      tone={
                        nv.trang_thai_lam_viec === 'DangLamViec'
                          ? 'empty'
                          : nv.trang_thai_lam_viec === 'TamNghi'
                            ? 'booked'
                            : 'neutral'
                      }
                    />
                    {canEdit ? (
                      <Pressable
                        onPress={() => startEditStaff(nv)}
                        style={styles.iconBtn}
                        accessibilityLabel={`Sửa ${nv.ho_ten}`}
                      >
                        <Pencil size={15} color={colors.ink} />
                      </Pressable>
                    ) : null}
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
                  {editingShiftCode ? `Sửa khung ca ${editingShiftCode}` : 'Thêm khung ca làm việc'}
                </Text>
                {editingShiftCode ? (
                  <Pressable onPress={resetShiftForm}>
                    <Text style={[typography.captionBold, { color: colors.primary }]}>Hủy sửa</Text>
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.twoCol}>
                {!editingShiftCode ? (
                  <View style={[styles.field, styles.flexOne]}>
                    <Text style={typography.captionBold}>Mã ca (tùy chọn)</Text>
                    <TextInput
                      value={shiftCode}
                      onChangeText={setShiftCode}
                      placeholder="vd: CA-GAY"
                      placeholderTextColor={colors.inkFaint}
                      autoCapitalize="characters"
                      style={styles.input}
                    />
                  </View>
                ) : null}
                <View style={[styles.field, styles.flexOne]}>
                  <Text style={typography.captionBold}>Tên ca *</Text>
                  <TextInput
                    value={shiftName}
                    onChangeText={setShiftName}
                    placeholder="vd: Ca Gãy Cao Điểm"
                    placeholderTextColor={colors.inkFaint}
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.twoCol}>
                <View style={[styles.field, styles.flexOne]}>
                  <Text style={typography.captionBold}>Giờ bắt đầu (HH:mm) *</Text>
                  <TextInput
                    value={startTime}
                    onChangeText={setStartTime}
                    placeholder="06:00"
                    placeholderTextColor={colors.inkFaint}
                    style={styles.input}
                  />
                </View>
                <View style={[styles.field, styles.flexOne]}>
                  <Text style={typography.captionBold}>Giờ kết thúc (HH:mm) *</Text>
                  <TextInput
                    value={endTime}
                    onChangeText={setEndTime}
                    placeholder="14:00"
                    placeholderTextColor={colors.inkFaint}
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.twoCol}>
                <View style={[styles.field, { flex: 0.8 }]}>
                  <Text style={typography.captionBold}>Hệ số lương (≥ 1.0) *</Text>
                  <TextInput
                    value={rate}
                    onChangeText={setRate}
                    keyboardType="decimal-pad"
                    placeholder="1.0"
                    placeholderTextColor={colors.inkFaint}
                    style={styles.input}
                  />
                </View>
                <View style={[styles.field, { flex: 1.4 }]}>
                  <Text style={typography.captionBold}>Mô tả ca</Text>
                  <TextInput
                    value={shiftDesc}
                    onChangeText={setShiftDesc}
                    placeholder="Ghi chú ca làm việc"
                    placeholderTextColor={colors.inkFaint}
                    style={styles.input}
                  />
                </View>
              </View>

              <AppButton
                label={editingShiftCode ? 'Lưu cập nhật khung ca' : 'Thêm khung ca mới'}
                variant="primary"
                loading={submitting}
                icon={<Plus size={15} color={colors.white} />}
                onPress={handleSaveShift}
                fullWidth
              />
            </AppCard>

            <ScrollableFrame
              title="DANH MỤC KHUNG CA HIỆN CÓ"
              itemCount={snapshot.tbl_ca_lam_viec.length}
              maxHeight={240}
            >
              {snapshot.tbl_ca_lam_viec.map((ca) => (
                <View key={ca.ma_ca} style={styles.listRow}>
                  <View style={styles.flexOne}>
                    <Text style={typography.smallBold}>
                      {ca.ten_ca} ({ca.ma_ca})
                    </Text>
                    <Text style={typography.caption}>
                      {ca.gio_bat_dau.slice(0, 5)}–{ca.gio_ket_thuc.slice(0, 5)} (
                      {parseShiftHours(ca.gio_bat_dau, ca.gio_ket_thuc)}g) · Hệ số ×
                      {ca.he_so_luong_ca}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => startEditShift(ca)}
                    style={styles.iconBtn}
                    accessibilityLabel={`Sửa ${ca.ten_ca}`}
                  >
                    <Pencil size={15} color={colors.ink} />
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
});
