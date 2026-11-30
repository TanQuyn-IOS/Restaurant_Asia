import { useEffect, useState, type FormEvent } from 'react';
import { Check, Eye, EyeOff, UserPlus } from 'lucide-react';
import { ROLE_META } from '@/lib/labels';
import {
  ROLE_DEFAULT_SHIFT_SALARY,
  type CreateStaffAccountInput,
  type StaffAccountFormErrors,
} from '@/lib/staffAccount';
import type { RoleCode, VaiTro } from '@/types/database';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Form';
import { Modal } from '@/components/ui/Overlay';

interface AddStaffAccountModalProps {
  open: boolean;
  onClose: () => void;
  roles: VaiTro[];
  onSubmit: (payload: CreateStaffAccountInput) => Promise<{
    ok: boolean;
    error?: string;
    fieldErrors?: StaffAccountFormErrors;
  }>;
}

interface StaffFormState {
  ho_ten: string;
  ma_vai_tro: string;
  so_dien_thoai: string;
  cccd: string;
  ngay_sinh: string;
  luong_co_ban_ca: string;
  ten_dang_nhap: string;
  mat_khau: string;
  xac_nhan_mat_khau: string;
}

function getDefaultSalaryForRole(roles: VaiTro[], maVaiTro: string): string {
  const found = roles.find((r) => r.ma_vai_tro === maVaiTro);
  if (found && found.ten_vai_tro !== 'GuestQR') {
    const role = found.ten_vai_tro as Exclude<RoleCode, 'GuestQR'>;
    return String(ROLE_DEFAULT_SHIFT_SALARY[role]);
  }
  return '220000';
}

function createInitialState(roles: VaiTro[]): StaffFormState {
  const defaultRoleId =
    roles.find((r) => r.ten_vai_tro === 'Waitstaff')?.ma_vai_tro ??
    roles[0]?.ma_vai_tro ??
    'ROLE-WAITSTAFF';
  return {
    ho_ten: '',
    ma_vai_tro: defaultRoleId,
    so_dien_thoai: '',
    cccd: '',
    ngay_sinh: '2000-01-15',
    luong_co_ban_ca: getDefaultSalaryForRole(roles, defaultRoleId),
    ten_dang_nhap: '',
    mat_khau: '',
    xac_nhan_mat_khau: '',
  };
}

export function AddStaffAccountModal({
  open,
  onClose,
  roles,
  onSubmit,
}: AddStaffAccountModalProps) {
  const selectableRoles = roles.filter((r) => r.ten_vai_tro !== 'GuestQR');
  const [values, setValues] = useState<StaffFormState>(() => createInitialState(selectableRoles));
  const [salaryTouched, setSalaryTouched] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<StaffAccountFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setValues(createInitialState(selectableRoles));
      setSalaryTouched(false);
      setShowPassword(false);
      setErrors({});
      setFormError(null);
      setSubmitting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const updateField = <K extends keyof StaffFormState>(key: K, value: StaffFormState[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (key in errors) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
    if (formError) setFormError(null);
  };

  const handleRoleChange = (maVaiTro: string) => {
    setValues((prev) => ({
      ...prev,
      ma_vai_tro: maVaiTro,
      luong_co_ban_ca: salaryTouched
        ? prev.luong_co_ban_ca
        : getDefaultSalaryForRole(selectableRoles, maVaiTro),
    }));
    setErrors((prev) => ({ ...prev, ma_vai_tro: undefined }));
    if (formError) setFormError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const result = await onSubmit({
        ho_ten: values.ho_ten,
        ma_vai_tro: values.ma_vai_tro,
        so_dien_thoai: values.so_dien_thoai,
        cccd: values.cccd,
        ngay_sinh: values.ngay_sinh,
        luong_co_ban_ca: Number(values.luong_co_ban_ca),
        ten_dang_nhap: values.ten_dang_nhap,
        mat_khau: values.mat_khau,
        xac_nhan_mat_khau: values.xac_nhan_mat_khau,
      });

      if (!result.ok) {
        if (result.fieldErrors) {
          setErrors(result.fieldErrors);
        }
        setFormError(result.error || 'Không thể tạo tài khoản nhân sự.');
        return;
      }

      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      icon={<UserPlus size={20} />}
      title="Thêm nhân viên & tài khoản mới"
      description="Tạo đồng thời hồ sơ nhân sự và tài khoản đăng nhập nội bộ theo vai trò RBAC."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Hủy bỏ
          </Button>
          <Button
            type="submit"
            form="add-staff-account-form"
            variant="primary"
            icon={<Check size={16} />}
            loading={submitting}
          >
            Tạo tài khoản nhân sự
          </Button>
        </>
      }
    >
      <form id="add-staff-account-form" onSubmit={handleSubmit} className="space-y-5" noValidate>
        {formError && (
          <div
            role="alert"
            className="rounded-lg border border-st-serving/40 bg-st-serving-soft px-3.5 py-2.5 text-xs text-st-serving-ink"
          >
            {formError}
          </div>
        )}

        <div className="space-y-3">
          <p className="text-xs font-medium tracking-wider text-ink-muted uppercase">
            Hồ sơ nhân viên
          </p>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Họ và tên *" error={errors.ho_ten}>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  data-autofocus
                  aria-describedby={describedBy}
                  invalid={invalid}
                  placeholder="VD: Trần Minh Khôi"
                  value={values.ho_ten}
                  onChange={(e) => updateField('ho_ten', e.target.value)}
                />
              )}
            </Field>

            <Field label="Vai trò RBAC *" error={errors.ma_vai_tro}>
              {({ id, describedBy, invalid }) => (
                <Select
                  id={id}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  value={values.ma_vai_tro}
                  onChange={(e) => handleRoleChange(e.target.value)}
                >
                  {selectableRoles.map((role) => (
                    <option key={role.ma_vai_tro} value={role.ma_vai_tro}>
                      {ROLE_META[role.ten_vai_tro].label} ({role.ma_vai_tro})
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            <Field label="Số điện thoại *" error={errors.so_dien_thoai}>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  type="tel"
                  aria-describedby={describedBy}
                  invalid={invalid}
                  placeholder="0905123456"
                  value={values.so_dien_thoai}
                  onChange={(e) => updateField('so_dien_thoai', e.target.value)}
                />
              )}
            </Field>

            <Field label="Số CCCD / CMND *" error={errors.cccd}>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  inputMode="numeric"
                  aria-describedby={describedBy}
                  invalid={invalid}
                  placeholder="048200012345"
                  value={values.cccd}
                  onChange={(e) => updateField('cccd', e.target.value)}
                />
              )}
            </Field>

            <Field label="Ngày sinh *" error={errors.ngay_sinh}>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  type="date"
                  aria-describedby={describedBy}
                  invalid={invalid}
                  value={values.ngay_sinh}
                  onChange={(e) => updateField('ngay_sinh', e.target.value)}
                />
              )}
            </Field>

            <Field
              label="Lương cơ bản / ca (VNĐ) *"
              hint="Dùng tính bảng lương tự động theo ca làm việc."
              error={errors.luong_co_ban_ca}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  type="number"
                  min={10000}
                  step={10000}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  value={values.luong_co_ban_ca}
                  onChange={(e) => {
                    setSalaryTouched(true);
                    updateField('luong_co_ban_ca', e.target.value);
                  }}
                />
              )}
            </Field>
          </div>
        </div>

        <div className="space-y-3 border-t border-line pt-4">
          <p className="text-xs font-medium tracking-wider text-ink-muted uppercase">
            Tài khoản đăng nhập nội bộ
          </p>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field
              label="Tên đăng nhập *"
              hint="Chữ thường, số, dấu chấm hoặc gạch dưới (VD: waiter.khoi)."
              error={errors.ten_dang_nhap}
              className="sm:col-span-2"
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  autoComplete="off"
                  aria-describedby={describedBy}
                  invalid={invalid}
                  placeholder="waiter.khoi"
                  value={values.ten_dang_nhap}
                  onChange={(e) => updateField('ten_dang_nhap', e.target.value)}
                />
              )}
            </Field>

            <Field
              label="Mật khẩu ban đầu *"
              hint="Tối thiểu 6 ký tự; nhân viên có thể tự đổi sau khi đăng nhập."
              error={errors.mat_khau}
            >
              {({ id, describedBy, invalid }) => (
                <div className="relative">
                  <Input
                    id={id}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    aria-describedby={describedBy}
                    invalid={invalid}
                    placeholder="Nhập mật khẩu ban đầu"
                    value={values.mat_khau}
                    onChange={(e) => updateField('mat_khau', e.target.value)}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-ink-muted transition-colors hover:text-ink"
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              )}
            </Field>

            <Field label="Xác nhận mật khẩu *" error={errors.xac_nhan_mat_khau}>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  aria-describedby={describedBy}
                  invalid={invalid}
                  placeholder="Nhập lại mật khẩu"
                  value={values.xac_nhan_mat_khau}
                  onChange={(e) => updateField('xac_nhan_mat_khau', e.target.value)}
                />
              )}
            </Field>
          </div>
        </div>
      </form>
    </Modal>
  );
}
