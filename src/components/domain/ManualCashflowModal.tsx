import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ReceiptText } from 'lucide-react-native';
import type { CashflowType } from '@/types/database';
import { getCashflowTypeLabel } from '@/domain/ownerFinance';
import type { ManualCashflowInput } from '@/domain/managementRules';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';

interface ManualCashflowModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (payload: ManualCashflowInput) => Promise<{ ok: boolean; message: string }>;
}

const CASHFLOW_TYPES: CashflowType[] = [
  'ChiVanHanhKhac',
  'ChiNhapHang',
  'ChiLuong',
  'ThuHoaDon',
  'ThuTienCoc',
];

export function ManualCashflowModal({ visible, onClose, onSubmit }: ManualCashflowModalProps) {
  const [loai, setLoai] = useState<CashflowType>('ChiVanHanhKhac');
  const [fund, setFund] = useState<'TienMat' | 'TaiKhoanNganHang'>('TienMat');
  const [amount, setAmount] = useState('');
  const [dienGiai, setDienGiai] = useState('');
  const [chungTu, setChungTu] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const wasVisible = useRef(false);

  useEffect(() => {
    const opened = visible && !wasVisible.current;
    wasVisible.current = visible;
    if (!opened) return;
    setLoai('ChiVanHanhKhac');
    setFund('TienMat');
    setAmount('');
    setDienGiai('');
    setChungTu('');
    setErrorMsg(null);
  }, [visible]);

  const handleConfirm = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    const res = await onSubmit({
      loai_thu_chi: loai,
      so_tien: Number(amount.replace(/[^\d]/g, '')),
      hinh_thuc_quy: fund,
      dien_giai: dienGiai.trim(),
      ma_chung_tu_goc: chungTu.trim() || null,
    });
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.message);
      return;
    }
    onClose();
  };

  return (
    <BottomSheetModal
      visible={visible}
      title="Ghi phiếu Thu / Chi sổ quỹ"
      subtitle="Hạch toán trực tiếp bút toán vận hành vào sổ quỹ Chủ nhà hàng (FR-19)."
      maxHeight="88%"
      closeAccessibilityLabel="Đóng ghi phiếu thu chi"
      onClose={onClose}
    >
      <ScrollView
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.body}
      >
        {errorMsg ? (
          <View style={styles.errorBox}>
            <Text style={[typography.captionBold, { color: colors.stServingInk }]}>{errorMsg}</Text>
          </View>
        ) : null}

        <View style={styles.field}>
          <Text style={typography.captionBold}>Loại giao dịch *</Text>
          <View style={styles.chipWrap}>
            {CASHFLOW_TYPES.map((t) => (
              <Pressable
                key={t}
                onPress={() => setLoai(t)}
                style={[styles.chip, loai === t && styles.chipActive]}
              >
                <Text style={[typography.captionBold, loai === t && { color: colors.white }]}>
                  {getCashflowTypeLabel(t)}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={typography.captionBold}>Kênh quỹ *</Text>
          <View style={styles.row}>
            {(['TienMat', 'TaiKhoanNganHang'] as const).map((ch) => (
              <Pressable
                key={ch}
                onPress={() => setFund(ch)}
                style={[styles.chip, styles.flexOne, fund === ch && styles.chipChrome]}
              >
                <Text style={[typography.captionBold, fund === ch && { color: colors.white }]}>
                  {ch === 'TienMat' ? 'Tiền mặt tại két' : 'Tài khoản ngân hàng'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={typography.captionBold}>Số tiền (VNĐ) *</Text>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            keyboardType="numeric"
            placeholder="vd: 500000"
            placeholderTextColor={colors.inkFaint}
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={typography.captionBold}>Diễn giải bút toán *</Text>
          <TextInput
            value={dienGiai}
            onChangeText={setDienGiai}
            placeholder="vd: Thanh toán tiền điện nước tháng 11"
            placeholderTextColor={colors.inkFaint}
            multiline
            style={[styles.input, { minHeight: 72, paddingTop: spacing[2] }]}
          />
        </View>

        <View style={styles.field}>
          <Text style={typography.captionBold}>Mã chứng từ gốc (tùy chọn)</Text>
          <TextInput
            value={chungTu}
            onChangeText={setChungTu}
            placeholder="vd: PC-2026-11"
            placeholderTextColor={colors.inkFaint}
            autoCapitalize="characters"
            style={styles.input}
          />
        </View>

        <AppButton
          label="Ghi bút toán vào sổ quỹ"
          variant="primary"
          loading={submitting}
          icon={<ReceiptText size={16} color={colors.white} />}
          onPress={handleConfirm}
          fullWidth
        />
      </ScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: spacing[3],
    paddingBottom: spacing[4],
  },
  errorBox: {
    backgroundColor: colors.stServingSoft,
    borderWidth: 1,
    borderColor: colors.stServing,
    borderRadius: radius.md,
    padding: spacing[2],
  },
  field: {
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  flexOne: {
    flex: 1,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
  },
  chip: {
    minHeight: 38,
    paddingHorizontal: spacing[3],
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
  chipChrome: {
    backgroundColor: colors.chrome,
    borderColor: colors.chrome,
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
});
