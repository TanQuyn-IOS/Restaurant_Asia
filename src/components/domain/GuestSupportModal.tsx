import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { BellRing, Droplets, ReceiptText, Sparkles, UserRound, X } from 'lucide-react-native';
import type { GuestRequestType } from '@/types/database';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';

interface GuestSupportModalProps {
  visible: boolean;
  tableName: string;
  onClose: () => void;
  onSendRequest: (type: GuestRequestType, note: string) => void;
}

const REQUEST_OPTIONS: {
  type: GuestRequestType;
  label: string;
  subtitle: string;
  renderIcon: (active: boolean) => React.ReactNode;
}[] = [
  {
    type: 'GoiNuocLoc',
    label: 'Gọi nước lọc',
    subtitle: 'Mang thêm nước uống & đá',
    renderIcon: (active) => <Droplets size={20} color={active ? colors.white : colors.info} />,
  },
  {
    type: 'GoiKhanLanh',
    label: 'Gọi khăn lạnh',
    subtitle: 'Thêm khăn giấy / khăn ướt',
    renderIcon: (active) => <Sparkles size={20} color={active ? colors.white : colors.stEmpty} />,
  },
  {
    type: 'YeuCauKiemBill',
    label: 'Kiểm Bill thanh toán',
    subtitle: 'Phục vụ mang bảng kê ra bàn',
    renderIcon: (active) => (
      <ReceiptText size={20} color={active ? colors.white : colors.stBilling} />
    ),
  },
  {
    type: 'GapPhucVu',
    label: 'Gặp nhân viên phục vụ',
    subtitle: 'Hỗ trợ trực tiếp tại bàn',
    renderIcon: (active) => <UserRound size={20} color={active ? colors.white : colors.primary} />,
  },
];

export function GuestSupportModal({
  visible,
  tableName,
  onClose,
  onSendRequest,
}: GuestSupportModalProps) {
  const [selected, setSelected] = useState<GuestRequestType>('GoiNuocLoc');
  const [note, setNote] = useState('');

  const handleSubmit = () => {
    onSendRequest(selected, note.trim());
    setNote('');
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0, marginRight: spacing[2] }}>
              <Text style={typography.h2}>Gọi hỗ trợ tại bàn</Text>
              <Text style={typography.caption}>{tableName} · Tín hiệu gửi thẳng đến Phục vụ</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <X size={22} color={colors.ink} />
            </Pressable>
          </View>

          <View style={styles.grid}>
            {REQUEST_OPTIONS.map((opt) => {
              const active = selected === opt.type;
              return (
                <Pressable
                  key={opt.type}
                  onPress={() => setSelected(opt.type)}
                  style={[styles.optionCard, active && styles.optionCardActive]}
                >
                  <View style={[styles.iconWrap, active && styles.iconWrapActive]}>
                    {opt.renderIcon(active)}
                  </View>
                  <Text
                    style={[typography.smallBold, active && { color: colors.white }]}
                    numberOfLines={1}
                  >
                    {opt.label}
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      active && { color: colors.primarySoft },
                    ]}
                    numberOfLines={1}
                  >
                    {opt.subtitle}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Ghi chú thêm (vd: xin 2 ly đá, thêm chén đũa...)"
            placeholderTextColor={colors.inkFaint}
            style={styles.input}
          />

          <AppButton
            label="Gửi yêu cầu ngay"
            icon={<BellRing size={16} color={colors.white} />}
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
    backgroundColor: colors.canvas,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    padding: spacing[5],
    paddingBottom: spacing[8],
    gap: spacing[4],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  grid: {
    gap: spacing[2],
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing[3],
    minHeight: touchTarget.minHeight,
  },
  optionCardActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.sunken,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: {
    backgroundColor: colors.primaryHover,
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
});
