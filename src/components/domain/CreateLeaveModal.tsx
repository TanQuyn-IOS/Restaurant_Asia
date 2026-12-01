import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CalendarOff, X } from 'lucide-react-native';
import type { DatabaseSnapshot } from '@/types/database';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { FilterSelectPanel } from '@/components/ui/FilterSelectPanel';

interface CreateLeaveModalProps {
  visible: boolean;
  snapshot: DatabaseSnapshot;
  defaultStaffId: string | null;
  canChooseAnyStaff: boolean;
  onClose: () => void;
  onConfirm: (payload: {
    ma_nhan_vien: string;
    ngay_nghi: string;
    ma_ca_nghi: string;
    ly_do: string;
    ma_nv_thay_ca?: string | null;
  }) => { ok: boolean; message: string };
}

export function CreateLeaveModal({
  visible,
  snapshot,
  defaultStaffId,
  canChooseAnyStaff,
  onClose,
  onConfirm,
}: CreateLeaveModalProps) {
  const [staffId, setStaffId] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [coverStaffId, setCoverStaffId] = useState<string>('');
  const [leaveDate, setLeaveDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const wasVisibleRef = useRef(false);

  useEffect(() => {
    const justOpened = visible && !wasVisibleRef.current;
    wasVisibleRef.current = visible;
    if (!justOpened) return;
    const initialStaff = defaultStaffId || snapshot.tbl_nhan_vien[0]?.ma_nhan_vien || '';
    setStaffId(initialStaff);
    setShiftId(snapshot.tbl_ca_lam_viec[0]?.ma_ca ?? '');
    const firstCover =
      snapshot.tbl_nhan_vien.find((nv) => nv.ma_nhan_vien !== initialStaff)?.ma_nhan_vien ?? '';
    setCoverStaffId(firstCover);
    setLeaveDate(new Date().toISOString().slice(0, 10));
    setReason('');
    setErrorMsg(null);
  }, [visible, defaultStaffId, snapshot.tbl_nhan_vien, snapshot.tbl_ca_lam_viec]);

  const handleSubmit = () => {
    setErrorMsg(null);
    const res = onConfirm({
      ma_nhan_vien: staffId,
      ngay_nghi: leaveDate.trim(),
      ma_ca_nghi: shiftId,
      ly_do: reason.trim(),
      ma_nv_thay_ca: coverStaffId || null,
    });
    if (!res.ok) {
      setErrorMsg(res.message);
      return;
    }
    onClose();
  };

  const staffGroup = useMemo(
    () => [
      {
        id: 'leave-staff',
        label: 'Nhân viên xin nghỉ',
        value: staffId,
        onChange: (nextId: string) => {
          setStaffId(nextId);
          if (coverStaffId === nextId) setCoverStaffId('');
        },
        options: snapshot.tbl_nhan_vien.map((nv) => ({
          value: nv.ma_nhan_vien,
          label: nv.ho_ten.split('(')[0].trim(),
          badgeText: nv.ma_nhan_vien,
        })),
      },
    ],
    [staffId, coverStaffId, snapshot.tbl_nhan_vien],
  );

  const shiftGroup = useMemo(
    () => [
      {
        id: 'leave-shift',
        label: 'Ca xin nghỉ',
        value: shiftId,
        onChange: setShiftId,
        options: snapshot.tbl_ca_lam_viec.map((ca) => ({
          value: ca.ma_ca,
          label: ca.ten_ca,
          badgeText: `${ca.gio_bat_dau.slice(0, 5)}–${ca.gio_ket_thuc.slice(0, 5)}`,
        })),
      },
    ],
    [shiftId, snapshot.tbl_ca_lam_viec],
  );

  const coverGroup = useMemo(
    () => [
      {
        id: 'leave-cover',
        label: 'Người trực thay ca',
        value: coverStaffId,
        defaultValue: '',
        onChange: setCoverStaffId,
        options: [
          { value: '', label: 'Chưa chọn người thay ca' },
          ...snapshot.tbl_nhan_vien
            .filter((nv) => nv.ma_nhan_vien !== staffId)
            .map((nv) => ({
              value: nv.ma_nhan_vien,
              label: nv.ho_ten.split('(')[0].trim(),
              badgeText: nv.ma_nhan_vien,
            })),
        ],
      },
    ],
    [coverStaffId, staffId, snapshot.tbl_nhan_vien],
  );

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Text style={typography.h2}>Tạo đơn xin nghỉ phép</Text>
              <Text style={typography.caption}>
                Hệ thống tự động xếp vào nhóm Đã / Đang / Sắp nghỉ theo ngày
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <X size={22} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView
            nestedScrollEnabled
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            {canChooseAnyStaff ? (
              <FilterSelectPanel summaryPrefix="Nhân viên xin nghỉ *" groups={staffGroup} />
            ) : null}

            <View style={styles.section}>
              <Text style={typography.smallBold}>Ngày nghỉ (YYYY-MM-DD)</Text>
              <TextInput
                value={leaveDate}
                onChangeText={setLeaveDate}
                placeholder="2026-12-03"
                placeholderTextColor={colors.inkFaint}
                style={styles.input}
              />
            </View>

            <FilterSelectPanel summaryPrefix="Ca xin nghỉ *" groups={shiftGroup} />

            <FilterSelectPanel
              summaryPrefix="Người đề xuất trực thay ca"
              groups={coverGroup}
              onResetAll={() => setCoverStaffId('')}
            />

            <View style={styles.section}>
              <Text style={typography.smallBold}>Lý do nghỉ phép *</Text>
              <TextInput
                value={reason}
                onChangeText={setReason}
                placeholder="vd: Việc gia đình, khám sức khỏe định kỳ..."
                placeholderTextColor={colors.inkFaint}
                multiline
                style={[styles.input, styles.textArea]}
              />
            </View>

            {errorMsg ? (
              <View style={styles.errorBox}>
                <Text style={[typography.caption, { color: colors.stServingInk }]}>{errorMsg}</Text>
              </View>
            ) : null}
          </ScrollView>

          <AppButton
            label="Gửi đơn xin nghỉ phép"
            variant="gold"
            icon={<CalendarOff size={16} color={colors.white} />}
            onPress={handleSubmit}
            fullWidth
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.backdrop,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '90%',
    backgroundColor: colors.canvas,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    padding: spacing[5],
    paddingBottom: spacing[8],
    gap: spacing[3],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  headerLeft: {
    flex: 1,
    gap: 2,
  },
  body: {
    gap: spacing[4],
    paddingBottom: spacing[2],
  },
  section: {
    gap: spacing[2],
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
  },
  chip: {
    minHeight: 38,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.pill,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  input: {
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: spacing[3],
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.sm,
    color: colors.ink,
  },
  textArea: {
    minHeight: 84,
    paddingTop: spacing[3],
    textAlignVertical: 'top',
  },
  errorBox: {
    backgroundColor: colors.stServingSoft,
    borderWidth: 1,
    borderColor: colors.stServing,
    borderRadius: radius.md,
    padding: spacing[3],
  },
});
