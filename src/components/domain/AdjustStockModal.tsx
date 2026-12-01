import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ClipboardCheck } from 'lucide-react-native';
import type { NguyenLieu } from '@/types/database';
import type { AdjustInventoryInput } from '@/domain/managementRules';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';

interface AdjustStockModalProps {
  visible: boolean;
  ingredient: NguyenLieu | null;
  onClose: () => void;
  onSubmit: (payload: AdjustInventoryInput) => Promise<{ ok: boolean; message: string }>;
}

export function AdjustStockModal({
  visible,
  ingredient,
  onClose,
  onSubmit,
}: AdjustStockModalProps) {
  const [actualQty, setActualQty] = useState('');
  const [minThreshold, setMinThreshold] = useState('');
  const [expiry, setExpiry] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const wasVisible = useRef(false);

  useEffect(() => {
    const opened = visible && !wasVisible.current;
    wasVisible.current = visible;
    if (!opened || !ingredient) return;
    setActualQty(String(ingredient.so_luong_ton_kho));
    setMinThreshold(String(ingredient.nguong_ton_toi_thieu));
    setExpiry(ingredient.han_su_dung ?? '');
    setReason('');
    setErrorMsg(null);
  }, [visible, ingredient]);

  if (!ingredient) return null;

  const parsedActual = Number(actualQty.replace(',', '.'));
  const delta = Number.isFinite(parsedActual)
    ? Number((parsedActual - Number(ingredient.so_luong_ton_kho)).toFixed(3))
    : null;

  const handleConfirm = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    const res = await onSubmit({
      ma_nguyen_lieu: ingredient.ma_nguyen_lieu,
      so_luong_ton_kho: Number(actualQty.replace(',', '.')),
      nguong_ton_toi_thieu: minThreshold.trim()
        ? Number(minThreshold.replace(',', '.'))
        : undefined,
      han_su_dung: expiry.trim() || null,
      ly_do: reason.trim() || undefined,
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
      title={`Kiểm kê: ${ingredient.ten_nguyen_lieu}`}
      subtitle={`Mã ${ingredient.ma_nguyen_lieu} · Tồn sổ sách: ${ingredient.so_luong_ton_kho} ${ingredient.don_vi_tinh}`}
      maxHeight="84%"
      closeAccessibilityLabel="Đóng kiểm kê tồn kho"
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

        <View style={styles.twoCol}>
          <View style={[styles.field, styles.flexOne]}>
            <Text style={typography.captionBold}>
              Tồn thực tế ({ingredient.don_vi_tinh}) *
            </Text>
            <TextInput
              value={actualQty}
              onChangeText={setActualQty}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.inkFaint}
              style={styles.input}
            />
          </View>
          <View style={[styles.field, styles.flexOne]}>
            <Text style={typography.captionBold}>
              Ngưỡng tối thiểu ({ingredient.don_vi_tinh})
            </Text>
            <TextInput
              value={minThreshold}
              onChangeText={setMinThreshold}
              keyboardType="decimal-pad"
              placeholder="5"
              placeholderTextColor={colors.inkFaint}
              style={styles.input}
            />
          </View>
        </View>

        {delta !== null ? (
          <View style={styles.deltaBox}>
            <Text style={typography.caption}>
              Chênh lệch kiểm kê:{' '}
              <Text
                style={[
                  typography.tabular,
                  { color: delta < 0 ? colors.stServingInk : colors.stEmptyInk },
                ]}
              >
                {delta > 0 ? `+${delta}` : delta} {ingredient.don_vi_tinh}
              </Text>
            </Text>
          </View>
        ) : null}

        <View style={styles.field}>
          <Text style={typography.captionBold}>Hạn sử dụng (YYYY-MM-DD, tùy chọn)</Text>
          <TextInput
            value={expiry}
            onChangeText={setExpiry}
            placeholder="vd: 2026-12-31"
            placeholderTextColor={colors.inkFaint}
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={typography.captionBold}>Lý do điều chỉnh (tùy chọn)</Text>
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder="vd: Hao hụt sơ chế hoặc kiểm kê cuối ca"
            placeholderTextColor={colors.inkFaint}
            style={styles.input}
          />
        </View>

        <AppButton
          label="Lưu số liệu kiểm kê"
          variant="primary"
          loading={submitting}
          icon={<ClipboardCheck size={16} color={colors.white} />}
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
  twoCol: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  flexOne: {
    flex: 1,
  },
  field: {
    gap: 6,
  },
  deltaBox: {
    backgroundColor: colors.paperWarm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing[2],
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
