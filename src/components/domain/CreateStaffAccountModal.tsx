import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { UserPlus, X } from 'lucide-react-native';
import type { DatabaseSnapshot, RoleCode } from '@/types/database';
import {
  ROLE_DEFAULT_SHIFT_SALARY,
  type CreateStaffAccountInput,
  type StaffAccountFormErrors,
} from '@/domain/ownerFinance';
import { getRoleLabel } from '@/domain/businessRules';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';

interface CreateStaffAccountModalProps {
  visible: boolean;
  snapshot: DatabaseSnapshot;
  onClose: () => void;
  onSubmit: (payload: CreateStaffAccountInput) => Promise<{
    ok: boolean;
    message: string;
    fieldErrors?: StaffAccountFormErrors;
  }>;
}

export function CreateStaffAccountModal({
  visible,
  snapshot,
  onClose,
  onSubmit,
}: CreateStaffAccountModalProps) {
  const staffRoles = useMemo(
    () =>
      snapshot.tbl_vai_tro.filter(
        (r) => r.ten_vai_tro !== 'GuestQR' && r.ten_vai_tro !== 'Owner',
      ),
    [snapshot.tbl_vai_tro],
  );

  const [hoTen, setHoTen] = useState('');
  const [phone, setPhone] = useState('');
  const [cccd, setCccd] = useState('');
  const [birthDate, setBirthDate] = useState('2000-06-15');
  const [roleId, setRoleId] = useState('');
  const [salary, setSalary] = useState('220000');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<StaffAccountFormErrors>({});
  const wasVisibleRef = useRef(false);

  useEffect(() => {
    const justOpened = visible && !wasVisibleRef.current;
    wasVisibleRef.current = visible;
    if (!justOpened) return;
    const defaultRole =
      staffRoles.find((r) => r.ten_vai_tro === 'Waitstaff') ?? staffRoles[0];
    setHoTen('');
    setPhone('');
    setCccd('');
    setBirthDate('2000-06-15');
    setRoleId(defaultRole?.ma_vai_tro ?? '');
    const roleKey = (defaultRole?.ten_vai_tro ?? 'Waitstaff') as Exclude<RoleCode, 'GuestQR'>;
    setSalary(String(ROLE_DEFAULT_SHIFT_SALARY[roleKey] ?? 220000));
    setUsername('');
    setPassword('');
    setConfirmPassword('');
    setErrorMsg(null);
    setFieldErrors({});
  }, [visible, staffRoles]);

  const handlePickRole = (maVaiTro: string, roleCode: RoleCode) => {
    setRoleId(maVaiTro);
    if (roleCode !== 'GuestQR') {
      setSalary(String(ROLE_DEFAULT_SHIFT_SALARY[roleCode]));
    }
  };

  const handleSubmit = async () => {
    setErrorMsg(null);
    setFieldErrors({});
    setSubmitting(true);
    const res = await onSubmit({
      ho_ten: hoTen.trim(),
      so_dien_thoai: phone.trim(),
      cccd: cccd.trim(),
      ngay_sinh: birthDate.trim(),
      ma_vai_tro: roleId,
      luong_co_ban_ca: Number(salary.replace(/\D/g, '')) || 0,
      ten_dang_nhap: username.trim().toLowerCase(),
      mat_khau: password,
      xac_nhan_mat_khau: confirmPassword,
    });
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.message);
      if (res.fieldErrors) setFieldErrors(res.fieldErrors);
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
              <Text style={typography.h2}>Cấp mới tài khoản nhân viên</Text>
              <Text style={typography.caption}>
                Gọi POST /api/v1/staff tạo hồ sơ nhân sự và tài khoản đăng nhập ngay lập tức
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <X size={22} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <View style={styles.section}>
              <Text style={typography.smallBold}>Vai trò RBAC *</Text>
              <View style={styles.chipWrap}>
                {staffRoles.map((role) => {
                  const active = roleId === role.ma_vai_tro;
                  return (
                    <Pressable
                      key={role.ma_vai_tro}
                      onPress={() => handlePickRole(role.ma_vai_tro, role.ten_vai_tro)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[typography.captionBold, active && { color: colors.white }]}>
                        {getRoleLabel(role.ten_vai_tro)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {fieldErrors.ma_vai_tro ? (
                <Text style={styles.fieldErr}>{fieldErrors.ma_vai_tro}</Text>
              ) : null}
            </View>

            <View style={styles.section}>
              <Text style={typography.captionBold}>Họ và tên *</Text>
              <TextInput
                value={hoTen}
                onChangeText={setHoTen}
                placeholder="vd: Trần Minh Khang"
                placeholderTextColor={colors.inkFaint}
                style={styles.input}
              />
              {fieldErrors.ho_ten ? <Text style={styles.fieldErr}>{fieldErrors.ho_ten}</Text> : null}
            </View>

            <View style={styles.row}>
              <View style={styles.half}>
                <Text style={typography.captionBold}>Số điện thoại *</Text>
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="0905112233"
                  placeholderTextColor={colors.inkFaint}
                  keyboardType="phone-pad"
                  style={styles.input}
                />
                {fieldErrors.so_dien_thoai ? (
                  <Text style={styles.fieldErr}>{fieldErrors.so_dien_thoai}</Text>
                ) : null}
              </View>
              <View style={styles.half}>
                <Text style={typography.captionBold}>Số CCCD (9/12 số) *</Text>
                <TextInput
                  value={cccd}
                  onChangeText={setCccd}
                  placeholder="048099112233"
                  placeholderTextColor={colors.inkFaint}
                  keyboardType="number-pad"
                  style={styles.input}
                />
                {fieldErrors.cccd ? <Text style={styles.fieldErr}>{fieldErrors.cccd}</Text> : null}
              </View>
            </View>

            <View style={styles.row}>
              <View style={styles.half}>
                <Text style={typography.captionBold}>Ngày sinh (YYYY-MM-DD)</Text>
                <TextInput
                  value={birthDate}
                  onChangeText={setBirthDate}
                  placeholder="2000-06-15"
                  placeholderTextColor={colors.inkFaint}
                  style={styles.input}
                />
                {fieldErrors.ngay_sinh ? (
                  <Text style={styles.fieldErr}>{fieldErrors.ngay_sinh}</Text>
                ) : null}
              </View>
              <View style={styles.half}>
                <Text style={typography.captionBold}>Lương cơ bản / ca (VNĐ)</Text>
                <TextInput
                  value={salary}
                  onChangeText={(txt) => setSalary(txt.replace(/\D/g, ''))}
                  keyboardType="number-pad"
                  style={styles.input}
                />
                {fieldErrors.luong_co_ban_ca ? (
                  <Text style={styles.fieldErr}>{fieldErrors.luong_co_ban_ca}</Text>
                ) : null}
              </View>
            </View>

            <View style={styles.section}>
              <Text style={typography.captionBold}>Tên đăng nhập *</Text>
              <TextInput
                value={username}
                onChangeText={setUsername}
                placeholder="vd: waiter.khang"
                placeholderTextColor={colors.inkFaint}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
              {fieldErrors.ten_dang_nhap ? (
                <Text style={styles.fieldErr}>{fieldErrors.ten_dang_nhap}</Text>
              ) : null}
            </View>

            <View style={styles.row}>
              <View style={styles.half}>
                <Text style={typography.captionBold}>Mật khẩu (≥ 6 ký tự) *</Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••"
                  placeholderTextColor={colors.inkFaint}
                  secureTextEntry
                  autoCapitalize="none"
                  style={styles.input}
                />
                {fieldErrors.mat_khau ? (
                  <Text style={styles.fieldErr}>{fieldErrors.mat_khau}</Text>
                ) : null}
              </View>
              <View style={styles.half}>
                <Text style={typography.captionBold}>Xác nhận mật khẩu *</Text>
                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="••••••"
                  placeholderTextColor={colors.inkFaint}
                  secureTextEntry
                  autoCapitalize="none"
                  style={styles.input}
                />
                {fieldErrors.xac_nhan_mat_khau ? (
                  <Text style={styles.fieldErr}>{fieldErrors.xac_nhan_mat_khau}</Text>
                ) : null}
              </View>
            </View>

            {errorMsg ? (
              <View style={styles.errorBox}>
                <Text style={[typography.caption, { color: colors.stServingInk }]}>{errorMsg}</Text>
              </View>
            ) : null}
          </ScrollView>

          <AppButton
            label={submitting ? 'Đang tạo tài khoản...' : 'Tạo hồ sơ & Cấp tài khoản'}
            variant="primary"
            loading={submitting}
            icon={<UserPlus size={16} color={colors.white} />}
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
    maxHeight: '92%',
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
    gap: spacing[1],
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
    marginTop: 4,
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
  fieldErr: {
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.xs,
    color: colors.stServingInk,
  },
  errorBox: {
    backgroundColor: colors.stServingSoft,
    borderWidth: 1,
    borderColor: colors.stServing,
    borderRadius: radius.md,
    padding: spacing[3],
  },
});
