import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Flame, Minus, Plus, Send, Trash2, X } from 'lucide-react-native';
import type { MonAn } from '@/types/database';
import { formatVnd } from '@/domain/businessRules';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';

export interface CartDraftItem {
  dish: MonAn;
  so_luong: number;
  muc_do_cay_yc: 0 | 1 | 2 | 3;
  ghi_chu_mon: string;
}

interface CartSheetModalProps {
  visible: boolean;
  title: string;
  items: CartDraftItem[];
  onClose: () => void;
  onUpdateQty: (maMonAn: string, delta: number) => void;
  onUpdateSpicy: (maMonAn: string, spicy: 0 | 1 | 2 | 3) => void;
  onUpdateNote: (maMonAn: string, note: string) => void;
  onClearCart: () => void;
  onSubmitOrder: () => void;
}

const SPICY_LEVELS: (0 | 1 | 2 | 3)[] = [0, 1, 2, 3];

export function CartSheetModal({
  visible,
  title,
  items,
  onClose,
  onUpdateQty,
  onUpdateSpicy,
  onUpdateNote,
  onClearCart,
  onSubmitOrder,
}: CartSheetModalProps) {
  const totalAmount = items.reduce((sum, i) => sum + i.dish.don_gia * i.so_luong, 0);
  const totalUnits = items.reduce((sum, i) => sum + i.so_luong, 0);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0, marginRight: spacing[2] }}>
              <Text style={typography.h2}>{title}</Text>
              <Text style={typography.caption}>{totalUnits} phần ăn chờ đẩy xuống Bếp KDS</Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Đóng giỏ hàng"
            >
              <X size={22} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView
            nestedScrollEnabled
            persistentScrollbar
            showsVerticalScrollIndicator
            style={styles.list}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
          >
            {items.map((item) => (
              <View key={item.dish.ma_mon_an} style={styles.itemCard}>
                <View style={styles.itemTop}>
                  <View style={styles.itemInfo}>
                    <Text style={typography.smallBold}>{item.dish.ten_mon_an}</Text>
                    <Text style={[typography.tabular, { color: colors.primary }]}>
                      {formatVnd(item.dish.don_gia * item.so_luong)}
                    </Text>
                  </View>

                  <View style={styles.stepper}>
                    <Pressable
                      onPress={() => onUpdateQty(item.dish.ma_mon_an, -1)}
                      style={styles.stepBtn}
                    >
                      <Minus size={14} color={colors.ink} />
                    </Pressable>
                    <Text style={[typography.tabular, styles.qty]}>{item.so_luong}</Text>
                    <Pressable
                      onPress={() => onUpdateQty(item.dish.ma_mon_an, 1)}
                      style={[styles.stepBtn, styles.stepBtnActive]}
                    >
                      <Plus size={14} color={colors.white} />
                    </Pressable>
                  </View>
                </View>

                <View style={styles.spicyRow}>
                  <View style={styles.spicyLabel}>
                    <Flame size={14} color={colors.primary} />
                    <Text style={typography.captionBold}>Độ cay:</Text>
                  </View>
                  <View style={styles.spicyChips}>
                    {SPICY_LEVELS.map((lvl) => {
                      const active = item.muc_do_cay_yc === lvl;
                      return (
                        <Pressable
                          key={lvl}
                          onPress={() => onUpdateSpicy(item.dish.ma_mon_an, lvl)}
                          style={[styles.spicyChip, active && styles.spicyChipActive]}
                        >
                          <Text
                            style={[
                              typography.captionBold,
                              active && { color: colors.white },
                            ]}
                          >
                            {lvl === 0 ? 'Không cay' : `Cấp ${lvl}`}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <TextInput
                  value={item.ghi_chu_mon}
                  onChangeText={(text) => onUpdateNote(item.dish.ma_mon_an, text)}
                  placeholder="Ghi chú khẩu vị (vd: ít hành, không rau mùi, nước chấm riêng...)"
                  placeholderTextColor={colors.inkFaint}
                  style={styles.noteInput}
                />
              </View>
            ))}
          </ScrollView>

          <View style={styles.footer}>
            <View style={styles.totalRow}>
              <Text style={[typography.smallMedium, { flex: 1 }]}>Tạm tính lượt gọi này</Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.72}
                style={[
                  typography.metric,
                  { color: colors.primary, flexShrink: 0, maxWidth: '58%', textAlign: 'right' },
                ]}
              >
                {formatVnd(totalAmount)}
              </Text>
            </View>

            <View style={styles.footerBtns}>
              <AppButton
                label="Xóa giỏ"
                variant="secondary"
                icon={<Trash2 size={15} color={colors.inkSoft} />}
                onPress={onClearCart}
              />
              <AppButton
                label="Gửi xuống Bếp KDS"
                variant="primary"
                icon={<Send size={15} color={colors.white} />}
                onPress={onSubmitOrder}
                disabled={items.length === 0}
                style={styles.submitBtn}
              />
            </View>
          </View>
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
    paddingTop: spacing[4],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[5],
    paddingBottom: spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    padding: spacing[4],
    gap: spacing[3],
  },
  itemCard: {
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing[3],
    gap: spacing[2],
  },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  itemInfo: {
    flex: 1,
    gap: 2,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.sunken,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  qty: {
    minWidth: 20,
    textAlign: 'center',
  },
  spicyRow: {
    gap: spacing[2],
  },
  spicyLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
  },
  spicyChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[1] + 2,
  },
  spicyChip: {
    paddingHorizontal: spacing[2] + 2,
    paddingVertical: spacing[1] + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.sunken,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  spicyChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  noteInput: {
    minHeight: touchTarget.compactHeight - 4,
    backgroundColor: colors.sunken,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: spacing[3],
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.xs,
    color: colors.ink,
  },
  footer: {
    backgroundColor: colors.paper,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    padding: spacing[4],
    paddingBottom: spacing[6],
    gap: spacing[3],
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footerBtns: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  submitBtn: {
    flex: 1,
  },
});
