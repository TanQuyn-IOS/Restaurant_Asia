import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, UserPlus } from 'lucide-react';
import type { NhanVien, TaiKhoan, VaiTro } from '@/types/database';
import type { ActionOutcome } from '@/store/useRestaurantStore';
import { Modal } from '@/components/ui/Overlay';
import { Field, Input, Select } from '@/components/ui/Form';
import { Button } from '@/components/ui/Button';

export type PublicTaiKhoan = Omit<TaiKhoan, 'mat_khau_hash'>;

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  editingAccount?: PublicTaiKhoan | null;
  staff: NhanVien[];
  roles: VaiTro[];
  existingAccounts: PublicTaiKhoan[];
  onCreate: (payload: {
    ten_dang_nhap: string;
    mat_khau: string;
    ma_nhan_vien: string;
    ma_vai_tro: string;
  }) => Promise<ActionOutcome>;
  onUpdate: (
    maTaiKhoan: string,
    payload: { ma_vai_tro?: string; trang_thai_khoa?: boolean; new_password?: string },
  ) => Promise<ActionOutcome>;
}

export function AccountModal({
  open,
  onClose,
  editingAccount,
  staff,
  roles,
  existingAccounts,
  onCreate,
  onUpdate,
}: AccountModalProps) {
  const isEdit = Boolean(editingAccount);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [staffId, setStaffId] = useState('');
  const [roleId, setRoleId] = useState('');
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const availableStaff = staff.filter(
    (s) => !existingAccounts.some((acc) => acc.ma_nhan_vien === s.ma_nhan_vien),
  );

  useEffect(() => {
    if (!open) return;
    setError('');
    setPassword('');
    if (editingAccount) {
      setUsername(editingAccount.ten_dang_nhap);
      setStaffId(editingAccount.ma_nhan_vien);
      setRoleId(editingAccount.ma_vai_tro);
      setLocked(editingAccount.trang_thai_khoa);
    } else {
      setUsername('');
      setStaffId((availableStaff[0] ?? staff[0])?.ma_nhan_vien ?? '');
      setRoleId(roles[0]?.ma_vai_tro ?? '');
      setLocked(false);
    }
  }, [open, editingAccount, staff, roles]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (isEdit && editingAccount) {
        if (password && password.length < 6) {
          setError('Mật khẩu mới phải có ít nhất 6 ký tự (hoặc để trống nếu giữ nguyên).');
          return;
        }
        const res = await onUpdate(editingAccount.ma_tai_khoan, {
          ma_vai_tro: roleId,
          trang_thai_khoa: locked,
          new_password: password.trim() || undefined,
        });
        if (!res.ok) {
          setError(res.error || 'Không thể cập nhật tài khoản.');
          return;
        }
        onClose();
        return;
      }

      if (username.trim().length < 3) {
        setError('Tên đăng nhập cần ít nhất 3 ký tự.');
        return;
      }
      if (password.length < 6) {
        setError('Mật khẩu khởi tạo cần ít nhất 6 ký tự.');
        return;
      }
      const res = await onCreate({
        ten_dang_nhap: username.trim().toLowerCase(),
        mat_khau: password,
        ma_nhan_vien: staffId,
        ma_vai_tro: roleId,
      });
      if (!res.ok) {
        setError(res.error || 'Không thể cấp tài khoản mới.');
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
      eyebrow="MOD-10 · QUẢN TRỊ TÀI KHOẢN & RBAC"
      title={isEdit ? `Phân quyền & bảo mật: ${editingAccount?.ten_dang_nhap}` : 'Cấp tài khoản nội bộ mới'}
      icon={isEdit ? <KeyRound size={18} /> : <UserPlus size={18} />}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Hủy
          </Button>
          <Button type="submit" form="rbac-account-form" variant="primary" loading={submitting}>
            {isEdit ? 'Lưu phân quyền' : 'Cấp tài khoản'}
          </Button>
        </>
      }
    >
      <form id="rbac-account-form" onSubmit={handleSubmit} className="space-y-4">
        {!isEdit && (
          <Field label="Nhân viên được cấp">
            {({ id }) => (
              <Select id={id} value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                {(availableStaff.length > 0 ? availableStaff : staff).map((nv) => (
                  <option key={nv.ma_nhan_vien} value={nv.ma_nhan_vien}>
                    {nv.ma_nhan_vien} — {nv.ho_ten} ({nv.chuc_vu})
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tên đăng nhập">
            {({ id }) => (
              <Input
                id={id}
                value={username}
                disabled={isEdit}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="vd: phucvu03"
                required
              />
            )}
          </Field>

          <Field label="Vai trò RBAC">
            {({ id }) => (
              <Select id={id} value={roleId} onChange={(e) => setRoleId(e.target.value)}>
                {roles.map((r) => (
                  <option key={r.ma_vai_tro} value={r.ma_vai_tro}>
                    {r.ten_vai_tro} — {r.mo_ta_quyen_han}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>

        <Field
          label={isEdit ? 'Đặt lại mật khẩu (để trống nếu giữ nguyên)' : 'Mật khẩu khởi tạo *'}
        >
          {({ id }) => (
            <Input
              id={id}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isEdit ? 'Nhập mật khẩu mới nếu cần reset' : 'Tối thiểu 6 ký tự'}
              required={!isEdit}
            />
          )}
        </Field>

        {isEdit && (
          <Field label="Trạng thái tài khoản">
            {({ id }) => (
              <Select
                id={id}
                value={locked ? 'locked' : 'active'}
                onChange={(e) => setLocked(e.target.value === 'locked')}
              >
                <option value="active">Đang hoạt động</option>
                <option value="locked">Đang tạm khóa đăng nhập</option>
              </Select>
            )}
          </Field>
        )}

        {error && (
          <p className="rounded-md bg-st-serving-soft px-3 py-2 text-xs font-medium text-st-serving-ink">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
