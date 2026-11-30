import { useEffect, useState, type FormEvent } from 'react';
import { ReceiptText } from 'lucide-react';
import type { CashflowType } from '@/types/database';
import type { ActionOutcome } from '@/store/useRestaurantStore';
import { Modal } from '@/components/ui/Overlay';
import { Field, Input, Select, Textarea } from '@/components/ui/Form';
import { Button } from '@/components/ui/Button';

interface RecordCashflowModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    loai_thu_chi: CashflowType;
    so_tien: number;
    hinh_thuc_quy: 'TienMat' | 'TaiKhoanNganHang';
    ma_chung_tu_goc?: string | null;
    dien_giai: string;
  }) => Promise<ActionOutcome>;
}

export function RecordCashflowModal({ open, onClose, onSubmit }: RecordCashflowModalProps) {
  const [loai, setLoai] = useState<CashflowType>('ChiVanHanhKhac');
  const [soTien, setSoTien] = useState('500000');
  const [hinhThuc, setHinhThuc] = useState<'TienMat' | 'TaiKhoanNganHang'>('TienMat');
  const [chungTu, setChungTu] = useState('');
  const [dienGiai, setDienGiai] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoai('ChiVanHanhKhac');
    setSoTien('500000');
    setHinhThuc('TienMat');
    setChungTu('');
    setDienGiai('');
    setError('');
  }, [open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const amount = Number(soTien);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Số tiền giao dịch phải lớn hơn 0 ₫.');
      return;
    }
    if (dienGiai.trim().length < 4) {
      setError('Vui lòng nhập diễn giải chi tiết tối thiểu 4 ký tự.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await onSubmit({
        loai_thu_chi: loai,
        so_tien: Math.round(amount),
        hinh_thuc_quy: hinhThuc,
        ma_chung_tu_goc: chungTu.trim() || null,
        dien_giai: dienGiai.trim(),
      });
      if (!res.ok) {
        setError(res.error || 'Không thể ghi nhận phiếu thu/chi.');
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
      eyebrow="MOD-08 · SỔ QUỸ ĐỘC QUYỀN CHỦ"
      title="Lập phiếu thu / chi ngoài hóa đơn"
      icon={<ReceiptText size={18} />}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Hủy
          </Button>
          <Button type="submit" form="cashflow-entry-form" variant="primary" loading={submitting}>
            Ghi sổ quỹ ngay
          </Button>
        </>
      }
    >
      <form id="cashflow-entry-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Loại chứng từ">
            {({ id }) => (
              <Select
                id={id}
                value={loai}
                onChange={(e) => setLoai(e.target.value as CashflowType)}
              >
                <option value="ChiVanHanhKhac">Chi vận hành khác (điện, nước, mặt bằng...)</option>
                <option value="ChiNhapHang">Chi nhập hàng bổ sung</option>
                <option value="ChiLuong">Chi tạm ứng / thưởng lương</option>
                <option value="ThuTienCoc">Thu tiền cọc ngoài hệ thống</option>
                <option value="ThuHoaDon">Thu khác / điều chỉnh tăng quỹ</option>
              </Select>
            )}
          </Field>

          <Field label="Tài khoản quỹ">
            {({ id }) => (
              <Select
                id={id}
                value={hinhThuc}
                onChange={(e) => setHinhThuc(e.target.value as 'TienMat' | 'TaiKhoanNganHang')}
              >
                <option value="TienMat">Quỹ tiền mặt tại két</option>
                <option value="TaiKhoanNganHang">Tài khoản ngân hàng</option>
              </Select>
            )}
          </Field>

          <Field label="Số tiền (VNĐ) *">
            {({ id }) => (
              <Input
                id={id}
                type="number"
                min={1000}
                step={1000}
                value={soTien}
                onChange={(e) => setSoTien(e.target.value)}
                required
              />
            )}
          </Field>

          <Field label="Mã chứng từ gốc (tùy chọn)">
            {({ id }) => (
              <Input
                id={id}
                value={chungTu}
                onChange={(e) => setChungTu(e.target.value)}
                placeholder="VD: HD-DIEN-T11"
              />
            )}
          </Field>
        </div>

        <Field label="Diễn giải nội dung thu / chi *">
          {({ id }) => (
            <Textarea
              id={id}
              value={dienGiai}
              onChange={(e) => setDienGiai(e.target.value)}
              placeholder="VD: Thanh toán tiền điện & gas bếp tháng hiện tại..."
              required
            />
          )}
        </Field>

        {error && (
          <p className="rounded-md bg-st-serving-soft px-3 py-2 text-xs font-medium text-st-serving-ink">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
