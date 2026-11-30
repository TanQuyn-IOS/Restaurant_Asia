import { useEffect, useState, type FormEvent } from 'react';
import { Clock, UserCog } from 'lucide-react';
import type { CaLamViec, NhanVien } from '@/types/database';
import type { ActionOutcome } from '@/store/useRestaurantStore';
import { getTodayIso } from '@/lib/clock';
import { Modal } from '@/components/ui/Overlay';
import { Field, Input, Select } from '@/components/ui/Form';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Tabs';

interface StaffAndShiftModalProps {
  open: boolean;
  onClose: () => void;
  staff: NhanVien[];
  shifts: CaLamViec[];
  onSaveStaff: (payload: {
    ma_nhan_vien?: string;
    ho_ten: string;
    so_dien_thoai: string;
    cccd: string;
    ngay_sinh: string;
    chuc_vu: NhanVien['chuc_vu'];
    luong_co_ban_ca: number;
    trang_thai_lam_viec?: NhanVien['trang_thai_lam_viec'];
  }) => Promise<ActionOutcome>;
  onSaveShift: (payload: CaLamViec) => Promise<ActionOutcome>;
}

export function StaffAndShiftModal({
  open,
  onClose,
  staff,
  shifts,
  onSaveStaff,
  onSaveShift,
}: StaffAndShiftModalProps) {
  const [tab, setTab] = useState<'staff' | 'shift'>('staff');

  // Staff fields
  const [selectedStaffId, setSelectedStaffId] = useState('NEW');
  const [hoTen, setHoTen] = useState('');
  const [phone, setPhone] = useState('');
  const [cccd, setCccd] = useState('');
  const [ngaySinh, setNgaySinh] = useState('1996-01-15');
  const [chucVu, setChucVu] = useState<NhanVien['chuc_vu']>('PhucVu');
  const [luongCa, setLuongCa] = useState('250000');
  const [trangThaiLv, setTrangThaiLv] = useState<NhanVien['trang_thai_lam_viec']>('DangLamViec');

  // Shift definition fields
  const [selectedShiftId, setSelectedShiftId] = useState('NEW');
  const [maCa, setMaCa] = useState('');
  const [tenCa, setTenCa] = useState('');
  const [gioBatDau, setGioBatDau] = useState('08:00');
  const [gioKetThuc, setGioKetThuc] = useState('14:00');
  const [heSo, setHeSo] = useState('1');
  const [moTaCa, setMoTaCa] = useState('');

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadStaffDraft = (id: string) => {
    setSelectedStaffId(id);
    setError('');
    if (id === 'NEW') {
      setHoTen('');
      setPhone('');
      setCccd('');
      setNgaySinh('1998-05-15');
      setChucVu('PhucVu');
      setLuongCa('250000');
      setTrangThaiLv('DangLamViec');
      return;
    }
    const nv = staff.find((s) => s.ma_nhan_vien === id);
    if (!nv) return;
    setHoTen(nv.ho_ten);
    setPhone(nv.so_dien_thoai);
    setCccd(nv.cccd);
    setNgaySinh((nv.ngay_sinh || getTodayIso()).slice(0, 10));
    setChucVu(nv.chuc_vu);
    setLuongCa(String(nv.luong_co_ban_ca));
    setTrangThaiLv(nv.trang_thai_lam_viec);
  };

  const loadShiftDraft = (id: string) => {
    setSelectedShiftId(id);
    setError('');
    if (id === 'NEW') {
      setMaCa('');
      setTenCa('');
      setGioBatDau('08:00');
      setGioKetThuc('14:00');
      setHeSo('1');
      setMoTaCa('');
      return;
    }
    const ca = shifts.find((c) => c.ma_ca === id);
    if (!ca) return;
    setMaCa(ca.ma_ca);
    setTenCa(ca.ten_ca);
    setGioBatDau(ca.gio_bat_dau.slice(0, 5));
    setGioKetThuc(ca.gio_ket_thuc.slice(0, 5));
    setHeSo(String(ca.he_so_luong_ca));
    setMoTaCa(ca.mo_ta ?? '');
  };

  useEffect(() => {
    if (!open) return;
    setTab('staff');
    loadStaffDraft('NEW');
    loadShiftDraft('NEW');
  }, [open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (tab === 'staff') {
        const res = await onSaveStaff({
          ma_nhan_vien: selectedStaffId === 'NEW' ? undefined : selectedStaffId,
          ho_ten: hoTen.trim(),
          so_dien_thoai: phone.trim(),
          cccd: cccd.trim(),
          ngay_sinh: ngaySinh,
          chuc_vu: chucVu,
          luong_co_ban_ca: Math.max(50000, Math.round(Number(luongCa) || 0)),
          trang_thai_lam_viec: trangThaiLv,
        });
        if (!res.ok) {
          setError(res.error || 'Không thể lưu hồ sơ nhân viên.');
          return;
        }
        onClose();
        return;
      }

      const cleanCode = (selectedShiftId === 'NEW' ? maCa : selectedShiftId).trim().toUpperCase();
      if (!cleanCode || !tenCa.trim()) {
        setError('Vui lòng nhập đầy đủ mã ca và tên ca.');
        return;
      }
      const res = await onSaveShift({
        ma_ca: cleanCode,
        ten_ca: tenCa.trim(),
        gio_bat_dau: `${gioBatDau}:00`,
        gio_ket_thuc: `${gioKetThuc}:00`,
        he_so_luong_ca: Math.max(0.5, Number(heSo) || 1),
        mo_ta: moTaCa.trim() || null,
      });
      if (!res.ok) {
        setError(res.error || 'Không thể lưu cấu hình ca làm việc.');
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
      eyebrow="MOD-07 · QUẢN TRỊ NHÂN SỰ & CA MẪU"
      title={tab === 'staff' ? 'Thêm / Cập nhật hồ sơ nhân viên' : 'Quản lý khung ca làm việc'}
      icon={tab === 'staff' ? <UserCog size={18} /> : <Clock size={18} />}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Hủy
          </Button>
          <Button type="submit" form="staff-shift-form" variant="primary" loading={submitting}>
            {tab === 'staff'
              ? selectedStaffId === 'NEW'
                ? 'Tạo nhân viên'
                : 'Lưu hồ sơ NV'
              : selectedShiftId === 'NEW'
                ? 'Tạo khung ca'
                : 'Cập nhật khung ca'}
          </Button>
        </>
      }
    >
      <form id="staff-shift-form" onSubmit={handleSubmit} className="space-y-4">
        <Segmented
          label="Chọn danh mục cấu hình nhân sự"
          value={tab}
          onChange={(next) => {
            setTab(next);
            setError('');
          }}
          items={[
            { id: 'staff', label: `Hồ sơ nhân viên (${staff.length})` },
            { id: 'shift', label: `Định nghĩa ca (${shifts.length})` },
          ]}
        />

        {tab === 'staff' ? (
          <div className="space-y-4">
            <Field label="Chọn nhân viên chỉnh sửa hoặc tạo mới">
              {({ id }) => (
                <Select
                  id={id}
                  value={selectedStaffId}
                  onChange={(e) => loadStaffDraft(e.target.value)}
                >
                  <option value="NEW">+ Thêm nhân viên mới</option>
                  {staff.map((nv) => (
                    <option key={nv.ma_nhan_vien} value={nv.ma_nhan_vien}>
                      {nv.ma_nhan_vien} — {nv.ho_ten} ({nv.chuc_vu})
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Họ và tên *">
                {({ id }) => (
                  <Input
                    id={id}
                    value={hoTen}
                    onChange={(e) => setHoTen(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    required
                  />
                )}
              </Field>
              <Field label="Số điện thoại *">
                {({ id }) => (
                  <Input
                    id={id}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="090xxxxxxx"
                    required
                  />
                )}
              </Field>
              <Field label="Số CCCD / CMND *">
                {({ id }) => (
                  <Input
                    id={id}
                    value={cccd}
                    onChange={(e) => setCccd(e.target.value)}
                    placeholder="07909xxxxxxx"
                    required
                  />
                )}
              </Field>
              <Field label="Ngày sinh">
                {({ id }) => (
                  <Input
                    id={id}
                    type="date"
                    value={ngaySinh}
                    onChange={(e) => setNgaySinh(e.target.value)}
                  />
                )}
              </Field>
              <Field label="Chức vụ">
                {({ id }) => (
                  <Select
                    id={id}
                    value={chucVu}
                    onChange={(e) => setChucVu(e.target.value as NhanVien['chuc_vu'])}
                  >
                    <option value="PhucVu">Phục vụ sảnh</option>
                    <option value="Bep">Đầu bếp / KDS</option>
                    <option value="ThuNgan">Thu ngân</option>
                    <option value="HR">Nhân sự (HR)</option>
                    <option value="QuanLy">Quản lý sảnh</option>
                    <option value="ChuNhaHang">Chủ nhà hàng</option>
                  </Select>
                )}
              </Field>
              <Field label="Lương cơ bản / ca (VNĐ)">
                {({ id }) => (
                  <Input
                    id={id}
                    type="number"
                    min={50000}
                    step={10000}
                    value={luongCa}
                    onChange={(e) => setLuongCa(e.target.value)}
                  />
                )}
              </Field>
              <Field label="Trạng thái công tác" className="sm:col-span-2">
                {({ id }) => (
                  <Select
                    id={id}
                    value={trangThaiLv}
                    onChange={(e) =>
                      setTrangThaiLv(e.target.value as NhanVien['trang_thai_lam_viec'])
                    }
                  >
                    <option value="DangLamViec">Đang làm việc</option>
                    <option value="TamNghi">Tạm nghỉ</option>
                    <option value="DaNghiViec">Đã nghỉ việc</option>
                  </Select>
                )}
              </Field>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <Field label="Chọn khung ca cần chỉnh sửa hoặc tạo mới">
              {({ id }) => (
                <Select
                  id={id}
                  value={selectedShiftId}
                  onChange={(e) => loadShiftDraft(e.target.value)}
                >
                  <option value="NEW">+ Tạo khung ca mới</option>
                  {shifts.map((ca) => (
                    <option key={ca.ma_ca} value={ca.ma_ca}>
                      {ca.ma_ca} — {ca.ten_ca} ({ca.gio_bat_dau.slice(0, 5)}–{ca.gio_ket_thuc.slice(0, 5)})
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Mã ca *">
                {({ id }) => (
                  <Input
                    id={id}
                    value={maCa}
                    disabled={selectedShiftId !== 'NEW'}
                    onChange={(e) => setMaCa(e.target.value)}
                    placeholder="VD: CA-DEM"
                    required
                  />
                )}
              </Field>
              <Field label="Tên ca *">
                {({ id }) => (
                  <Input
                    id={id}
                    value={tenCa}
                    onChange={(e) => setTenCa(e.target.value)}
                    placeholder="Ca Tối muộn"
                    required
                  />
                )}
              </Field>
              <Field label="Giờ bắt đầu">
                {({ id }) => (
                  <Input
                    id={id}
                    type="time"
                    value={gioBatDau}
                    onChange={(e) => setGioBatDau(e.target.value)}
                  />
                )}
              </Field>
              <Field label="Giờ kết thúc">
                {({ id }) => (
                  <Input
                    id={id}
                    type="time"
                    value={gioKetThuc}
                    onChange={(e) => setGioKetThuc(e.target.value)}
                  />
                )}
              </Field>
              <Field label="Hệ số lương ca">
                {({ id }) => (
                  <Input
                    id={id}
                    type="number"
                    min={0.5}
                    max={4}
                    step="0.1"
                    value={heSo}
                    onChange={(e) => setHeSo(e.target.value)}
                  />
                )}
              </Field>
              <Field label="Ghi chú ca">
                {({ id }) => (
                  <Input
                    id={id}
                    value={moTaCa}
                    onChange={(e) => setMoTaCa(e.target.value)}
                    placeholder="VD: Áp dụng cuối tuần"
                  />
                )}
              </Field>
            </div>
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
