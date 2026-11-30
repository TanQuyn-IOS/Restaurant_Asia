import { useEffect, useState } from 'react';
import {
  Gift,
  Info,
  Lock,
  Pencil,
  Plus,
  ReceiptText,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  calculateCompletedOrderBill,
  getMaxRedeemablePoints,
  POINT_VALUE_VND,
} from '@/domain';
import { useRestaurantStore } from '@/store/useRestaurantStore';
import type { PaymentMethodType, RoleCode } from '@/types/database';
import { formatClock, formatDateVi, formatNumber, formatVnd } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { Input } from '@/components/ui/Form';
import { EmptyState, Table, Td, Th, Tr } from '@/components/ui/Misc';
import { CustomerGroupBadge, ItemStatusBadge } from '@/components/domain/badges';
import type { CashierInvoiceItem } from '../cashierHelpers';
import { PaymentCheckoutSection } from './PaymentCheckoutSection';

interface LockedInvoicePanelProps {
  item: CashierInvoiceItem | null;
  currentRole: RoleCode;
  canConfirm: boolean;
  onAttemptIllegalModify: () => void;
  onConfirmPayment: (payload: {
    ma_hoa_don: string;
    phuong_thuc: PaymentMethodType;
    so_tien_nhan: number;
    xuat_vat: boolean;
    ma_so_thue_vat?: string;
    ten_cong_ty_vat?: string;
    diem_su_dung?: number;
  }) => void;
}

/** Cột phải: Trạng thái trống khi chưa chọn bill, hoặc chi tiết hóa đơn ĐÃ KHÓA CHỈ ĐỌC. */
export function LockedInvoicePanel({
  item,
  currentRole,
  canConfirm,
  onAttemptIllegalModify,
  onConfirmPayment,
}: LockedInvoicePanelProps) {
  const snapshot = useRestaurantStore((s) => s.snapshot);
  const [redeemPoints, setRedeemPoints] = useState(0);

  useEffect(() => {
    setRedeemPoints(0);
  }, [item?.invoice.ma_hoa_don]);

  if (!item) {
    return (
      <Card className="flex min-h-[28rem] flex-col justify-center">
        <EmptyState
          icon={<ReceiptText size={26} />}
          title="Chọn một hóa đơn để xem"
          description="Chọn một bàn chờ thanh toán ở danh sách bên trái để kiểm tra hóa đơn đã khóa và hoàn tất thanh toán."
          action={
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
              <Lock size={13} aria-hidden />
              Chức năng thêm / sửa / xóa món đã bị khóa
            </span>
          }
        />
      </Card>
    );
  }

  const isPaid = item.invoice.trang_thai_tt === 'DaThanhToan';
  const invoiceIso = item.invoice.ngay_lap_hoa_don.replace(' ', 'T');
  const liveBill =
    !isPaid && redeemPoints > 0
      ? calculateCompletedOrderBill(snapshot, item.maOrder, redeemPoints)
      : item.bill;
  const maxRedeem =
    !isPaid && item.customer
      ? getMaxRedeemablePoints(
          item.customer,
          Math.max(0, item.bill.tongTienMonHoanThanh - item.bill.tienGiamHangThe),
        )
      : 0;
  const discountPct = Math.round(liveBill.tyLeGiamVip * 100);
  const displayVat = isPaid ? item.invoice.tien_thue_vat : liveBill.tienThueVat;
  const displayTotal = isPaid ? item.invoice.tong_tien_phai_tra : liveBill.tongTienPhaiTra;
  const displayDiscount = isPaid ? item.invoice.tien_giam_gia : liveBill.tienGiamGia;

  return (
    <Card className="overflow-hidden">
      {/* Đầu phiếu hóa đơn */}
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line bg-paper-warm px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="eyebrow">Hóa đơn khóa chỉ đọc</span>
            <CustomerGroupBadge group={item.customerGroup} />
            {item.customer?.hang_the && item.customer.hang_the !== 'Standard' && (
              <Badge tone="gold" size="sm">
                Hạng {item.customer.hang_the}
              </Badge>
            )}
          </div>
          <h2 className="mt-1.5 text-xl font-medium text-ink">
            {item.tableName}
            {item.mergedTableNames.length > 0 && (
              <span className="text-sm font-normal text-ink-muted">
                {' '}
                · Ghép {item.mergedTableNames.join(', ')}
              </span>
            )}
          </h2>
          <p className="num mt-0.5 text-xs text-ink-muted">
            Mã HĐ: {item.invoice.ma_hoa_don} · Phiên: {item.maOrder} · Lập lúc{' '}
            {formatClock(invoiceIso)} ({formatDateVi(invoiceIso)})
            {item.customer ? ` · ${item.customer.ho_ten}` : ''}
          </p>
        </div>

        <Badge tone={isPaid ? 'success' : 'billing'} dot>
          {isPaid ? 'Đã thanh toán' : 'Chờ thanh toán'}
        </Badge>
      </header>

      <CardBody className="space-y-5">
        {/* Banner Read-Only FR-17 + Các nút kiểm chứng chốt chặn HTTP 403 trực tiếp */}
        <div className="no-print space-y-3 rounded-lg border border-primary/25 bg-primary-soft/55 p-4">
          <div className="flex items-start gap-2.5">
            <ShieldAlert size={17} aria-hidden className="mt-0.5 shrink-0 text-primary" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-primary">
                CHẾ ĐỘ CHỈ ĐỌC (FR-17) — KHÓA CỨNG MỌI THAO TÁC CHỈNH SỬA MÓN
              </p>
              <p className="mt-0.5 text-xs text-ink-soft">
                Không vai trò nào được phép thêm, sửa hoặc xóa dòng món tại màn hình Thu ngân. Bấm thử
                các nút khóa bên dưới để kiểm chứng chốt chặn chống thất thoát HTTP 403.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              icon={<Plus size={13} aria-hidden />}
              iconRight={<Lock size={12} aria-hidden className="text-primary" />}
              aria-label="Kiểm chứng khóa 403: thử thêm món trên hóa đơn chỉ đọc"
              onClick={onAttemptIllegalModify}
            >
              Thêm món
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={<Pencil size={13} aria-hidden />}
              iconRight={<Lock size={12} aria-hidden className="text-primary" />}
              aria-label="Kiểm chứng khóa 403: thử sửa món trên hóa đơn chỉ đọc"
              onClick={onAttemptIllegalModify}
            >
              Sửa món
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={<Trash2 size={13} aria-hidden />}
              iconRight={<Lock size={12} aria-hidden className="text-primary" />}
              aria-label="Kiểm chứng khóa 403: thử xóa món trên hóa đơn chỉ đọc"
              onClick={onAttemptIllegalModify}
            >
              Xóa món
            </Button>
          </div>
        </div>

        {/* Bảng dòng món đã hoàn thành (CHỈ ĐỌC) */}
        <div className="overflow-hidden rounded-lg border border-line">
          <Table aria-label="Chi tiết các món đã hoàn thành trong hóa đơn">
            <thead>
              <tr>
                <Th>Món đã hoàn thành</Th>
                <Th className="text-right">SL</Th>
                <Th className="text-right">Đơn giá</Th>
                <Th className="text-right">Thành tiền</Th>
                <Th className="no-print text-right">Khóa</Th>
              </tr>
            </thead>
            <tbody>
              {item.completedLines.map(({ item: line, dishName, lineTotal }) => (
                <Tr key={line.ma_chi_tiet_order}>
                  <Td>
                    <p className="font-medium text-ink">{dishName}</p>
                    <div className="mt-1">
                      <ItemStatusBadge status={line.trang_thai_mon} />
                    </div>
                  </Td>
                  <Td className="num text-right font-medium text-ink">×{line.so_luong}</Td>
                  <Td className="num text-right text-ink-soft">
                    {formatVnd(line.don_gia_thoi_diem)}
                  </Td>
                  <Td className="num text-right font-medium text-ink">{formatVnd(lineTotal)}</Td>
                  <Td className="no-print text-right">
                    <Badge tone="neutral" size="sm" icon={<Lock size={11} aria-hidden />}>
                      Chỉ đọc
                    </Badge>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </div>

        {/* Bảng tính tiền minh bạch từ calculateCompletedOrderBill */}
        <div className="space-y-2.5 rounded-lg border border-line bg-paper-warm p-4 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="text-ink-soft">
              Tổng tiền món hoàn thành{' '}
              <span className="num text-xs text-ink-muted">
                ({item.bill.completedItemsCount} dòng món)
              </span>
            </span>
            <span className="num font-medium text-ink">
              {formatVnd(item.bill.tongTienMonHoanThanh)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-ink-soft">
              Giảm giá VIP / hạng thẻ
              {discountPct > 0 && <span className="num text-xs text-ink-muted"> ({discountPct}%)</span>}
            </span>
            <span
              className={
                (isPaid ? displayDiscount : liveBill.tienGiamHangThe) > 0
                  ? 'num font-medium text-st-empty-ink'
                  : 'num text-ink-muted'
              }
            >
              {(isPaid ? displayDiscount : liveBill.tienGiamHangThe) > 0
                ? `−${formatVnd(isPaid ? displayDiscount : liveBill.tienGiamHangThe)}`
                : formatVnd(0)}
            </span>
          </div>

          {!isPaid && item.customer && item.customer.loai_khach !== 'VangLai' && (
            <div className="rounded-md border border-gold/35 bg-gold-soft/45 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-medium text-gold-ink">
                  <Gift size={13} aria-hidden />
                  Đổi điểm hội viên ({formatNumber(item.customer.diem_tich_luy)} điểm · 1 điểm ={' '}
                  {formatVnd(POINT_VALUE_VND)})
                </span>
                {liveBill.tienGiamDiem > 0 && (
                  <span className="num text-xs font-medium text-st-empty-ink">
                    −{formatVnd(liveBill.tienGiamDiem)}
                  </span>
                )}
              </div>
              {maxRedeem > 0 ? (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Input
                    type="number"
                    min={0}
                    max={maxRedeem}
                    value={redeemPoints}
                    aria-label="Số điểm tích lũy quy đổi"
                    disabled={!canConfirm}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(maxRedeem, Math.floor(Number(e.target.value) || 0)));
                      setRedeemPoints(val);
                    }}
                    className="num h-8 w-28"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!canConfirm || redeemPoints === 0}
                    onClick={() => setRedeemPoints(0)}
                  >
                    Không dùng
                  </Button>
                  <Button
                    size="sm"
                    variant="gold"
                    disabled={!canConfirm || redeemPoints === maxRedeem}
                    onClick={() => setRedeemPoints(maxRedeem)}
                  >
                    Tối đa ({formatNumber(maxRedeem)} đ)
                  </Button>
                </div>
              ) : (
                <p className="mt-1 text-xs text-ink-muted">
                  Khách hiện chưa đủ điểm khả dụng cho hóa đơn này.
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <span className="text-ink-soft">Thuế GTGT (VAT 8%)</span>
            <span className="num font-medium text-ink">+{formatVnd(displayVat)}</span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-ink-soft">Tiền đặt cọc trừ vào hóa đơn</span>
            <span
              className={
                liveBill.tienCocTru > 0 ? 'num font-medium text-primary' : 'num text-ink-muted'
              }
            >
              {liveBill.tienCocTru > 0 ? `−${formatVnd(liveBill.tienCocTru)}` : formatVnd(0)}
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3">
            <span className="text-base font-medium text-ink">Tổng phải thanh toán</span>
            <span className="t-metric-sm text-primary">{formatVnd(displayTotal)}</span>
          </div>

          <p className="flex items-start gap-1.5 pt-1 text-xs text-ink-muted">
            <Info size={13} aria-hidden className="mt-0.5 shrink-0" />
            <span>
              Quy tắc FR-15: Chỉ tính món Bếp đã Hoàn thành / Đã phục vụ;{' '}
              <span className="num font-medium text-ink-soft">{liveBill.pendingItemsCount}</span> món
              chờ hoặc đang nấu bị loại trừ hoàn toàn khỏi hóa đơn này.
            </span>
          </p>
        </div>

        {/* Khu vực thanh toán / xác nhận sau thanh toán (key theo mã hóa đơn để tự prefill sạch) */}
        <PaymentCheckoutSection
          key={item.invoice.ma_hoa_don}
          item={item}
          amountOverride={displayTotal}
          redeemPoints={liveBill.diemSuDung}
          currentRole={currentRole}
          canConfirm={canConfirm}
          onConfirmPayment={onConfirmPayment}
        />
      </CardBody>
    </Card>
  );
}
