import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PackagePlus, X } from 'lucide-react-native';
import type { DatabaseSnapshot } from '@/types/database';
import { validateImportOrderInput, type ImportOrderInput } from '@/domain/ownerFinance';
import { formatVnd } from '@/domain/businessRules';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';

interface ImportStockModalProps {
  visible: boolean;
  snapshot: DatabaseSnapshot;
  preselectedIngredientId?: string | null;
  onClose: () => void;
  onConfirm: (payload: ImportOrderInput) => { ok: boolean; message: string };
}

function defaultExpiryDate(): string {
  const d = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export function ImportStockModal({
  visible,
  snapshot,
  preselectedIngredientId,
  onClose,
  onConfirm,
}: ImportStockModalProps) {
  const [ingredientId, setIngredientId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [qtyText, setQtyText] = useState('10');
  const [priceText, setPriceText] = useState('');
  const [paidText, setPaidText] = useState('');
  const [expiryDate, setExpiryDate] = useState(defaultExpiryDate());
  const [fundType, setFundType] = useState<'TienMat' | 'TaiKhoanNganHang'>('TaiKhoanNganHang');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    const ing =
      snapshot.tbl_nguyen_lieu.find((n) => n.ma_nguyen_lieu === preselectedIngredientId) ??
      snapshot.tbl_nguyen_lieu[0];
    setIngredientId(ing?.ma_nguyen_lieu ?? '');
    setSupplierId(snapshot.tbl_nha_cung_cap[0]?.ma_nha_cung_cap ?? '');
    const defaultPrice = ing?.don_gia_nhap_bq || 120_000;
    setQtyText('10');
    setPriceText(String(Math.round(defaultPrice)));
    setPaidText(String(Math.round(defaultPrice * 10)));
    setExpiryDate(defaultExpiryDate());
    setFundType('TaiKhoanNganHang');
    setErrorMsg(null);
  }, [visible, preselectedIngredientId, snapshot.tbl_nguyen_lieu, snapshot.tbl_nha_cung_cap]);

  const parsedQty = Number(qtyText.replace(',', '.')) || 0;
  const parsedPrice = Number(priceText.replace(/\D/g, '')) || 0;
  const parsedPaid = Number(paidText.replace(/\D/g, '')) || 0;

  const preview = useMemo(
    () =>
      validateImportOrderInput({
        ma_nha_cung_cap: supplierId,
        ma_nguyen_lieu: ingredientId,
        so_luong_nhap: parsedQty,
        don_gia_nhap: parsedPrice,
        han_su_dung_lo: expiryDate,
        tien_da_thanh_toan: parsedPaid,
        hinh_thuc_quy: fundType,
      }),
    [supplierId, ingredientId, parsedQty, parsedPrice, expiryDate, parsedPaid, fundType],
  );

  const selectedIngredient = snapshot.tbl_nguyen_lieu.find(
    (n) => n.ma_nguyen_lieu === ingredientId,
  );

  const handleSelectIngredient = (id: string) => {
    setIngredientId(id);
    const ing = snapshot.tbl_nguyen_lieu.find((n) => n.ma_nguyen_lieu === id);
    if (ing && ing.don_gia_nhap_bq > 0) {
      const unitPrice = Math.round(ing.don_gia_nhap_bq);
      setPriceText(String(unitPrice));
      const qty = Number(qtyText.replace(',', '.')) || 10;
      setPaidText(String(Math.round(unitPrice * qty)));
    }
  };

  const handleSubmit = () => {
    setErrorMsg(null);
    const res = onConfirm({
      ma_nha_cung_cap: supplierId,
      ma_nguyen_lieu: ingredientId,
      so_luong_nhap: parsedQty,
      don_gia_nhap: parsedPrice,
      han_su_dung_lo: expiryDate.trim(),
      tien_da_thanh_toan: parsedPaid,
      hinh_thuc_quy: fundType,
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
              <Text style={typography.h2}>Lập phiếu nhập kho nguyên liệu</Text>
              <Text style={typography.caption}>
                Cộng tồn tự động, tính giá bình quân & ghi ChiNhapHang vào Sổ quỹ Chủ
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <X size={22} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <View style={styles.section}>
              <Text style={typography.smallBold}>Nguyên liệu nhập kho</Text>
              <View style={styles.chipWrap}>
                {snapshot.tbl_nguyen_lieu.map((nl) => {
                  const active = ingredientId === nl.ma_nguyen_lieu;
                  const low = nl.so_luong_ton_kho < nl.nguong_ton_toi_thieu;
                  return (
                    <Pressable
                      key={nl.ma_nguyen_lieu}
                      onPress={() => handleSelectIngredient(nl.ma_nguyen_lieu)}
                      style={[
                        styles.chip,
                        low && !active && styles.chipLow,
                        active && styles.chipActive,
                      ]}
                    >
                      <Text
                        style={[
                          typography.captionBold,
                          low && !active && { color: colors.stServingInk },
                          active && { color: colors.white },
                        ]}
                      >
                        {nl.ten_nguyen_lieu} ({nl.so_luong_ton_kho} {nl.don_vi_tinh})
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.section}>
              <Text style={typography.smallBold}>Nhà cung cấp</Text>
              <View style={styles.chipWrap}>
                {snapshot.tbl_nha_cung_cap.map((ncc) => {
                  const active = supplierId === ncc.ma_nha_cung_cap;
                  return (
                    <Pressable
                      key={ncc.ma_nha_cung_cap}
                      onPress={() => setSupplierId(ncc.ma_nha_cung_cap)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[typography.captionBold, active && { color: colors.white }]}>
                        {ncc.ten_nha_cung_cap}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.row}>
              <View style={styles.half}>
                <Text style={typography.captionBold}>
                  Số lượng ({selectedIngredient?.don_vi_tinh ?? 'ĐVT'})
                </Text>
                <TextInput
                  value={qtyText}
                  onChangeText={setQtyText}
                  keyboardType="decimal-pad"
                  placeholder="10"
                  placeholderTextColor={colors.inkFaint}
                  style={styles.input}
                />
              </View>
              <View style={styles.half}>
                <Text style={typography.captionBold}>Đơn giá nhập (VNĐ)</Text>
                <TextInput
                  value={priceText}
                  onChangeText={(txt) => setPriceText(txt.replace(/\D/g, ''))}
                  keyboardType="number-pad"
                  placeholder="150000"
                  placeholderTextColor={colors.inkFaint}
                  style={styles.input}
                />
              </View>
            </View>

            <View style={styles.row}>
              <View style={styles.half}>
                <Text style={typography.captionBold}>Thanh toán ngay (VNĐ)</Text>
                <TextInput
                  value={paidText}
                  onChangeText={(txt) => setPaidText(txt.replace(/\D/g, ''))}
                  keyboardType="number-pad"
                  placeholder="0"
                  placeholderTextColor={colors.inkFaint}
                  style={styles.input}
                />
              </View>
              <View style={styles.half}>
                <Text style={typography.captionBold}>Hạn sử dụng (YYYY-MM-DD)</Text>
                <TextInput
                  value={expiryDate}
                  onChangeText={setExpiryDate}
                  placeholder="2026-12-20"
                  placeholderTextColor={colors.inkFaint}
                  style={styles.input}
                />
              </View>
            </View>

            <View style={styles.section}>
              <Text style={typography.smallBold}>Nguồn quỹ chi nhập hàng</Text>
              <View style={styles.row}>
                <Pressable
                  onPress={() => setFundType('TaiKhoanNganHang')}
                  style={[
                    styles.fundBtn,
                    fundType === 'TaiKhoanNganHang' && styles.fundBtnActive,
                  ]}
                >
                  <Text
                    style={[
                      typography.captionBold,
                      fundType === 'TaiKhoanNganHang' && { color: colors.white },
                    ]}
                  >
                    Tài khoản ngân hàng
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setFundType('TienMat')}
                  style={[styles.fundBtn, fundType === 'TienMat' && styles.fundBtnActive]}
                >
                  <Text
                    style={[
                      typography.captionBold,
                      fundType === 'TienMat' && { color: colors.white },
                    ]}
                  >
                    Tiền mặt tại két
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.summaryBox}>
              <View style={styles.summaryRow}>
                <Text style={typography.small}>Tổng giá trị lô hàng</Text>
                <Text style={typography.tabular}>{formatVnd(preview.totalAmount)}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={typography.small}>Ghi nợ nhà cung cấp</Text>
                <Text style={[typography.tabular, { color: colors.stBookedInk }]}>
                  {formatVnd(preview.debtAmount)}
                </Text>
              </View>
            </View>

            {errorMsg ? (
              <View style={styles.errorBox}>
                <Text style={[typography.caption, { color: colors.stServingInk }]}>{errorMsg}</Text>
              </View>
            ) : null}
          </ScrollView>

          <AppButton
            label="Duyệt phiếu nhập & Ghi Sổ quỹ"
            variant="primary"
            icon={<PackagePlus size={16} color={colors.white} />}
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
    gap: spacing[3],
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
    minHeight: 36,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1] + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    justifyContent: 'center',
  },
  chipLow: {
    backgroundColor: colors.stServingSoft,
    borderColor: colors.stServing,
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
    gap: spacing[1],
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
  fundBtn: {
    flex: 1,
    minHeight: touchTarget.compactHeight,
    borderRadius: radius.lg,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fundBtnActive: {
    backgroundColor: colors.chrome,
    borderColor: colors.chrome,
  },
  summaryBox: {
    backgroundColor: colors.sunken,
    borderRadius: radius.lg,
    padding: spacing[3],
    gap: spacing[1],
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  errorBox: {
    backgroundColor: colors.stServingSoft,
    borderWidth: 1,
    borderColor: colors.stServing,
    borderRadius: radius.md,
    padding: spacing[3],
  },
});
