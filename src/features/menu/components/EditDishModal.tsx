import { useEffect, useState, type FormEvent } from 'react';
import { FolderPlus, Pencil } from 'lucide-react';
import type { CuisineSchool, DanhMucMon, DishAvailability, MonAn } from '@/types/database';
import type { ActionOutcome } from '@/store/useRestaurantStore';
import { Modal } from '@/components/ui/Overlay';
import { Field, Input, Select, Textarea } from '@/components/ui/Form';
import { Button } from '@/components/ui/Button';

interface EditDishModalProps {
  open: boolean;
  onClose: () => void;
  dish: MonAn | null;
  categories: DanhMucMon[];
  onSave: (
    maMonAn: string,
    payload: Partial<
      Pick<
        MonAn,
        | 'ten_mon_an'
        | 'ma_danh_muc'
        | 'don_gia'
        | 'hinh_anh_url'
        | 'mo_ta'
        | 'muc_do_cay'
        | 'thoi_gian_nau_tb'
        | 'trang_thai_mon'
        | 'is_combo'
      >
    >,
  ) => Promise<ActionOutcome>;
}

export function EditDishModal({ open, onClose, dish, categories, onSave }: EditDishModalProps) {
  const [tenMonAn, setTenMonAn] = useState('');
  const [maDanhMuc, setMaDanhMuc] = useState('');
  const [donGia, setDonGia] = useState('0');
  const [thoiGianNau, setThoiGianNau] = useState('15');
  const [mucDoCay, setMucDoCay] = useState<0 | 1 | 2 | 3>(0);
  const [trangThai, setTrangThai] = useState<DishAvailability>('ConMon');
  const [hinhAnhUrl, setHinhAnhUrl] = useState('');
  const [moTa, setMoTa] = useState('');
  const [isCombo, setIsCombo] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !dish) return;
    setError('');
    setTenMonAn(dish.ten_mon_an);
    setMaDanhMuc(dish.ma_danh_muc);
    setDonGia(String(dish.don_gia));
    setThoiGianNau(String(dish.thoi_gian_nau_tb));
    setMucDoCay(dish.muc_do_cay);
    setTrangThai(dish.trang_thai_mon);
    setHinhAnhUrl(dish.hinh_anh_url ?? '');
    setMoTa(dish.mo_ta ?? '');
    setIsCombo(dish.is_combo);
  }, [open, dish]);

  if (!dish) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (tenMonAn.trim().length < 2) {
      setError('Tên món phải có ít nhất 2 ký tự.');
      return;
    }
    const price = Number(donGia);
    if (!Number.isFinite(price) || price <= 0) {
      setError('Đơn giá phải lớn hơn 0 ₫.');
      return;
    }

    setSubmitting(true);
    try {
      const outcome = await onSave(dish.ma_mon_an, {
        ten_mon_an: tenMonAn.trim(),
        ma_danh_muc: maDanhMuc,
        don_gia: Math.round(price),
        thoi_gian_nau_tb: Math.max(1, Math.round(Number(thoiGianNau) || 10)),
        muc_do_cay: mucDoCay,
        trang_thai_mon: trangThai,
        hinh_anh_url: hinhAnhUrl.trim() || null,
        mo_ta: moTa.trim() || null,
        is_combo: isCombo,
      });
      if (!outcome.ok) {
        setError(outcome.error || 'Không thể cập nhật món ăn.');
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
      eyebrow={`MOD-03 · ${dish.ma_mon_an}`}
      title="Chỉnh sửa thông tin món ăn"
      icon={<Pencil size={18} />}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Hủy
          </Button>
          <Button type="submit" form="edit-dish-form" variant="primary" loading={submitting}>
            Lưu thông tin món
          </Button>
        </>
      }
    >
      <form id="edit-dish-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tên món ăn *" className="sm:col-span-2">
            {({ id }) => (
              <Input
                id={id}
                data-autofocus
                value={tenMonAn}
                onChange={(e) => setTenMonAn(e.target.value)}
                required
              />
            )}
          </Field>

          <Field label="Danh mục ẩm thực">
            {({ id }) => (
              <Select id={id} value={maDanhMuc} onChange={(e) => setMaDanhMuc(e.target.value)}>
                {categories.map((dm) => (
                  <option key={dm.ma_danh_muc} value={dm.ma_danh_muc}>
                    {dm.ten_danh_muc}
                  </option>
                ))}
              </Select>
            )}
          </Field>

          <Field label="Đơn giá bán (VNĐ) *">
            {({ id }) => (
              <Input
                id={id}
                type="number"
                min={1000}
                step={1000}
                value={donGia}
                onChange={(e) => setDonGia(e.target.value)}
                required
              />
            )}
          </Field>

          <Field label="Thời gian ra món (phút)">
            {({ id }) => (
              <Input
                id={id}
                type="number"
                min={1}
                value={thoiGianNau}
                onChange={(e) => setThoiGianNau(e.target.value)}
              />
            )}
          </Field>

          <Field label="Mức độ cay">
            {({ id }) => (
              <Select
                id={id}
                value={String(mucDoCay)}
                onChange={(e) => setMucDoCay(Number(e.target.value) as 0 | 1 | 2 | 3)}
              >
                <option value="0">0 — Không cay</option>
                <option value="1">1 — Cay nhẹ</option>
                <option value="2">2 — Cay vừa</option>
                <option value="3">3 — Rất cay</option>
              </Select>
            )}
          </Field>

          <Field label="Trạng thái phục vụ">
            {({ id }) => (
              <Select
                id={id}
                value={trangThai}
                onChange={(e) => setTrangThai(e.target.value as DishAvailability)}
              >
                <option value="ConMon">Còn món / Đang bán</option>
                <option value="HetMon">Tạm hết món</option>
                <option value="TamNgung">Tạm ngưng phục vụ</option>
              </Select>
            )}
          </Field>

          <Field label="Phân loại cấu trúc">
            {({ id }) => (
              <Select
                id={id}
                value={isCombo ? 'combo' : 'single'}
                onChange={(e) => setIsCombo(e.target.value === 'combo')}
              >
                <option value="single">Món lẻ (định lượng nguyên liệu)</option>
                <option value="combo">Combo / Set nhiều món</option>
              </Select>
            )}
          </Field>
        </div>

        <Field label="Đường dẫn hình ảnh">
          {({ id }) => (
            <Input
              id={id}
              value={hinhAnhUrl}
              onChange={(e) => setHinhAnhUrl(e.target.value)}
              placeholder="https://..."
            />
          )}
        </Field>

        <Field label="Mô tả món & ghi chú bếp">
          {({ id }) => (
            <Textarea
              id={id}
              value={moTa}
              onChange={(e) => setMoTa(e.target.value)}
              placeholder="Mô tả hương vị, thành phần đặc trưng..."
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

interface CategoryFormModalProps {
  open: boolean;
  onClose: () => void;
  editingCategory?: DanhMucMon | null;
  onSave: (payload: {
    ma_danh_muc?: string;
    ten_danh_muc: string;
    truong_phai_am_thuc: CuisineSchool;
    thu_tu_hien_thi?: number;
    trang_thai?: 'HoatDong' | 'TamNgung';
  }) => Promise<ActionOutcome>;
}

export function CategoryFormModal({
  open,
  onClose,
  editingCategory,
  onSave,
}: CategoryFormModalProps) {
  const [tenDanhMuc, setTenDanhMuc] = useState('');
  const [truongPhai, setTruongPhai] = useState<CuisineSchool>('VietNam');
  const [thuTu, setThuTu] = useState('1');
  const [trangThai, setTrangThai] = useState<'HoatDong' | 'TamNgung'>('HoatDong');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingCategory) {
      setTenDanhMuc(editingCategory.ten_danh_muc);
      setTruongPhai(editingCategory.truong_phai_am_thuc);
      setThuTu(String(editingCategory.thu_tu_hien_thi));
      setTrangThai(editingCategory.trang_thai);
    } else {
      setTenDanhMuc('');
      setTruongPhai('VietNam');
      setThuTu('1');
      setTrangThai('HoatDong');
    }
  }, [open, editingCategory]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (tenDanhMuc.trim().length < 2) {
      setError('Tên danh mục phải có ít nhất 2 ký tự.');
      return;
    }
    setSubmitting(true);
    try {
      const outcome = await onSave({
        ma_danh_muc: editingCategory?.ma_danh_muc,
        ten_danh_muc: tenDanhMuc.trim(),
        truong_phai_am_thuc: truongPhai,
        thu_tu_hien_thi: Math.max(1, Number(thuTu) || 1),
        trang_thai: trangThai,
      });
      if (!outcome.ok) {
        setError(outcome.error || 'Không thể lưu danh mục.');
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
      eyebrow="MOD-03 · DANH MỤC THỰC ĐƠN"
      title={editingCategory ? 'Cập nhật danh mục món' : 'Thêm danh mục ẩm thực mới'}
      icon={<FolderPlus size={18} />}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Hủy
          </Button>
          <Button type="submit" form="category-form" variant="primary" loading={submitting}>
            {editingCategory ? 'Lưu danh mục' : 'Tạo danh mục'}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={handleSubmit} className="space-y-4">
        <Field label="Tên danh mục *">
          {({ id }) => (
            <Input
              id={id}
              data-autofocus
              value={tenDanhMuc}
              onChange={(e) => setTenDanhMuc(e.target.value)}
              placeholder="VD: Hải sản nướng, Dimsum..."
              required
            />
          )}
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Trường phái ẩm thực">
            {({ id }) => (
              <Select
                id={id}
                value={truongPhai}
                onChange={(e) => setTruongPhai(e.target.value as CuisineSchool)}
              >
                <option value="VietNam">Việt Nam</option>
                <option value="TrungHoa">Trung Hoa</option>
                <option value="NhatBan">Nhật Bản</option>
                <option value="HanQuoc">Hàn Quốc</option>
                <option value="ThaiLan">Thái Lan</option>
              </Select>
            )}
          </Field>
          <Field label="Thứ tự hiển thị">
            {({ id }) => (
              <Input
                id={id}
                type="number"
                min={1}
                value={thuTu}
                onChange={(e) => setThuTu(e.target.value)}
              />
            )}
          </Field>
        </div>
        <Field label="Trạng thái">
          {({ id }) => (
            <Select
              id={id}
              value={trangThai}
              onChange={(e) => setTrangThai(e.target.value as 'HoatDong' | 'TamNgung')}
            >
              <option value="HoatDong">Đang hoạt động</option>
              <option value="TamNgung">Tạm ngưng</option>
            </Select>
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
