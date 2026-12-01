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
import { CalendarClock, X } from 'lucide-react-native';
import type { Ban, CustomerGroupType } from '@/types/database';
import { getCustomerGroupLabel, normalizeSqlDateTimeInput } from '@/domain/businessRules';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';

interface ReservationModalProps {
  visible: boolean;
  table: Ban | null;
  onClose: () => void;
  onConfirm: (payload: {
    ho_ten: string;
    so_dien_thoai: string;
    loai_khach: CustomerGroupType;
    ma_ban: string;
    thoi_gian_den: string;
    so_nguoi: number;
    tien_dat_coc: number;
    ghi_chu_tiec: string;
    ten_cong_ty?: string;
    ma_so_thue?: string;
  }) => boolean | void;
}

const BOOKING_GROUPS: CustomerGroupType[] = ['Thuong', 'VIP', 'Doan'];

export function ReservationModal({
  visible,
  table,
  onClose,
  onConfirm,
}: ReservationModalProps) {
  const [hoTen, setHoTen] = useState('');
  const [phone, setPhone] = useState('');
  const [group, setGroup] = useState<CustomerGroupType>('Thuong');
  const [soNguoi, setSoNguoi] = useState('4');
  const [arrivalTime, setArrivalTime] = useState('19:00');
  const [deposit, setDeposit] = useState('0');
  const [note, setNote] = useState('');
  const [company, setCompany] = useState('');
  const [taxCode, setTaxCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setHoTen('');
    setPhone('');
    setGroup('Thuong');
    setSoNguoi(String(table?.so_ghe || 4));
    setArrivalTime('19:00');
    setDeposit('0');
    setNote('');
    setCompany('');
    setTaxCode('');
    setError(null);
  }, [visible, table?.ma_ban, table?.so_ghe]);

  if (!table) return null;

  const handleSubmit = () => {
    if (!hoTen.trim()) {
      setError('Vui lòng nhập họ tên khách đặt bàn.');
      return;
    }
    const parsedArrival = normalizeSqlDateTimeInput(arrivalTime || '19:00');
    if (!parsedArrival.ok) {
      setError(parsedArrival.message);
      return;
    }
    setError(null);
    const ok = onConfirm({
      ho_ten: hoTen.trim(),
      so_dien_thoai: phone.trim(),
      loai_khach: group,
      ma_ban: table.ma_ban,
      thoi_gian_den: parsedArrival.value,
      so_nguoi: Math.max(1, Number(soNguoi) || table.so_ghe),
      tien_dat_coc: Math.max(0, Number(deposit.replace(/\D/g, '')) || 0),
      ghi_chu_tiec: note.trim(),
      ten_cong_ty: group === 'Doan' ? company.trim() : undefined,
      ma_so_thue: group === 'Doan' ? taxCode.trim() : undefined,
    });
    if (ok === false) {
      return;
    }
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0, marginRight: spacing[2] }}>
              <Text style={typography.h2}>Đặt trước {table.ten_ban}</Text>
              <Text style={typography.caption}>
                Chuyển bàn sang màu Vàng (Đã đặt) và ghi nhận tiền đặt cọc
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <X size={22} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
            <View style={styles.chipRow}>
              {BOOKING_GROUPS.map((g) => {
                const active = group === g;
                return (
                  <Pressable
                    key={g}
                    onPress={() => setGroup(g)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[typography.captionBold, active && { color: colors.white }]}>
                      {getCustomerGroupLabel(g)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={hoTen}
              onChangeText={setHoTen}
              placeholder="Họ tên khách / Người đại diện *"
              placeholderTextColor={colors.inkFaint}
              style={styles.input}
            />
            <TextInput
              value={phone}
              onChangeText={setPhone}
              placeholder="Số điện thoại liên hệ"
              placeholderTextColor={colors.inkFaint}
              keyboardType="phone-pad"
              style={styles.input}
            />
            <View style={styles.row}>
              <TextInput
                value={soNguoi}
                onChangeText={setSoNguoi}
                placeholder="Số khách"
                placeholderTextColor={colors.inkFaint}
                keyboardType="number-pad"
                style={[styles.input, styles.half]}
              />
              <TextInput
                value={arrivalTime}
                onChangeText={setArrivalTime}
                placeholder="Giờ đến (vd: 19:00)"
                placeholderTextColor={colors.inkFaint}
                style={[styles.input, styles.half]}
              />
            </View>
            <TextInput
              value={deposit}
              onChangeText={setDeposit}
              placeholder="Tiền đặt cọc (VNĐ, vd: 500000)"
              placeholderTextColor={colors.inkFaint}
              keyboardType="number-pad"
              style={styles.input}
            />

            {group === 'Doan' ? (
              <>
                <TextInput
                  value={company}
                  onChangeText={setCompany}
                  placeholder="Tên công ty / đơn vị (xuất VAT)"
                  placeholderTextColor={colors.inkFaint}
                  style={styles.input}
                />
                <TextInput
                  value={taxCode}
                  onChangeText={setTaxCode}
                  placeholder="Mã số thuế (MST)"
                  placeholderTextColor={colors.inkFaint}
                  style={styles.input}
                />
              </>
            ) : null}

            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Ghi chú tiệc (vd: sinh nhật, đặt sẵn Combo Ngũ Quốc...)"
              placeholderTextColor={colors.inkFaint}
              style={styles.input}
            />

            {error ? (
              <Text style={[typography.caption, { color: colors.stServingInk }]}>{error}</Text>
            ) : null}
          </ScrollView>

          <AppButton
            label="Lưu phiếu đặt bàn"
            variant="gold"
            icon={<CalendarClock size={16} color={colors.white} />}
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
  },
  form: {
    gap: spacing[3],
  },
  chipRow: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  chip: {
    flex: 1,
    minHeight: 38,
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
  row: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  half: {
    flex: 1,
  },
  input: {
    minHeight: touchTarget.compactHeight,
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: spacing[3],
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.sm,
    color: colors.ink,
  },
});
