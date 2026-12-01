import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CalendarPlus, X } from 'lucide-react-native';
import type { DatabaseSnapshot } from '@/types/database';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';

interface AssignShiftModalProps {
  visible: boolean;
  snapshot: DatabaseSnapshot;
  onClose: () => void;
  onConfirm: (payload: {
    ma_nhan_vien: string;
    ma_ca: string;
    ngay_lam_viec: string;
    ma_khu_vuc_truc: string;
  }) => { ok: boolean; message: string };
}

export function AssignShiftModal({
  visible,
  snapshot,
  onClose,
  onConfirm,
}: AssignShiftModalProps) {
  const [staffId, setStaffId] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [areaId, setAreaId] = useState('');
  const [workDate, setWorkDate] = useState(new Date().toISOString().slice(0, 10));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setStaffId(snapshot.tbl_nhan_vien[0]?.ma_nhan_vien ?? '');
    setShiftId(snapshot.tbl_ca_lam_viec[0]?.ma_ca ?? '');
    setAreaId(snapshot.tbl_khu_vuc[0]?.ma_khu_vuc ?? '');
    setWorkDate(new Date().toISOString().slice(0, 10));
    setErrorMsg(null);
  }, [visible, snapshot.tbl_nhan_vien, snapshot.tbl_ca_lam_viec, snapshot.tbl_khu_vuc]);

  const handleSubmit = () => {
    setErrorMsg(null);
    const res = onConfirm({
      ma_nhan_vien: staffId,
      ma_ca: shiftId,
      ngay_lam_viec: workDate.trim(),
      ma_khu_vuc_truc: areaId,
    });
    if (!res.ok) {
      setErrorMsg(res.message);
      return;
    }
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Text style={typography.h2}>Phân công ca trực mới</Text>
              <Text style={typography.caption}>
                Tự động kiểm tra xung đột với đơn nghỉ phép đã duyệt
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <X size={22} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <View style={styles.section}>
              <Text style={typography.smallBold}>Chọn nhân viên</Text>
              <View style={styles.chipWrap}>
                {snapshot.tbl_nhan_vien.map((nv) => {
                  const active = staffId === nv.ma_nhan_vien;
                  return (
                    <Pressable
                      key={nv.ma_nhan_vien}
                      onPress={() => setStaffId(nv.ma_nhan_vien)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[typography.captionBold, active && { color: colors.white }]}>
                        {nv.ho_ten.split('(')[0].trim()}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.section}>
              <Text style={typography.smallBold}>Chọn ca trực</Text>
              <View style={styles.chipWrap}>
                {snapshot.tbl_ca_lam_viec.map((ca) => {
                  const active = shiftId === ca.ma_ca;
                  return (
                    <Pressable
                      key={ca.ma_ca}
                      onPress={() => setShiftId(ca.ma_ca)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[typography.captionBold, active && { color: colors.white }]}>
                        {ca.ten_ca}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.section}>
              <Text style={typography.smallBold}>Khu vực phụ trách</Text>
              <View style={styles.chipWrap}>
                {snapshot.tbl_khu_vuc.map((kv) => {
                  const active = areaId === kv.ma_khu_vuc;
                  return (
                    <Pressable
                      key={kv.ma_khu_vuc}
                      onPress={() => setAreaId(kv.ma_khu_vuc)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[typography.captionBold, active && { color: colors.white }]}>
                        {kv.ten_khu_vuc.split('(')[0].trim()}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.section}>
              <Text style={typography.smallBold}>Ngày làm việc (YYYY-MM-DD)</Text>
              <TextInput
                value={workDate}
                onChangeText={setWorkDate}
                placeholder="2026-12-02"
                placeholderTextColor={colors.inkFaint}
                style={styles.input}
              />
            </View>

            {errorMsg ? (
              <View style={styles.errorBox}>
                <Text style={[typography.caption, { color: colors.stServingInk }]}>{errorMsg}</Text>
              </View>
            ) : null}
          </ScrollView>

          <AppButton
            label="Lưu lịch phân ca"
            variant="primary"
            icon={<CalendarPlus size={16} color={colors.white} />}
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
    maxHeight: '88%',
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
  errorBox: {
    backgroundColor: colors.stServingSoft,
    borderWidth: 1,
    borderColor: colors.stServing,
    borderRadius: radius.md,
    padding: spacing[3],
  },
});
