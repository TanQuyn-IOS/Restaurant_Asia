import { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  FolderPlus,
  Lock,
  Package,
  Plus,
  Search,
  UtensilsCrossed,
} from 'lucide-react';
import { CUISINE_META, ROLE_META } from '@/lib/labels';
import { useRestaurantStore } from '@/store/useRestaurantStore';
import type { CuisineSchool, MonAn } from '@/types/database';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardFooter, CardHeader, StatCard } from '@/components/ui/Card';
import { Input } from '@/components/ui/Form';
import { PageBody, PageHeader } from '@/components/ui/PageHeader';
import { Segmented } from '@/components/ui/Tabs';
import { AddDishModal } from './components/AddDishModal';
import { CategoryFormModal, EditDishModal } from './components/EditDishModal';
import { DishBomComboModal } from './components/DishBomComboModal';
import { MenuDishTable } from './components/MenuDishTable';
import {
  canAddMenuDish,
  canToggleDishAvailability,
  filterMenuDishes,
  type MenuFilterKey,
} from './menuHelpers';
import { useMenuData } from './useMenuData';

const CUISINE_ORDER: CuisineSchool[] = ['VietNam', 'TrungHoa', 'NhatBan', 'HanQuoc', 'ThaiLan'];

export function MenuPage() {
  const currentRole = useRestaurantStore((s) => s.currentRole);
  const snapshot = useRestaurantStore((s) => s.snapshot);
  const toggleDishAvailability = useRestaurantStore((s) => s.toggleDishAvailability);
  const addDishToMenu = useRestaurantStore((s) => s.addDishToMenu);
  const updateDish = useRestaurantStore((s) => s.updateDish);
  const setDishBom = useRestaurantStore((s) => s.setDishBom);
  const setComboComponents = useRestaurantStore((s) => s.setComboComponents);
  const upsertCategory = useRestaurantStore((s) => s.upsertCategory);

  const { rows, categories, stats, filterCounts } = useMenuData();

  const [filter, setFilter] = useState<MenuFilterKey>('ALL');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [editingDish, setEditingDish] = useState<MonAn | null>(null);
  const [bomDish, setBomDish] = useState<MonAn | null>(null);

  const allowAdd = canAddMenuDish(currentRole);
  const allowToggle = canToggleDishAvailability(currentRole);

  const filteredRows = useMemo(
    () => filterMenuDishes(rows, filter, query),
    [rows, filter, query],
  );

  const filterItems = useMemo(
    () => [
      { id: 'ALL' as const, label: 'Tất cả', count: filterCounts.ALL },
      ...CUISINE_ORDER.map((school) => ({
        id: school as MenuFilterKey,
        label: CUISINE_META[school].label,
        count: filterCounts[school],
      })),
      { id: 'COMBO' as const, label: 'Combo', count: filterCounts.COMBO },
    ],
    [filterCounts],
  );

  const addDisabledReason = allowAdd
    ? undefined
    : `Chỉ Chủ nhà hàng hoặc Quản lý sảnh được thêm món mới (vai trò hiện tại: ${ROLE_META[currentRole].label})`;

  const toggleDisabledReason = allowToggle
    ? undefined
    : 'Chỉ Chủ, Quản lý hoặc Bếp mới được bật/tắt trạng thái còn món';

  const handleToggleRow = (maMonAn: string) => {
    setExpandedId((prev) => (prev === maMonAn ? null : maMonAn));
  };

  return (
    <PageBody>
      <PageHeader
        eyebrow="Thực đơn Á Châu · MOD-03"
        title="Thực đơn & định mức BOM"
        description="Quản trị món ăn theo 5 trường phái ẩm thực Châu Á, gói Combo đoàn, định mức trừ kho BOM tự động và đồng bộ Còn/Hết món tức thì lên App phục vụ & Cổng QR."
        actions={
          <div className="flex flex-col items-end gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                icon={<FolderPlus size={16} />}
                disabled={!allowAdd}
                title={addDisabledReason}
                onClick={() => setCategoryOpen(true)}
              >
                Thêm danh mục
              </Button>
              <Button
                variant="primary"
                icon={<Plus size={16} />}
                disabled={!allowAdd}
                title={addDisabledReason}
                onClick={() => setAddOpen(true)}
              >
                Thêm món
              </Button>
            </div>
            {!allowAdd && (
              <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                <Lock size={12} aria-hidden />
                Chỉ Chủ / Quản lý được thêm/sửa thực đơn
              </span>
            )}
          </div>
        }
      />

      {/* 4 StatCards KPI */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Tổng số món"
          value={String(stats.total).padStart(2, '0')}
          hint="Thuộc 5 trường phái ẩm thực Á Châu"
          tone="neutral"
          icon={<UtensilsCrossed size={18} />}
        />
        <StatCard
          label="Đang phục vụ"
          value={String(stats.available).padStart(2, '0')}
          hint={`${stats.availablePct}% thực đơn đang mở bán`}
          tone="success"
          hintTone="success"
          icon={<CheckCircle2 size={18} />}
        />
        <StatCard
          label="Hết / Tạm ngưng"
          value={String(stats.unavailable).padStart(2, '0')}
          hint={
            stats.unavailable > 0
              ? 'Đã tự động khóa gọi trên POS & QR'
              : 'Toàn bộ thực đơn sẵn sàng'
          }
          tone={stats.unavailable > 0 ? 'danger' : 'neutral'}
          hintTone={stats.unavailable > 0 ? 'danger' : undefined}
          icon={<Ban size={18} />}
        />
        <StatCard
          label="Gói Combo đoàn"
          value={String(stats.combos).padStart(2, '0')}
          hint="Áp dụng bàn ghép & đặt cọc tiệc"
          tone="gold"
          icon={<Package size={18} />}
        />
      </div>

      {/* Bảng danh mục món ăn + định mức BOM mở rộng */}
      <Card>
        <CardHeader
          title="Danh sách thực đơn & đồng bộ trạng thái bếp"
          subtitle="Bấm vào từng dòng món để xem định mức trừ kho BOM hoặc thành phần gói Combo"
          action={
            !allowToggle && (
              <Badge tone="neutral" icon={<Lock size={12} aria-hidden />}>
                Chế độ chỉ xem ({ROLE_META[currentRole].short})
              </Badge>
            )
          }
        />

        <CardBody className="pb-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <Segmented
              label="Lọc theo trường phái ẩm thực"
              items={filterItems}
              value={filter}
              onChange={setFilter}
            />

            <div className="relative w-full lg:w-72">
              <Search
                size={15}
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted"
              />
              <Input
                type="search"
                aria-label="Tìm kiếm món ăn hoặc nguyên liệu BOM"
                placeholder="Tìm tên món, mã món, nguyên liệu..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-9 pl-9"
              />
            </div>
          </div>
        </CardBody>

        <MenuDishTable
          rows={filteredRows}
          expandedId={expandedId}
          allowToggle={allowToggle}
          allowEdit={allowAdd}
          toggleDisabledReason={toggleDisabledReason}
          hasActiveFilters={filter !== 'ALL' || Boolean(query)}
          onToggleExpand={handleToggleRow}
          onResetFilters={() => {
            setFilter('ALL');
            setQuery('');
          }}
          onChangeStatus={toggleDishAvailability}
          onEditDish={setEditingDish}
          onEditBomOrCombo={setBomDish}
        />

        <CardFooter>
          <span className="text-xs text-ink-muted">
            Hiển thị <span className="num font-medium text-ink">{filteredRows.length}</span> /{' '}
            <span className="num">{rows.length}</span> món ăn · Đồng bộ tức thì với Bếp KDS và Cổng QR
          </span>
          {!allowToggle && (
            <span className="text-xs text-ink-muted">
              Để bật/tắt còn món, hãy chuyển sang vai trò Chủ, Quản lý hoặc Bếp.
            </span>
          )}
        </CardFooter>
      </Card>

      <AddDishModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        categories={categories}
        onSubmit={addDishToMenu}
      />

      <CategoryFormModal
        open={categoryOpen}
        onClose={() => setCategoryOpen(false)}
        onSave={upsertCategory}
      />

      <EditDishModal
        open={Boolean(editingDish)}
        onClose={() => setEditingDish(null)}
        dish={editingDish}
        categories={categories}
        onSave={updateDish}
      />

      <DishBomComboModal
        open={Boolean(bomDish)}
        onClose={() => setBomDish(null)}
        dish={bomDish}
        allDishes={snapshot.tbl_mon_an}
        ingredients={snapshot.tbl_nguyen_lieu}
        bomRows={snapshot.tbl_dinh_muc_mon}
        comboRows={snapshot.tbl_chi_tiet_combo}
        onSaveBom={setDishBom}
        onSaveCombo={setComboComponents}
      />
    </PageBody>
  );
}
