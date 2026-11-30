import { useEffect, useState, type FormEvent } from 'react';
import { Building2, UserPlus } from 'lucide-react';
import type {
  CardTier,
  CustomerGroupType,
  KhachDoan,
  KhachHang,
} from '@/types/database';
import type { ActionOutcome } from '@/store/useRestaurantStore';
import type { UpsertCustomerInput } from '@/domain';
import { Modal } from '@/components/ui/Overlay';
import { Field, Input, Select, Textarea } from '@/components/ui/Form';
import { Button } from '@/components/ui/Button';

interface CustomerFormModalProps {
  open: boolean;
  onClose: () => void;
  editingCustomer?: KhachHang | null;
  corporate?: KhachDoan | null;
  onSubmit: (payload: UpsertCustomerInput) => Promise<ActionOutcome>;
}

export function CustomerFormModal({
  open,
  onClose,
  editingCustomer,
  corporate,
  onSubmit,
}: CustomerFormModalProps) {
  const isEdit = Boolean(editingCustomer);

  const [hoTen, setHoTen] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [loaiKhach, setLoaiKhach] = useState<CustomerGroupType>('Thuong');
  const [hangThe, setHangThe] = useState<CardTier>('Standard');
  const [diemTichLuy, setDiemTichLuy] = useState('0');
  const [tenCongTy, setTenCongTy] = useState('');
  const [maSoThue, setMaSoThue] = useState('');
  const [nguoiDaiDien, setNguoiDaiDien] = useState('');
  const [diaChiCongTy, setDiaChiCongTy] = useState('');
  const [emailVat, setEmailVat] = useState('');
  const [ghiChuHopDong, setGhiChuHopDong] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingCustomer) {
      setHoTen(editingCustomer.ho_ten);
      setPhone(editingCustomer.so_dien_thoai ?? '');
      setEmail(editingCustomer.email ?? '');
      setLoaiKhach(editingCustomer.loai_khach);
      setHangThe(editingCustomer.hang_the);
      setDiemTichLuy(String(editingCustomer.diem_tich_luy));
      setTenCongTy(corporate?.ten_cong_ty ?? '');
      setMaSoThue(corporate?.ma_so_thue ?? '');
      setNguoiDaiDien(corporate?.nguoi_dai_dien ?? '');
      setDiaChiCongTy(corporate?.dia_chi_cong_ty ?? '');
      setEmailVat(corporate?.email_nhan_hoa_don ?? '');
      setGhiChuHopDong(corporate?.ghi_chu_hop_dong ?? '');
    } else {
      setHoTen('');
      setPhone('');
      setEmail('');
      setLoaiKhach('Thuong');
      setHangThe('Standard');
      setDiemTichLuy('0');
      setTenCongTy('');
      setMaSoThue('');
      setNguoiDaiDien('');
      setDiaChiCongTy('');
      setEmailVat('');
      setGhiChuHopDong('');
    }
  }, [open, editingCustomer, corporate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (hoTen.trim().length < 2) {
      setError('Họ tên khách hàng phải có ít nhất 2 ký tự.');
      return;
    }
    if (loaiKhach === 'Doan' && (!tenCongTy.trim() || !maSoThue.trim())) {
      setError('Khách đoàn / Doanh nghiệp cần nhập Tên công ty và Mã số thuế.');
      return;
    }

    setSubmitting(true);
    try {
      const outcome = await onSubmit({
        ma_khach_hang: editingCustomer?.ma_khach_hang,
        ho_ten: hoTen.trim(),
        so_dien_thoai: phone.trim() || null,
        email: email.trim() || null,
        loai_khach: loaiKhach,
        hang_the: hangThe,
        diem_tich_luy: Math.max(0, Number(diemTichLuy) || 0),
        ten_cong_ty: loaiKhach === 'Doan' ? tenCongTy.trim() : null,
        ma_so_thue: loaiKhach === 'Doan' ? maSoThue.trim() : null,
        nguoi_dai_dien: loaiKhach === 'Doan' ? nguoiDaiDien.trim() || hoTen.trim() : null,
        dia_chi_cong_ty: loaiKhach === 'Doan' ? diaChiCongTy.trim() || null : null,
        email_nhan_hoa_don: loaiKhach === 'Doan' ? emailVat.trim() || null : null,
        ghi_chu_hop_dong: loaiKhach === 'Doan' ? ghiChuHopDong.trim() || null : null,
      });
      if (!outcome.ok) {
        setError(outcome.error || 'Không thể lưu thông tin khách hàng.');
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
      eyebrow="MOD-02 · CRM & HỘI VIÊN"
      title={isEdit ? `Chỉnh sửa khách hàng ${editingCustomer?.ho_ten}` : 'Thêm khách hàng & đối tác mới'}
      icon={loaiKhach === 'Doan' ? <Building2 size={18} /> : <UserPlus size={18} />}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Hủy
          </Button>
          <Button type="submit" form="customer-form" variant="primary" loading={submitting}>
            {isEdit ? 'Lưu thay đổi' : 'Tạo hồ sơ khách hàng'}
          </Button>
        </>
      }
    >
      <form id="customer-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Họ tên khách hàng *">
            {({ id }) => (
              <Input
                id={id}
                data-autofocus
                value={hoTen}
                onChange={(e) => setHoTen(e.target.value)}
                placeholder="VD: Nguyễn Minh Anh"
                required
              />
            )}
          </Field>

          <Field label="Số điện thoại">
            {({ id }) => (
              <Input
                id={id}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="090xxxxxxx"
              />
            )}
          </Field>

          <Field label="Email liên hệ">
            {({ id }) => (
              <Input
                id={id}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="khachhang@domain.vn"
              />
            )}
          </Field>

          <Field label="Nhóm khách hàng">
            {({ id }) => (
              <Select
                id={id}
                value={loaiKhach}
                onChange={(e) => setLoaiKhach(e.target.value as CustomerGroupType)}
              >
                <option value="Thuong">Khách thường / Thành viên</option>
                <option value="VIP">Khách VIP ưu tiên</option>
                <option value="Doan">Khách đoàn / Doanh nghiệp (VAT)</option>
                <option value="VangLai">Khách vãng lai</option>
              </Select>
            )}
          </Field>

          <Field label="Hạng thẻ hội viên">
            {({ id }) => (
              <Select
                id={id}
                value={hangThe}
                onChange={(e) => setHangThe(e.target.value as CardTier)}
              >
                <option value="Standard">Standard (0%)</option>
                <option value="Silver">Silver (Giảm 5%)</option>
                <option value="Gold">Gold (Giảm 10%)</option>
                <option value="Diamond">Diamond (Giảm 15%)</option>
              </Select>
            )}
          </Field>

          <Field label="Điểm tích lũy">
            {({ id }) => (
              <Input
                id={id}
                type="number"
                min={0}
                value={diemTichLuy}
                onChange={(e) => setDiemTichLuy(e.target.value)}
              />
            )}
          </Field>
        </div>

        {loaiKhach === 'Doan' && (
          <div className="space-y-3 rounded-lg border border-line bg-sunken/40 p-4">
            <p className="eyebrow text-ink-soft">Hồ sơ pháp nhân xuất hóa đơn VAT</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tên công ty *">
                {({ id }) => (
                  <Input
                    id={id}
                    value={tenCongTy}
                    onChange={(e) => setTenCongTy(e.target.value)}
                    placeholder="Công ty TNHH..."
                  />
                )}
              </Field>
              <Field label="Mã số thuế *">
                {({ id }) => (
                  <Input
                    id={id}
                    value={maSoThue}
                    onChange={(e) => setMaSoThue(e.target.value)}
                    placeholder="031xxxxxxx"
                  />
                )}
              </Field>
              <Field label="Người đại diện ký">
                {({ id }) => (
                  <Input
                    id={id}
                    value={nguoiDaiDien}
                    onChange={(e) => setNguoiDaiDien(e.target.value)}
                    placeholder="Mặc định lấy theo họ tên"
                  />
                )}
              </Field>
              <Field label="Email nhận hóa đơn điện tử">
                {({ id }) => (
                  <Input
                    id={id}
                    type="email"
                    value={emailVat}
                    onChange={(e) => setEmailVat(e.target.value)}
                    placeholder="ketoan@congty.vn"
                  />
                )}
              </Field>
            </div>
            <Field label="Địa chỉ xuất hóa đơn">
              {({ id }) => (
                <Input
                  id={id}
                  value={diaChiCongTy}
                  onChange={(e) => setDiaChiCongTy(e.target.value)}
                  placeholder="Số nhà, đường, quận/huyện, tỉnh/TP"
                />
              )}
            </Field>
            <Field label="Ghi chú hợp đồng / công nợ">
              {({ id }) => (
                <Textarea
                  id={id}
                  value={ghiChuHopDong}
                  onChange={(e) => setGhiChuHopDong(e.target.value)}
                  placeholder="Điều khoản chiết khấu hoặc xuất VAT gộp cuối tháng..."
                />
              )}
            </Field>
          </div>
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
