import { useEffect, useState, type FormEvent } from 'react';
import { ClipboardCheck, CreditCard } from 'lucide-react';
import type { NguyenLieu, NhaCungCap } from '@/types/database';
import type { ActionOutcome } from '@/store/useRestaurantStore';
import { formatVnd } from '@/lib/format';
import { Modal } from '@/components/ui/Overlay';
import { Field, Input, Select, Textarea } from '@/components/ui/Form';
import { Button } from '@/components/ui/Button';

interface PaySupplierDebtModalProps {
  open: boolean;
  onClose: () => void;
  suppliers: NhaCungCap[];
  onSubmit: (payload: {
    ma_nha_cung_cap: string;
    so_tien_tra: number;
    hinh_thuc_quy: 'TienMat' | 'TaiKhoanNganHang';
    ghi_chu?: string;
  }) => Promise<ActionOutcome>;
}

export function PaySupplierDebtModal({
  open,
  onClose,
  suppliers,
  onSubmit,
}: PaySupplierDebtModalProps) {
  const debtors = suppliers.filter((s) => s.cong_no_hien_tai > 0);
  const [supplierId, setSupplierId] = useState('');
  const [amount, setAmount] = useState('');
  const [fund, setFund] = useState<'TienMat' | 'TaiKhoanNganHang'>('TaiKhoanNganHang');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    const first = debtors[0];
    setSupplierId(first?.ma_nha_cung_cap ?? '');
    setAmount(first ? String(first.cong_no_hien_tai) : '');
    setFund('TaiKhoanNganHang');
    setNote('');
  }, [open, suppliers]);

  const activeSupplier = suppliers.find((s) => s.ma_nha_cung_cap === supplierId);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const val = Number(amount);
    if (!activeSupplier) {
      setError('Vui lòng chọn nhà cung cấp.');
      return;
    }
    if (!Number.isFinite(val) || val <= 0 || val > activeSupplier.cong_no_hien_tai) {
      setError(
        `Số tiền trả phải lớn hơn 0 và không vượt quá dư nợ ${formatVnd(activeSupplier.cong_no_hien_tai)}.`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await onSubmit({
        ma_nha_cung_cap: activeSupplier.ma_nha_cung_cap,
        so_tien_tra: Math.round(val),
        hinh_thuc_quy: fund,
        ghi_chu: note.trim() || undefined,
      });
      if (!res.ok) {
        setError(res.error || 'Không thể thanh toán công nợ.');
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
      eyebrow="MOD-08 · CÔNG NỢ NHÀ CUNG CẤP"
      title="Thanh toán công nợ NCC"
      icon={<CreditCard size={18} />}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Hủy
          </Button>
          <Button
            type="submit"
            form="pay-debt-form"
            variant="primary"
            loading={submitting}
            disabled={debtors.length === 0}
          >
            Xác nhận chi trả
          </Button>
        </>
      }
    >
      <form id="pay-debt-form" onSubmit={handleSubmit} className="space-y-4">
        {debtors.length === 0 ? (
          <p className="rounded-md bg-st-empty-soft px-3 py-3 text-xs font-medium text-st-empty-ink">
            Hiện tại nhà hàng đã tất toán toàn bộ công nợ với các nhà cung cấp.
          </p>
        ) : (
          <>
            <Field label="Nhà cung cấp đang nợ">
              {({ id }) => (
                <Select
                  id={id}
                  value={supplierId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSupplierId(nextId);
                    const found = suppliers.find((s) => s.ma_nha_cung_cap === nextId);
                    if (found) setAmount(String(found.cong_no_hien_tai));
                  }}
                >
                  {debtors.map((ncc) => (
                    <option key={ncc.ma_nha_cung_cap} value={ncc.ma_nha_cung_cap}>
                      {ncc.ten_nha_cung_cap} — Nợ {formatVnd(ncc.cong_no_hien_tai)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="Số tiền thanh toán (VNĐ)"
                hint={activeSupplier ? `Dư nợ hiện tại: ${formatVnd(activeSupplier.cong_no_hien_tai)}` : undefined}
              >
                {({ id }) => (
                  <Input
                    id={id}
                    type="number"
                    min={1000}
                    max={activeSupplier?.cong_no_hien_tai}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                )}
              </Field>
              <Field label="Nguồn quỹ chi trả">
                {({ id }) => (
                  <Select
                    id={id}
                    value={fund}
                    onChange={(e) => setFund(e.target.value as 'TienMat' | 'TaiKhoanNganHang')}
                  >
                    <option value="TaiKhoanNganHang">Chuyển khoản ngân hàng</option>
                    <option value="TienMat">Chi tiền mặt tại két</option>
                  </Select>
                )}
              </Field>
            </div>

            <Field label="Ghi chú ủy nhiệm chi">
              {({ id }) => (
                <Textarea
                  id={id}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="VD: Tất toán hóa đơn nhập hải sản đợt 2..."
                />
              )}
            </Field>
          </>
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

interface AdjustInventoryModalProps {
  open: boolean;
  onClose: () => void;
  ingredient: NguyenLieu | null;
  onSubmit: (payload: {
    ma_nguyen_lieu: string;
    so_luong_moi: number;
    ly_do: string;
  }) => Promise<ActionOutcome>;
}

export function AdjustInventoryModal({
  open,
  onClose,
  ingredient,
  onSubmit,
}: AdjustInventoryModalProps) {
  const [soLuongMoi, setSoLuongMoi] = useState('0');
  const [lyDo, setLyDo] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !ingredient) return;
    setSoLuongMoi(String(ingredient.so_luong_ton_kho));
    setLyDo('Kiểm kê thực tế cuối ca');
    setError('');
  }, [open, ingredient]);

  if (!ingredient) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const qty = Number(soLuongMoi);
    if (!Number.isFinite(qty) || qty < 0) {
      setError('Số lượng kiểm kê phải >= 0.');
      return;
    }
    if (lyDo.trim().length < 3) {
      setError('Vui lòng ghi rõ lý do điều chỉnh tồn kho.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await onSubmit({
        ma_nguyen_lieu: ingredient.ma_nguyen_lieu,
        so_luong_moi: Number(qty.toFixed(3)),
        ly_do: lyDo.trim(),
      });
      if (!res.ok) {
        setError(res.error || 'Không thể cập nhật tồn kho.');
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
      eyebrow={`MOD-08 · ${ingredient.ma_nguyen_lieu}`}
      title={`Kiểm kê & điều chỉnh: ${ingredient.ten_nguyen_lieu}`}
      icon={<ClipboardCheck size={18} />}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Hủy
          </Button>
          <Button type="submit" form="adjust-stock-form" variant="primary" loading={submitting}>
            Cập nhật tồn kho
          </Button>
        </>
      }
    >
      <form id="adjust-stock-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-md bg-paper-warm px-3 py-2 text-xs text-ink-soft">
          Tồn hệ thống hiện tại:{' '}
          <strong className="num font-medium text-ink">
            {ingredient.so_luong_ton_kho} {ingredient.don_vi_tinh}
          </strong>
        </div>

        <Field label={`Tồn thực tế kiểm đếm (${ingredient.don_vi_tinh})`}>
          {({ id }) => (
            <Input
              id={id}
              type="number"
              min={0}
              step="0.01"
              value={soLuongMoi}
              onChange={(e) => setSoLuongMoi(e.target.value)}
              required
            />
          )}
        </Field>

        <Field label="Lý do điều chỉnh / hao hụt">
          {({ id }) => (
            <Input
              id={id}
              value={lyDo}
              onChange={(e) => setLyDo(e.target.value)}
              placeholder="VD: Kiểm kê thực tế, hủy hàng hết hạn..."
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
