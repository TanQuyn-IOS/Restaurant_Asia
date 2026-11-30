import { useEffect, useState } from 'react';
import { Check, LayoutGrid, Pencil, QrCode, Trash2 } from 'lucide-react';
import { useRestaurantStore } from '@/store/useRestaurantStore';
import type { TableType } from '@/types/database';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Form';
import { Modal } from '@/components/ui/Overlay';
import { Segmented } from '@/components/ui/Tabs';

interface SpaceErrors {
  code?: string;
  name?: string;
  seats?: string;
  submit?: string;
}

export function AddSpaceModal({
  open,
  defaultZoneId,
  onCreatedZone,
  onClose,
}: {
  open: boolean;
  defaultZoneId: string;
  onCreatedZone?: (maKhuVuc: string) => void;
  onClose: () => void;
}) {
  const snapshot = useRestaurantStore((s) => s.snapshot);
  const addTable = useRestaurantStore((s) => s.addTable);
  const updateTable = useRestaurantStore((s) => s.updateTable);
  const deleteTable = useRestaurantStore((s) => s.deleteTable);
  const addArea = useRestaurantStore((s) => s.addArea);
  const updateArea = useRestaurantStore((s) => s.updateArea);
  const deleteArea = useRestaurantStore((s) => s.deleteArea);

  const [mode, setMode] = useState<'table' | 'area' | 'manage'>('table');
  const [manageTarget, setManageTarget] = useState<'table' | 'area'>('table');

  // Form thêm bàn
  const [maBan, setMaBan] = useState('');
  const [tenBan, setTenBan] = useState('');
  const [maKhuVuc, setMaKhuVuc] = useState('');
  const [loaiBan, setLoaiBan] = useState<TableType>('Thuong');
  const [soGhe, setSoGhe] = useState(4);

  // Form thêm khu vực
  const [areaCode, setAreaCode] = useState('');
  const [areaName, setAreaName] = useState('');
  const [areaCap, setAreaCap] = useState(40);
  const [areaDesc, setAreaDesc] = useState('');

  // Form sửa / xóa bàn hoặc khu vực
  const [editTableId, setEditTableId] = useState('');
  const [editTableName, setEditTableName] = useState('');
  const [editTableZone, setEditTableZone] = useState('');
  const [editTableType, setEditTableType] = useState<TableType>('Thuong');
  const [editTableSeats, setEditTableSeats] = useState(4);

  const [editAreaId, setEditAreaId] = useState('');
  const [editAreaName, setEditAreaName] = useState('');
  const [editAreaCap, setEditAreaCap] = useState(40);
  const [editAreaStatus, setEditAreaStatus] = useState<'HoatDong' | 'BaoTri'>('HoatDong');
  const [editAreaDesc, setEditAreaDesc] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<SpaceErrors>({});

  useEffect(() => {
    if (!open) return;
    setMode('table');
    setManageTarget('table');
    setMaBan('');
    setTenBan('');
    const validZone =
      snapshot.tbl_khu_vuc.find((z) => z.ma_khu_vuc === defaultZoneId)?.ma_khu_vuc ??
      snapshot.tbl_khu_vuc[0]?.ma_khu_vuc ??
      '';
    setMaKhuVuc(validZone);
    setLoaiBan('Thuong');
    setSoGhe(4);
    setAreaCode('');
    setAreaName('');
    setAreaCap(40);
    setAreaDesc('');

    const firstTable = snapshot.tbl_ban[0];
    if (firstTable) {
      setEditTableId(firstTable.ma_ban);
      setEditTableName(firstTable.ten_ban);
      setEditTableZone(firstTable.ma_khu_vuc);
      setEditTableType(firstTable.loai_ban);
      setEditTableSeats(firstTable.so_ghe);
    }
    const firstZone = snapshot.tbl_khu_vuc.find((z) => z.ma_khu_vuc === validZone) ?? snapshot.tbl_khu_vuc[0];
    if (firstZone) {
      setEditAreaId(firstZone.ma_khu_vuc);
      setEditAreaName(firstZone.ten_khu_vuc);
      setEditAreaCap(firstZone.suc_chua_toi_da);
      setEditAreaStatus(firstZone.trang_thai);
      setEditAreaDesc(firstZone.mo_ta ?? '');
    }
    setErrors({});
  }, [open, defaultZoneId, snapshot.tbl_khu_vuc, snapshot.tbl_ban]);

  const handleSelectEditTable = (id: string) => {
    setEditTableId(id);
    setErrors({});
    const t = snapshot.tbl_ban.find((b) => b.ma_ban === id);
    if (t) {
      setEditTableName(t.ten_ban);
      setEditTableZone(t.ma_khu_vuc);
      setEditTableType(t.loai_ban);
      setEditTableSeats(t.so_ghe);
    }
  };

  const handleSelectEditArea = (id: string) => {
    setEditAreaId(id);
    setErrors({});
    const z = snapshot.tbl_khu_vuc.find((k) => k.ma_khu_vuc === id);
    if (z) {
      setEditAreaName(z.ten_khu_vuc);
      setEditAreaCap(z.suc_chua_toi_da);
      setEditAreaStatus(z.trang_thai);
      setEditAreaDesc(z.mo_ta ?? '');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'manage') return;
    const nextErr: SpaceErrors = {};

    if (mode === 'table') {
      const cleanCode = maBan.trim().toUpperCase();
      if (!cleanCode) nextErr.code = 'Nhập mã bàn (VD: B-105).';
      else if (snapshot.tbl_ban.some((b) => b.ma_ban.toUpperCase() === cleanCode)) {
        nextErr.code = `Mã bàn ${cleanCode} đã tồn tại trên sơ đồ.`;
      }
      if (!tenBan.trim()) nextErr.name = 'Nhập tên hiển thị cho bàn.';
      if (!Number.isFinite(soGhe) || soGhe < 2 || soGhe > 24) {
        nextErr.seats = 'Số ghế cần từ 2 đến 24.';
      }
      if (Object.keys(nextErr).length > 0) {
        setErrors(nextErr);
        return;
      }

      setSubmitting(true);
      try {
        const res = await addTable({
          ma_ban: cleanCode,
          ten_ban: tenBan.trim(),
          ma_khu_vuc: maKhuVuc,
          loai_ban: loaiBan,
          so_ghe: Math.round(soGhe),
        });
        if (!res.ok) {
          setErrors({ submit: res.error || 'Không thể thêm bàn.' });
          return;
        }
        onClose();
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const cleanArea = areaCode.trim().toUpperCase();
    const cleanAreaName = areaName.trim();
    if (!cleanArea) nextErr.code = 'Nhập mã khu vực (VD: KV-ST).';
    else if (snapshot.tbl_khu_vuc.some((k) => k.ma_khu_vuc.toUpperCase() === cleanArea)) {
      nextErr.code = `Mã khu vực ${cleanArea} đã tồn tại.`;
    }
    if (!cleanAreaName) nextErr.name = 'Nhập tên khu vực mới.';
    else if (
      snapshot.tbl_khu_vuc.some(
        (k) => k.ten_khu_vuc.trim().toLowerCase() === cleanAreaName.toLowerCase(),
      )
    ) {
      nextErr.name = `Tên khu vực "${cleanAreaName}" đã tồn tại.`;
    }
    if (!Number.isFinite(areaCap) || areaCap < 4) nextErr.seats = 'Sức chứa tối thiểu 4 khách.';

    if (Object.keys(nextErr).length > 0) {
      setErrors(nextErr);
      return;
    }

    setSubmitting(true);
    try {
      const res = await addArea({
        ma_khu_vuc: cleanArea,
        ten_khu_vuc: cleanAreaName,
        suc_chua_toi_da: Math.round(areaCap),
        mo_ta: areaDesc.trim() || null,
      });
      if (!res.ok) {
        setErrors({ submit: res.error || 'Không thể thêm khu vực.' });
        return;
      }
      onCreatedZone?.(cleanArea);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const previewQr = maBan.trim()
    ? `QR-ACRMS-${maBan.trim().toUpperCase().replace(/[^A-Z0-9]/gi, '')}`
    : 'QR-ACRMS-B105';

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      icon={<LayoutGrid size={20} />}
      eyebrow="Cấu hình sảnh · Chủ / Quản lý"
      title="Quản lý bàn & khu vực"
      description="Bổ sung bàn ăn mới (tự sinh mã QR cố định), mở rộng hoặc chỉnh sửa / xóa bàn và khu vực chưa có khách."
      footer={
        mode === 'manage' ? (
          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={submitting}>
              Hủy
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="add-space-form"
              icon={<Check size={16} />}
              loading={submitting}
            >
              {mode === 'table' ? 'Tạo bàn mới' : 'Tạo khu vực mới'}
            </Button>
          </>
        )
      }
    >
      <form id="add-space-form" onSubmit={handleSubmit} className="space-y-4">
        <Segmented
          label="Chọn thao tác cấu hình sảnh"
          value={mode}
          onChange={(next) => {
            setMode(next);
            setErrors({});
          }}
          items={[
            { id: 'table', label: 'Thêm bàn mới' },
            { id: 'area', label: 'Thêm khu vực' },
            { id: 'manage', label: 'Sửa / Xóa' },
          ]}
        />

        {errors.submit && (
          <p className="rounded-md bg-st-serving-soft px-3 py-2 text-xs font-medium text-st-serving-ink">
            {errors.submit}
          </p>
        )}

        {mode === 'manage' ? (
          <div className="space-y-4">
            <div className="flex gap-2">
              <Button
                size="sm"
                variant={manageTarget === 'table' ? 'primary' : 'secondary'}
                onClick={() => {
                  setManageTarget('table');
                  setErrors({});
                }}
              >
                Quản lý bàn ({snapshot.tbl_ban.length})
              </Button>
              <Button
                size="sm"
                variant={manageTarget === 'area' ? 'primary' : 'secondary'}
                onClick={() => {
                  setManageTarget('area');
                  setErrors({});
                }}
              >
                Quản lý khu vực ({snapshot.tbl_khu_vuc.length})
              </Button>
            </div>

            {manageTarget === 'table' ? (
              <div className="space-y-3 rounded-lg border border-line bg-paper-warm p-4">
                <Field label="Chọn bàn cần sửa / xóa">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={editTableId}
                      onChange={(e) => handleSelectEditTable(e.target.value)}
                    >
                      {snapshot.tbl_ban.map((b) => (
                        <option key={b.ma_ban} value={b.ma_ban}>
                          {b.ma_ban} — {b.ten_ban} ({b.trang_thai_ban})
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Tên hiển thị">
                    {({ id }) => (
                      <Input
                        id={id}
                        value={editTableName}
                        onChange={(e) => setEditTableName(e.target.value)}
                      />
                    )}
                  </Field>
                  <Field label="Khu vực">
                    {({ id }) => (
                      <Select
                        id={id}
                        value={editTableZone}
                        onChange={(e) => setEditTableZone(e.target.value)}
                      >
                        {snapshot.tbl_khu_vuc.map((z) => (
                          <option key={z.ma_khu_vuc} value={z.ma_khu_vuc}>
                            {z.ten_khu_vuc}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  <Field label="Loại bàn">
                    {({ id }) => (
                      <Select
                        id={id}
                        value={editTableType}
                        onChange={(e) => setEditTableType(e.target.value as TableType)}
                      >
                        <option value="Thuong">Bàn thường</option>
                        <option value="VIP">Bàn VIP</option>
                        <option value="BanDai">Bàn dài / Khách đoàn</option>
                      </Select>
                    )}
                  </Field>
                  <Field label="Số ghế">
                    {({ id }) => (
                      <Input
                        id={id}
                        type="number"
                        min={2}
                        max={24}
                        value={editTableSeats}
                        onChange={(e) => setEditTableSeats(Number(e.target.value))}
                      />
                    )}
                  </Field>
                </div>
                <div className="flex flex-wrap justify-between gap-2 pt-2">
                  <Button
                    size="sm"
                    variant="danger"
                    icon={<Trash2 size={14} />}
                    loading={submitting}
                    onClick={async () => {
                      if (!editTableId) return;
                      setSubmitting(true);
                      setErrors({});
                      const res = await deleteTable(editTableId);
                      setSubmitting(false);
                      if (!res.ok) setErrors({ submit: res.error || 'Không thể xóa bàn.' });
                      else onClose();
                    }}
                  >
                    Xóa bàn này
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<Pencil size={14} />}
                    loading={submitting}
                    onClick={async () => {
                      if (!editTableId) return;
                      setSubmitting(true);
                      setErrors({});
                      const res = await updateTable(editTableId, {
                        ten_ban: editTableName.trim(),
                        ma_khu_vuc: editTableZone,
                        loai_ban: editTableType,
                        so_ghe: Math.max(2, Math.round(editTableSeats)),
                      });
                      setSubmitting(false);
                      if (!res.ok) setErrors({ submit: res.error || 'Không thể cập nhật bàn.' });
                      else onClose();
                    }}
                  >
                    Lưu thay đổi bàn
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 rounded-lg border border-line bg-paper-warm p-4">
                <Field label="Chọn khu vực cần sửa / xóa">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={editAreaId}
                      onChange={(e) => handleSelectEditArea(e.target.value)}
                    >
                      {snapshot.tbl_khu_vuc.map((z) => (
                        <option key={z.ma_khu_vuc} value={z.ma_khu_vuc}>
                          {z.ma_khu_vuc} — {z.ten_khu_vuc}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Tên khu vực">
                    {({ id }) => (
                      <Input
                        id={id}
                        value={editAreaName}
                        onChange={(e) => setEditAreaName(e.target.value)}
                      />
                    )}
                  </Field>
                  <Field label="Sức chứa tối đa">
                    {({ id }) => (
                      <Input
                        id={id}
                        type="number"
                        min={4}
                        max={300}
                        value={editAreaCap}
                        onChange={(e) => setEditAreaCap(Number(e.target.value))}
                      />
                    )}
                  </Field>
                </div>
                <Field label="Trạng thái khu vực">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={editAreaStatus}
                      onChange={(e) => setEditAreaStatus(e.target.value as 'HoatDong' | 'BaoTri')}
                    >
                      <option value="HoatDong">Đang hoạt động</option>
                      <option value="BaoTri">Đang bảo trì</option>
                    </Select>
                  )}
                </Field>
                <Field label="Mô tả">
                  {({ id }) => (
                    <Textarea
                      id={id}
                      value={editAreaDesc}
                      onChange={(e) => setEditAreaDesc(e.target.value)}
                    />
                  )}
                </Field>
                <div className="flex flex-wrap justify-between gap-2 pt-2">
                  <Button
                    size="sm"
                    variant="danger"
                    icon={<Trash2 size={14} />}
                    loading={submitting}
                    onClick={async () => {
                      if (!editAreaId) return;
                      setSubmitting(true);
                      setErrors({});
                      const res = await deleteArea(editAreaId);
                      setSubmitting(false);
                      if (!res.ok) setErrors({ submit: res.error || 'Không thể xóa khu vực.' });
                      else onClose();
                    }}
                  >
                    Xóa khu vực này
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<Pencil size={14} />}
                    loading={submitting}
                    onClick={async () => {
                      if (!editAreaId) return;
                      setSubmitting(true);
                      setErrors({});
                      const res = await updateArea(editAreaId, {
                        ten_khu_vuc: editAreaName.trim(),
                        suc_chua_toi_da: Math.max(4, Math.round(editAreaCap)),
                        trang_thai: editAreaStatus,
                        mo_ta: editAreaDesc.trim() || null,
                      });
                      setSubmitting(false);
                      if (!res.ok) setErrors({ submit: res.error || 'Không thể cập nhật khu vực.' });
                      else onClose();
                    }}
                  >
                    Lưu thay đổi khu vực
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : mode === 'table' ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Mã bàn" error={errors.code}>
                {({ id, describedBy, invalid }) => (
                  <Input
                    id={id}
                    aria-describedby={describedBy}
                    invalid={invalid}
                    placeholder="VD: B-105"
                    value={maBan}
                    onChange={(e) => {
                      setMaBan(e.target.value);
                      setErrors((prev) => ({ ...prev, code: undefined }));
                    }}
                  />
                )}
              </Field>

              <Field label="Tên hiển thị" error={errors.name}>
                {({ id, describedBy, invalid }) => (
                  <Input
                    id={id}
                    aria-describedby={describedBy}
                    invalid={invalid}
                    placeholder="VD: Bàn 105"
                    value={tenBan}
                    onChange={(e) => {
                      setTenBan(e.target.value);
                      setErrors((prev) => ({ ...prev, name: undefined }));
                    }}
                  />
                )}
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Khu vực">
                {({ id }) => (
                  <Select id={id} value={maKhuVuc} onChange={(e) => setMaKhuVuc(e.target.value)}>
                    {snapshot.tbl_khu_vuc.map((z) => (
                      <option key={z.ma_khu_vuc} value={z.ma_khu_vuc}>
                        {z.ten_khu_vuc}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>

              <Field label="Loại bàn">
                {({ id }) => (
                  <Select
                    id={id}
                    value={loaiBan}
                    onChange={(e) => setLoaiBan(e.target.value as TableType)}
                  >
                    <option value="Thuong">Bàn thường</option>
                    <option value="VIP">Phòng VIP</option>
                    <option value="BanDai">Bàn dài đoàn</option>
                  </Select>
                )}
              </Field>

              <Field label="Số ghế" error={errors.seats}>
                {({ id, describedBy, invalid }) => (
                  <Input
                    id={id}
                    type="number"
                    min={2}
                    max={24}
                    aria-describedby={describedBy}
                    invalid={invalid}
                    value={soGhe}
                    onChange={(e) => setSoGhe(Number(e.target.value))}
                    className="num"
                  />
                )}
              </Field>
            </div>

            <div className="flex items-center gap-3 rounded-lg border border-line bg-paper-warm px-4 py-3 text-xs text-ink-soft">
              <QrCode size={16} className="shrink-0 text-primary" aria-hidden />
              <span>
                Mã QR cố định tự sinh: <span className="num font-medium text-ink">{previewQr}</span> · Trạng thái khởi
                tạo: <span className="font-medium text-st-empty-ink">Trống</span>.
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Mã khu vực" error={errors.code}>
                {({ id, describedBy, invalid }) => (
                  <Input
                    id={id}
                    aria-describedby={describedBy}
                    invalid={invalid}
                    placeholder="VD: KV-ST"
                    value={areaCode}
                    onChange={(e) => {
                      setAreaCode(e.target.value);
                      setErrors((prev) => ({ ...prev, code: undefined }));
                    }}
                  />
                )}
              </Field>

              <Field label="Sức chứa tối đa (khách)" error={errors.seats}>
                {({ id, describedBy, invalid }) => (
                  <Input
                    id={id}
                    type="number"
                    min={4}
                    max={300}
                    aria-describedby={describedBy}
                    invalid={invalid}
                    value={areaCap}
                    onChange={(e) => setAreaCap(Number(e.target.value))}
                    className="num"
                  />
                )}
              </Field>
            </div>

            <Field label="Tên khu vực" error={errors.name}>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  placeholder="VD: Sân Thượng Tầng 3 (Vườn Trà)"
                  value={areaName}
                  onChange={(e) => {
                    setAreaName(e.target.value);
                    setErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                />
              )}
            </Field>

            <Field label="Mô tả không gian">
              {({ id }) => (
                <Textarea
                  id={id}
                  placeholder="Mô tả ngắn về vị trí, nhóm khách phù hợp…"
                  value={areaDesc}
                  onChange={(e) => setAreaDesc(e.target.value)}
                />
              )}
            </Field>
          </>
        )}
      </form>
    </Modal>
  );
}
