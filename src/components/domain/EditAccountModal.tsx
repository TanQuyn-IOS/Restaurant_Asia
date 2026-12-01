import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyRound } from 'lucide-react-native';
import type { DatabaseSnapshot, TaiKhoan } from '@/types/database';
import { getRoleLabel } from '@/domain/businessRules';
import type { UpdateAccountInput } from '@/domain/managementRules';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';

interface EditAccountModalProps {
  visible: boolean;
  account: TaiKhoan | null;
  staffName: string;
  snapshot: DatabaseSnapshot;
  onClose: () => void;
  onSubmit: (
    maTaiKhoan: string,
    payload: UpdateAccountInput,
  ) => Promise<{ ok: boolean; message: string }>;
}

export function EditAccountModal({
  visible,
  account,
  staffName,
  snapshot,
  onClose,
  onSubmit,
}: EditAccountModalProps) {
  const assignableRoles = useMemo(
    () =>
      snapshot.tbl_vai_tro.filter(
        (r) => r.ten_vai_tro !== 'GuestQR' && r.ten_vai_tro !== 'Owner',
      ),
    [snapshot.tbl_vai_tro],
  );

  const [roleId, setRoleId] = useState('');
  const [locked, setLocked] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const wasVisible = useRef(false);

  useEffect(() => {
    const opened = visible && !wasVisible.current;
    wasVisible.current = visible;
    if (!opened || !account) return;
    setRoleId(account.ma_vai_tro);
    setLocked(account.trang_thai_khoa);
    setNewPassword('');
    setErrorMsg(null);
  }, [visible, account]);

  if (!account) return null;

  const handleConfirm = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    const res = await onSubmit(account.ma_tai_khoan, {
      ma_vai_tro: roleId,
      trang_thai_khoa: locked,
      new_password: newPassword.trim() || undefined,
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
      title={`Cập nhật tài khoản @${account.ten_dang_nhap}`}
      subtitle={`Nhân sự: ${staffName} · Gọi PATCH /api/v1/accounts/${account.ma_tai_khoan}`}
      maxHeight="86%"
      closeAccessibilityLabel="Đóng cập nhật tài khoản"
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
          <Text style={typography.captionBold}>Vai trò phân quyền RBAC *</Text>
          <Text style={typography.caption}>
            Không cho phép nâng quyền lên Chủ nhà hàng (Owner) để bảo toàn phân quyền.
          </Text>
          <View style={styles.chipWrap}>
            {assignableRoles.map((r) => (
              <Pressable
                key={r.ma_vai_tro}
                onPress={() => setRoleId(r.ma_vai_tro)}
                style={[styles.chip, roleId === r.ma_vai_tro && styles.chipActive]}
              >
                <Text
                  style={[
                    typography.captionBold,
                    roleId === r.ma_vai_tro && { color: colors.white },
                  ]}
                >
                  {getRoleLabel(r.ten_vai_tro)}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={typography.captionBold}>Trạng thái đăng nhập</Text>
          <View style={styles.row}>
            <Pressable
              onPress={() => setLocked(false)}
              style={[styles.chip, styles.flexOne, !locked && styles.chipSuccess]}
            >
              <Text style={[typography.captionBold, !locked && { color: colors.white }]}>
                Cho phép hoạt động
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setLocked(true)}
              style={[styles.chip, styles.flexOne, locked && styles.chipDanger]}
            >
              <Text style={[typography.captionBold, locked && { color: colors.white }]}>
                Khóa đăng nhập
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.field}>
          <Text style={typography.captionBold}>Đặt lại mật khẩu mới (để trống nếu giữ nguyên)</Text>
          <TextInput
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            placeholder="Tối thiểu 6 ký tự"
            placeholderTextColor={colors.inkFaint}
            style={styles.input}
          />
        </View>

        <AppButton
          label="Lưu cập nhật tài khoản"
          variant="primary"
          loading={submitting}
          icon={<KeyRound size={16} color={colors.white} />}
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
  chipSuccess: {
    backgroundColor: colors.stEmpty,
    borderColor: colors.stEmpty,
  },
  chipDanger: {
    backgroundColor: colors.stServing,
    borderColor: colors.stServing,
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
