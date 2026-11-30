import { useEffect, useState, type FormEvent } from 'react';
import { Layers, Plus, Scale, Trash2 } from 'lucide-react';
import type { ChiTietCombo, DinhMucMon, MonAn, NguyenLieu } from '@/types/database';
import type { ActionOutcome } from '@/store/useRestaurantStore';
import { formatVnd } from '@/lib/format';
import { Modal } from '@/components/ui/Overlay';
import { Field, Input, Select } from '@/components/ui/Form';
import { Button, IconButton } from '@/components/ui/Button';

interface DishBomComboModalProps {
  open: boolean;
  onClose: () => void;
  dish: MonAn | null;
  allDishes: MonAn[];
  ingredients: NguyenLieu[];
  bomRows: DinhMucMon[];
  comboRows: ChiTietCombo[];
  onSaveBom: (
    maMonAn: string,
    items: { ma_nguyen_lieu: string; dinh_luong_tieu_hao: number; ty_le_hao_hut: number }[],
  ) => Promise<ActionOutcome>;
  onSaveCombo: (
    maCombo: string,
    components: { ma_mon_thanh_phan: string; so_luong_mon: number; ghi_chu_combo?: string | null }[],
  ) => Promise<ActionOutcome>;
}

interface BomDraftRow {
  ma_nguyen_lieu: string;
  dinh_luong_tieu_hao: string;
  ty_le_hao_hut: string;
}

interface ComboDraftRow {
  ma_mon_thanh_phan: string;
  so_luong_mon: string;
  ghi_chu_combo: string;
}

export function DishBomComboModal({
  open,
  onClose,
  dish,
  allDishes,
  ingredients,
  bomRows,
  comboRows,
  onSaveBom,
  onSaveCombo,
}: DishBomComboModalProps) {
  const [bomDraft, setBomDraft] = useState<BomDraftRow[]>([]);
  const [comboDraft, setComboDraft] = useState<ComboDraftRow[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !dish) return;
    setError('');
    setBomDraft(
      bomRows
        .filter((b) => b.ma_mon_an === dish.ma_mon_an)
        .map((b) => ({
          ma_nguyen_lieu: b.ma_nguyen_lieu,
          dinh_luong_tieu_hao: String(b.dinh_luong_tieu_hao),
          ty_le_hao_hut: String(b.ty_le_hao_hut),
        })),
    );
    setComboDraft(
      comboRows
        .filter((c) => c.ma_combo === dish.ma_mon_an)
        .map((c) => ({
          ma_mon_thanh_phan: c.ma_mon_thanh_phan,
          so_luong_mon: String(c.so_luong_mon),
          ghi_chu_combo: c.ghi_chu_combo ?? '',
        })),
    );
  }, [open, dish, bomRows, comboRows]);

  if (!dish) return null;

  const singleDishes = allDishes.filter((d) => d.ma_mon_an !== dish.ma_mon_an && !d.is_combo);

  const handleAddBomRow = () => {
    const used = new Set(bomDraft.map((r) => r.ma_nguyen_lieu));
    const candidate = ingredients.find((i) => !used.has(i.ma_nguyen_lieu)) ?? ingredients[0];
    if (!candidate) return;
    setBomDraft((prev) => [
      ...prev,
      { ma_nguyen_lieu: candidate.ma_nguyen_lieu, dinh_luong_tieu_hao: '0.1', ty_le_hao_hut: '0.05' },
    ]);
  };

  const handleAddComboRow = () => {
    const used = new Set(comboDraft.map((r) => r.ma_mon_thanh_phan));
    const candidate = singleDishes.find((d) => !used.has(d.ma_mon_an)) ?? singleDishes[0];
    if (!candidate) return;
    setComboDraft((prev) => [
      ...prev,
      { ma_mon_thanh_phan: candidate.ma_mon_an, so_luong_mon: '1', ghi_chu_combo: '' },
    ]);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (dish.is_combo) {
        if (comboDraft.length === 0) {
          setError('Combo phải có ít nhất 1 món thành phần.');
          return;
        }
        const payload = comboDraft.map((r) => ({
          ma_mon_thanh_phan: r.ma_mon_thanh_phan,
          so_luong_mon: Math.max(1, Math.round(Number(r.so_luong_mon) || 1)),
          ghi_chu_combo: r.ghi_chu_combo.trim() || null,
        }));
        const res = await onSaveCombo(dish.ma_mon_an, payload);
        if (!res.ok) {
          setError(res.error || 'Không thể lưu cấu hình Combo.');
          return;
        }
      } else {
        const payload = bomDraft.map((r) => ({
          ma_nguyen_lieu: r.ma_nguyen_lieu,
          dinh_luong_tieu_hao: Math.max(0.001, Number(r.dinh_luong_tieu_hao) || 0.01),
          ty_le_hao_hut: Math.min(0.9, Math.max(0, Number(r.ty_le_hao_hut) || 0)),
        }));
        const res = await onSaveBom(dish.ma_mon_an, payload);
        if (!res.ok) {
          setError(res.error || 'Không thể lưu định lượng nguyên liệu (BOM).');
          return;
        }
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
      eyebrow={`MOD-03 · ${dish.is_combo ? 'THÀNH PHẦN COMBO' : 'ĐỊNH LƯỢNG BOM'}`}
      title={dish.ten_mon_an}
      icon={dish.is_combo ? <Layers size={18} /> : <Scale size={18} />}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Hủy
          </Button>
          <Button type="submit" form="bom-combo-form" variant="primary" loading={submitting}>
            {dish.is_combo ? 'Lưu thành phần Combo' : 'Lưu định lượng BOM'}
          </Button>
        </>
      }
    >
      <form id="bom-combo-form" onSubmit={handleSubmit} className="space-y-4">
        {dish.is_combo ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-ink-muted">
                Khi bếp chế biến Combo này, kho sẽ tự động trừ định lượng nguyên liệu của từng món thành phần.
              </p>
              <Button size="sm" variant="secondary" icon={<Plus size={14} />} onClick={handleAddComboRow}>
                Thêm món
              </Button>
            </div>
            {comboDraft.length === 0 ? (
              <p className="rounded-md bg-sunken px-3 py-4 text-center text-xs text-ink-muted">
                Chưa có món thành phần nào trong Combo. Nhấn "Thêm món" để cấu hình.
              </p>
            ) : (
              <div className="space-y-2.5">
                {comboDraft.map((row, idx) => (
                  <div
                    key={`${row.ma_mon_thanh_phan}-${idx}`}
                    className="grid items-end gap-2 rounded-lg border border-line bg-paper p-3 sm:grid-cols-12"
                  >
                    <div className="sm:col-span-6">
                      <Field label="Món thành phần">
                        {({ id }) => (
                          <Select
                            id={id}
                            value={row.ma_mon_thanh_phan}
                            onChange={(e) =>
                              setComboDraft((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, ma_mon_thanh_phan: e.target.value } : it,
                                ),
                              )
                            }
                          >
                            {singleDishes.map((d) => (
                              <option key={d.ma_mon_an} value={d.ma_mon_an}>
                                {d.ten_mon_an} ({formatVnd(d.don_gia)})
                              </option>
                            ))}
                          </Select>
                        )}
                      </Field>
                    </div>
                    <div className="sm:col-span-2">
                      <Field label="Số phần">
                        {({ id }) => (
                          <Input
                            id={id}
                            type="number"
                            min={1}
                            value={row.so_luong_mon}
                            onChange={(e) =>
                              setComboDraft((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, so_luong_mon: e.target.value } : it,
                                ),
                              )
                            }
                          />
                        )}
                      </Field>
                    </div>
                    <div className="sm:col-span-3">
                      <Field label="Ghi chú">
                        {({ id }) => (
                          <Input
                            id={id}
                            value={row.ghi_chu_combo}
                            onChange={(e) =>
                              setComboDraft((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, ghi_chu_combo: e.target.value } : it,
                                ),
                              )
                            }
                            placeholder="VD: Dùng kèm lẩu"
                          />
                        )}
                      </Field>
                    </div>
                    <div className="flex justify-end sm:col-span-1">
                      <IconButton
                        label="Xóa món thành phần"
                        onClick={() => setComboDraft((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 size={15} className="text-st-serving-ink" />
                      </IconButton>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-ink-muted">
                Định mức trừ kho khi bếp hoàn thành 1 phần ăn. Khi nguyên liệu chạm 0, món tự chuyển Tạm hết.
              </p>
              <Button size="sm" variant="secondary" icon={<Plus size={14} />} onClick={handleAddBomRow}>
                Thêm nguyên liệu
              </Button>
            </div>
            {bomDraft.length === 0 ? (
              <p className="rounded-md bg-sunken px-3 py-4 text-center text-xs text-ink-muted">
                Món ăn chưa có công thức định lượng BOM.
              </p>
            ) : (
              <div className="space-y-2.5">
                {bomDraft.map((row, idx) => {
                  const ing = ingredients.find((i) => i.ma_nguyen_lieu === row.ma_nguyen_lieu);
                  return (
                    <div
                      key={`${row.ma_nguyen_lieu}-${idx}`}
                      className="grid items-end gap-2 rounded-lg border border-line bg-paper p-3 sm:grid-cols-12"
                    >
                      <div className="sm:col-span-5">
                        <Field label={`Nguyên liệu (${ing?.don_vi_tinh ?? 'đơn vị'})`}>
                          {({ id }) => (
                            <Select
                              id={id}
                              value={row.ma_nguyen_lieu}
                              onChange={(e) =>
                                setBomDraft((prev) =>
                                  prev.map((it, i) =>
                                    i === idx ? { ...it, ma_nguyen_lieu: e.target.value } : it,
                                  ),
                                )
                              }
                            >
                              {ingredients.map((item) => (
                                <option key={item.ma_nguyen_lieu} value={item.ma_nguyen_lieu}>
                                  {item.ten_nguyen_lieu} ({item.don_vi_tinh})
                                </option>
                              ))}
                            </Select>
                          )}
                        </Field>
                      </div>
                      <div className="sm:col-span-3">
                        <Field label="Định lượng / phần">
                          {({ id }) => (
                            <Input
                              id={id}
                              type="number"
                              min={0.001}
                              step="0.005"
                              value={row.dinh_luong_tieu_hao}
                              onChange={(e) =>
                                setBomDraft((prev) =>
                                  prev.map((it, i) =>
                                    i === idx ? { ...it, dinh_luong_tieu_hao: e.target.value } : it,
                                  ),
                                )
                              }
                            />
                          )}
                        </Field>
                      </div>
                      <div className="sm:col-span-3">
                        <Field label="Hao hụt (0 - 0.5)">
                          {({ id }) => (
                            <Input
                              id={id}
                              type="number"
                              min={0}
                              max={0.9}
                              step="0.01"
                              value={row.ty_le_hao_hut}
                              onChange={(e) =>
                                setBomDraft((prev) =>
                                  prev.map((it, i) =>
                                    i === idx ? { ...it, ty_le_hao_hut: e.target.value } : it,
                                  ),
                                )
                              }
                            />
                          )}
                        </Field>
                      </div>
                      <div className="flex justify-end sm:col-span-1">
                        <IconButton
                          label="Xóa nguyên liệu"
                          onClick={() => setBomDraft((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <Trash2 size={15} className="text-st-serving-ink" />
                        </IconButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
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
