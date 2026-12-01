import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Banknote, CheckCircle2, CreditCard, QrCode, X } from 'lucide-react-native';
import type { PaymentMethodType } from '@/types/database';
import {
  calculateCashChange,
  computeQuickCashAmounts,
  validateVatInvoiceFields,
  type CashierInvoiceItem,
} from '@/domain/cashierRules';
import { formatVnd } from '@/domain/businessRules';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';

interface PaymentSheetProps {
  visible: boolean;
  item: CashierInvoiceItem | null;
  onClose: () => void;
  onConfirm: (payload: {
    ma_hoa_don: string;
    phuong_thuc: PaymentMethodType;
    so_tien_nhan: number;
    xuat_vat: boolean;
    ma_so_thue_vat?: string;
    ten_cong_ty_vat?: string;
  }) => { ok: boolean; message: string };
}

const METHODS: { id: PaymentMethodType; label: string }[] = [
  { id: 'TienMat', label: 'Tiền mặt' },
  { id: 'TheNganHang', label: 'Thẻ POS' },
  { id: 'ChuyenKhoanQR', label: 'VietQR' },
];

export function PaymentSheet({ visible, item, onClose, onConfirm }: PaymentSheetProps) {
  const [method, setMethod] = useState<PaymentMethodType>('TienMat');
  const [cashInput, setCashInput] = useState('');
  const [issueVat, setIssueVat] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [taxCode, setTaxCode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const amountDue = Number(item?.invoice.tong_tien_phai_tra ?? 0);

  useEffect(() => {
    if (!item) return;
    setMethod('TienMat');
    setCashInput(String(Math.round(Number(item.invoice.tong_tien_phai_tra || 0))));
    const shouldVat = Boolean(item.invoice.xuat_vat || item.khachDoan);
    setIssueVat(shouldVat);
    setCompanyName(item.invoice.ten_cong_ty_vat || item.khachDoan?.ten_cong_ty || '');
    setTaxCode(item.invoice.ma_so_thue_vat || item.khachDoan?.ma_so_thue || '');
    setErrorMsg(null);
  }, [item, visible]);

  const quickAmounts = useMemo(() => computeQuickCashAmounts(amountDue), [amountDue]);
  const parsedCash = Number(cashInput.replace(/\D/g, '')) || 0;
  const cashCalc = useMemo(
    () => calculateCashChange(parsedCash, amountDue),
    [parsedCash, amountDue],
  );

  if (!item) return null;

  const handleConfirm = () => {
    setErrorMsg(null);
    const vatCheck = validateVatInvoiceFields(issueVat, companyName, taxCode);
    if (!vatCheck.valid) {
      setErrorMsg(vatCheck.companyError || vatCheck.taxCodeError || 'Thông tin VAT chưa hợp lệ.');
      return;
    }

    if (method === 'TienMat' && !cashCalc.sufficient) {
      setErrorMsg(`Còn thiếu ${formatVnd(cashCalc.shortfall)} so với tổng tiền hóa đơn.`);
      return;
    }

    const res = onConfirm({
      ma_hoa_don: item.invoice.ma_hoa_don,
      phuong_thuc: method,
      so_tien_nhan: method === 'TienMat' ? parsedCash : amountDue,
      xuat_vat: issueVat,
      ten_cong_ty_vat: issueVat ? companyName.trim() : undefined,
      ma_so_thue_vat: issueVat ? taxCode.trim() : undefined,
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
              <Text style={typography.h2}>Thu tiền {item.tableName}</Text>
              <Text style={typography.caption}>
                {item.invoice.ma_hoa_don} · Ghi nhận ThuHoaDon vào Sổ quỹ Chủ
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Đóng hộp thoại thanh toán"
            >
              <X size={22} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {/* Tổng phải thu */}
            <View style={styles.dueBox}>
              <Text style={typography.captionBold}>SỐ TIỀN THỰC THU</Text>
              <Text style={[typography.hero, { color: colors.primary, fontSize: typeScale.xl }]}>
                {formatVnd(amountDue)}
              </Text>
            </View>

            {/* Chọn phương thức thanh toán */}
            <View style={styles.section}>
              <Text style={typography.smallBold}>Phương thức thanh toán</Text>
              <View style={styles.methodRow}>
                {METHODS.map((m) => {
                  const active = method === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => {
                        setMethod(m.id);
                        setErrorMsg(null);
                      }}
                      style={[styles.methodBtn, active && styles.methodBtnActive]}
                    >
                      {m.id === 'TienMat' ? (
                        <Banknote size={16} color={active ? colors.white : colors.inkSoft} />
                      ) : m.id === 'TheNganHang' ? (
                        <CreditCard size={16} color={active ? colors.white : colors.inkSoft} />
                      ) : (
                        <QrCode size={16} color={active ? colors.white : colors.inkSoft} />
                      )}
                      <Text style={[typography.captionBold, active && { color: colors.white }]}>
                        {m.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Nhập tiền mặt + gợi ý mệnh giá */}
            {method === 'TienMat' ? (
              <View style={styles.section}>
                <Text style={typography.smallBold}>Tiền khách đưa (VNĐ)</Text>
                <TextInput
                  value={cashInput}
                  onChangeText={(txt) => setCashInput(txt.replace(/[^\d]/g, ''))}
                  keyboardType="number-pad"
                  placeholder="Nhập số tiền nhận"
                  placeholderTextColor={colors.inkFaint}
                  style={styles.input}
                />
                <View style={styles.quickRow}>
                  {quickAmounts.map((amt) => (
                    <Pressable
                      key={amt}
                      onPress={() => setCashInput(String(amt))}
                      style={[
                        styles.quickChip,
                        parsedCash === amt && styles.quickChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          typography.captionBold,
                          parsedCash === amt && { color: colors.primary },
                        ]}
                      >
                        {formatVnd(amt)}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.changeBox}>
                  <Text style={[typography.small, { flex: 1, marginRight: spacing[2] }]}>
                    {cashCalc.sufficient ? 'Tiền thối lại khách' : 'Còn thiếu'}
                  </Text>
                  <Text
                    style={[
                      typography.tabular,
                      {
                        flexShrink: 0,
                        color: cashCalc.sufficient ? colors.stEmptyInk : colors.stServingInk,
                      },
                    ]}
                  >
                    {formatVnd(cashCalc.sufficient ? cashCalc.change : cashCalc.shortfall)}
                  </Text>
                </View>
              </View>
            ) : method === 'ChuyenKhoanQR' ? (
              <View style={styles.vietQrBox}>
                <View style={styles.inlineRow}>
                  <QrCode size={20} color={colors.goldInk} />
                  <Text style={[typography.smallBold, { color: colors.goldInk, flex: 1 }]}>
                    Thông tin chuyển khoản VietQR
                  </Text>
                </View>
                <Text style={typography.small}>
                  Ngân hàng: <Text style={typography.smallBold}>MB Bank (Quân Đội)</Text>
                </Text>
                <Text style={typography.small}>
                  Số tài khoản: <Text style={typography.tabular}>09018889999</Text> · ATELIER D&apos;ASIE
                </Text>
                <Text style={typography.small}>
                  Nội dung CK:{' '}
                  <Text style={typography.smallBold}>
                    ACRMS {item.invoice.ma_hoa_don} {item.maBan}
                  </Text>
                </Text>
                <Text style={typography.small}>
                  Số tiền đúng:{' '}
                  <Text style={[typography.tabular, { color: colors.primary }]}>
                    {formatVnd(amountDue)}
                  </Text>
                </Text>
              </View>
            ) : (
              <View style={styles.cardPosBox}>
                <Text style={typography.small}>
                  Quẹt thẻ Visa / Mastercard / Napas đúng số tiền{' '}
                  <Text style={typography.tabular}>{formatVnd(amountDue)}</Text> trên máy POS rồi
                  bấm xác nhận bên dưới.
                </Text>
              </View>
            )}

            {/* Công tắc Xuất hóa đơn đỏ VAT */}
            <View style={styles.vatCard}>
              <View style={styles.vatHeader}>
                <View style={styles.headerLeft}>
                  <Text style={typography.smallBold}>Xuất hóa đơn đỏ VAT (Khách đoàn)</Text>
                  <Text style={typography.caption}>
                    Nhập tên doanh nghiệp và MST 10 hoặc 13 chữ số
                  </Text>
                </View>
                <Switch
                  value={issueVat}
                  onValueChange={setIssueVat}
                  trackColor={{ false: colors.lineStrong, true: colors.gold }}
                  thumbColor={colors.white}
                />
              </View>

              {issueVat ? (
                <View style={styles.vatFields}>
                  <TextInput
                    value={companyName}
                    onChangeText={setCompanyName}
                    placeholder="Tên công ty / Đơn vị nhận hóa đơn *"
                    placeholderTextColor={colors.inkFaint}
                    style={styles.input}
                  />
                  <TextInput
                    value={taxCode}
                    onChangeText={setTaxCode}
                    placeholder="Mã số thuế (vd: 0401987654 hoặc 0300465937-005) *"
                    placeholderTextColor={colors.inkFaint}
                    keyboardType="numbers-and-punctuation"
                    style={styles.input}
                  />
                </View>
              ) : null}
            </View>

            {errorMsg ? (
              <View style={styles.errorBox}>
                <Text style={[typography.caption, { color: colors.stServingInk }]}>{errorMsg}</Text>
              </View>
            ) : null}
          </ScrollView>

          <AppButton
            label="Hoàn tất thu tiền & Ghi Sổ quỹ"
            variant="success"
            icon={<CheckCircle2 size={16} color={colors.white} />}
            onPress={handleConfirm}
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
  dueBox: {
    backgroundColor: colors.paperWarm,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: radius.xl,
    padding: spacing[4],
    alignItems: 'center',
    gap: spacing[1],
  },
  section: {
    gap: spacing[2],
  },
  methodRow: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  methodBtn: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.paper,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[1],
    paddingHorizontal: spacing[2],
  },
  methodBtnActive: {
    backgroundColor: colors.chrome,
    borderColor: colors.chrome,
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
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
  },
  quickChip: {
    backgroundColor: colors.paper,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
  quickChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  changeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.sunken,
    borderRadius: radius.md,
    padding: spacing[3],
  },
  vietQrBox: {
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.gold,
    borderRadius: radius.lg,
    padding: spacing[4],
    gap: spacing[2],
  },
  cardPosBox: {
    backgroundColor: colors.infoSoft,
    borderWidth: 1,
    borderColor: colors.info,
    borderRadius: radius.lg,
    padding: spacing[3],
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  vatCard: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.xl,
    padding: spacing[3],
    gap: spacing[3],
  },
  vatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  vatFields: {
    gap: spacing[2],
  },
  errorBox: {
    backgroundColor: colors.stServingSoft,
    borderWidth: 1,
    borderColor: colors.stServing,
    borderRadius: radius.md,
    padding: spacing[3],
  },
});
