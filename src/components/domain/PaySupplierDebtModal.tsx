import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { HandCoins } from 'lucide-react-native';
import type { NhaCungCap } from '@/types/database';
import { formatVnd } from '@/domain/businessRules';
import { shortSupplierName } from '@/domain/ownerFinance';
import type { PaySupplierDebtInput } from '@/domain/managementRules';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';

interface PaySupplierDebtModalProps {
  visible: boolean;
  suppliers: NhaCungCap[];
  preselectedSupplierId?: string | null;
  onClose: () => void;
  onSubmit: (
    maNhaCungCap: string,
    payload: PaySupplierDebtInput,
  ) => Promise<{ ok: boolean; message: string }>;
}

export function PaySupplierDebtModal({
  visible,
  suppliers,
  preselectedSupplierId,
  onClose,
  onSubmit,
}: PaySupplierDebtModalProps) {
  const debtors = useMemo(
    () => suppliers.filter((s) => Number(s.cong_no_hien_tai) > 0),
    [suppliers],
  );
  const [supplierId, setSupplierId] = useState('');
  const [amount, setAmount] = useState('');
  const [fund, setFund] = useState<'TienMat' | 'TaiKhoanNganHang'>('TaiKhoanNganHang');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const wasVisible = useRef(false);

  const selected = useMemo(
    () => debtors.find((s) => s.ma_nha_cung_cap === supplierId) ?? debtors[0] ?? null,
    [debtors, supplierId],
  );

  useEffect(() => {
    const opened = visible && !wasVisible.current;
    wasVisible.current = visible;
    if (!opened) return;
    const initial =
      debtors.find((s) => s.ma_nha_cung_cap === preselectedSupplierId) ?? debtors[0] ?? null;
    setSupplierId(initial?.ma_nha_cung_cap ?? '');
    setAmount(initial ? String(Math.round(Number(initial.cong_no_hien_tai))) : '');
    setFund('TaiKhoanNganHang');
    setNote('');
    setErrorMsg(null);
  }, [visible, debtors, preselectedSupplierId]);

  const handlePickSupplier = (sup: NhaCungCap) => {
    setSupplierId(sup.ma_nha_cung_cap);
    setAmount(String(Math.round(Number(sup.cong_no_hien_tai))));
    setErrorMsg(null);
  };

  const handleConfirm = async () => {
    if (!selected) return;
    setErrorMsg(null);
    setSubmitting(true);
    const res = await onSubmit(selected.ma_nha_cung_cap, {
      so_tien: Number(amount.replace(/[^\d]/g, '')),
      hinh_thuc_quy: fund,
      dien_giai: note.trim() || undefined,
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
      title="Thanh toán công nợ NCC"
      subtitle="Giảm dư nợ nhà cung cấp và tự động ghi bút toán ChiNhapHang vào Sổ quỹ."
      maxHeight="86%"
      closeAccessibilityLabel="Đóng thanh toán công nợ nhà cung cấp"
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

        {debtors.length === 0 ? (
          <Text style={typography.body}>Hiện tất cả nhà cung cấp đều đã thanh toán đủ công nợ.</Text>
        ) : (
          <>
            <View style={styles.field}>
              <Text style={typography.captionBold}>Chọn nhà cung cấp đang nợ *</Text>
              <View style={styles.chipWrap}>
                {debtors.map((sup) => (
                  <Pressable
                    key={sup.ma_nha_cung_cap}
                    onPress={() => handlePickSupplier(sup)}
                    style={[
                      styles.chip,
                      selected?.ma_nha_cung_cap === sup.ma_nha_cung_cap && styles.chipActive,
                    ]}
                  >
                    <Text
                      style={[
                        typography.captionBold,
                        selected?.ma_nha_cung_cap === sup.ma_nha_cung_cap && { color: colors.white },
                      ]}
                    >
                      {shortSupplierName(sup.ten_nha_cung_cap)} ({formatVnd(sup.cong_no_hien_tai)})
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {selected ? (
              <View style={styles.debtInfo}>
                <Text style={typography.smallBold}>{selected.ten_nha_cung_cap}</Text>
                <Text style={typography.caption}>
                  Công nợ hiện tại:{' '}
                  <Text style={[typography.tabular, { color: colors.stServingInk }]}>
                    {formatVnd(selected.cong_no_hien_tai)}
                  </Text>
                </Text>
                {selected.so_tai_khoan ? (
                  <Text style={typography.caption}>STK: {selected.so_tai_khoan}</Text>
                ) : null}
              </View>
            ) : null}

            <View style={styles.field}>
              <View style={styles.rowBetween}>
                <Text style={typography.captionBold}>Số tiền trả (VNĐ) *</Text>
                {selected ? (
                  <View style={styles.quickRow}>
                    <Pressable
                      onPress={() =>
                        setAmount(String(Math.round(Number(selected.cong_no_hien_tai) / 2)))
                      }
                      style={styles.quickBtn}
                    >
                      <Text style={typography.captionBold}>50%</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setAmount(String(Math.round(Number(selected.cong_no_hien_tai))))}
                      style={styles.quickBtn}
                    >
                      <Text style={typography.captionBold}>Trả hết</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                keyboardType="numeric"
                placeholder="Nhập số tiền thanh toán"
                placeholderTextColor={colors.inkFaint}
                style={styles.input}
              />
            </View>

            <View style={styles.field}>
              <Text style={typography.captionBold}>Kênh chi trả *</Text>
              <View style={styles.row}>
                {(['TaiKhoanNganHang', 'TienMat'] as const).map((ch) => (
                  <Pressable
                    key={ch}
                    onPress={() => setFund(ch)}
                    style={[styles.chip, styles.flexOne, fund === ch && styles.chipChrome]}
                  >
                    <Text style={[typography.captionBold, fund === ch && { color: colors.white }]}>
                      {ch === 'TaiKhoanNganHang' ? 'Chuyển khoản NH' : 'Tiền mặt'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.field}>
              <Text style={typography.captionBold}>Ghi chú thanh toán (tùy chọn)</Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="vd: Thanh toán đợt 1 lô hải sản"
                placeholderTextColor={colors.inkFaint}
                style={styles.input}
              />
            </View>

            <AppButton
              label="Xác nhận trả nợ nhà cung cấp"
              variant="primary"
              loading={submitting}
              icon={<HandCoins size={16} color={colors.white} />}
              onPress={handleConfirm}
              fullWidth
            />
          </>
        )}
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
  debtInfo: {
    backgroundColor: colors.paperWarm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing[3],
    gap: 2,
  },
  field: {
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  quickRow: {
    flexDirection: 'row',
    gap: spacing[1],
  },
  quickBtn: {
    backgroundColor: colors.goldSoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing[2],
    paddingVertical: 4,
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
