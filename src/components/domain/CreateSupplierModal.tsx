import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Building2 } from 'lucide-react-native';
import type { CreateSupplierInput } from '@/domain/managementRules';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';

interface CreateSupplierModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateSupplierInput) => Promise<{ ok: boolean; message: string }>;
}

export function CreateSupplierModal({ visible, onClose, onSubmit }: CreateSupplierModalProps) {
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [openingDebt, setOpeningDebt] = useState('0');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const wasVisible = useRef(false);

  useEffect(() => {
    const opened = visible && !wasVisible.current;
    wasVisible.current = visible;
    if (!opened) return;
    setName('');
    setContact('');
    setPhone('');
    setCode('');
    setAddress('');
    setBankAccount('');
    setOpeningDebt('0');
    setErrorMsg(null);
  }, [visible]);

  const handleConfirm = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    const cleanedDebt = openingDebt.replace(/[^\d]/g, '');
    const res = await onSubmit({
      ma_nha_cung_cap: code.trim() || undefined,
      ten_nha_cung_cap: name.trim(),
      nguoi_lien_he: contact.trim(),
      so_dien_thoai: phone.trim(),
      dia_chi: address.trim() || null,
      so_tai_khoan: bankAccount.trim() || null,
      cong_no_hien_tai: cleanedDebt ? Number(cleanedDebt) : 0,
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
      title="Thêm nhà cung cấp mới"
      subtitle="Thêm vào danh mục nhà cung cấp để dùng ngay khi nhập kho và theo dõi công nợ."
      maxHeight="88%"
      closeAccessibilityLabel="Đóng thêm nhà cung cấp"
      onClose={onClose}
      footer={
        <AppButton
          label="Lưu nhà cung cấp"
          variant="primary"
          loading={submitting}
          icon={<Building2 size={16} color={colors.white} />}
          onPress={handleConfirm}
          fullWidth
        />
      }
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
          <Text style={typography.captionBold}>Tên nhà cung cấp *</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="VD: Công ty Hải Sản Biển Đông"
            placeholderTextColor={colors.inkFaint}
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={typography.captionBold}>Người liên hệ *</Text>
          <TextInput
            value={contact}
            onChangeText={setContact}
            placeholder="VD: Ông Trần Quốc Tuấn"
            placeholderTextColor={colors.inkFaint}
            style={styles.input}
          />
        </View>

        <View style={styles.row}>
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
            <Text style={typography.captionBold}>Mã NCC (tùy chọn)</Text>
            <TextInput
              value={code}
              onChangeText={setCode}
              autoCapitalize="characters"
              placeholder="Tự sinh NCC-03"
              placeholderTextColor={colors.inkFaint}
              style={styles.input}
            />
          </View>
        </View>

        <View style={styles.field}>
          <Text style={typography.captionBold}>Địa chỉ (tùy chọn)</Text>
          <TextInput
            value={address}
            onChangeText={setAddress}
            placeholder="VD: 142 Hùng Vương, Hải Châu, Đà Nẵng"
            placeholderTextColor={colors.inkFaint}
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={typography.captionBold}>Số tài khoản ngân hàng (tùy chọn)</Text>
          <TextInput
            value={bankAccount}
            onChangeText={setBankAccount}
            placeholder="VD: Vietcombank - 0041000888999"
            placeholderTextColor={colors.inkFaint}
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={typography.captionBold}>Công nợ đầu kỳ (VNĐ)</Text>
          <TextInput
            value={openingDebt}
            onChangeText={(txt) => setOpeningDebt(txt.replace(/[^\d]/g, ''))}
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor={colors.inkFaint}
            style={styles.input}
          />
        </View>
      </ScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: spacing[3],
    paddingBottom: spacing[2],
  },
  errorBox: {
    backgroundColor: colors.stServingSoft,
    borderWidth: 1,
    borderColor: colors.stServing,
    borderRadius: radius.md,
    padding: spacing[3],
  },
  field: {
    gap: spacing[1],
  },
  row: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  flexOne: {
    flex: 1,
  },
  input: {
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.paper,
    paddingHorizontal: spacing[3],
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.sm,
    color: colors.ink,
  },
});
