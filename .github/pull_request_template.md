## Mô tả ngắn gọn phần vừa sửa

- Màn hình / module thay đổi:
- Tóm tắt thay đổi:

## Kiểm tra trước khi Merge

- [ ] **Base branch** của PR là `mobile` (KHÔNG trỏ vào `main`)
- [ ] Đã kéo/merge bản mới nhất từ `origin/mobile` trước khi đẩy code
- [ ] Đã chạy `npm run typecheck` (0 lỗi)
- [ ] Đã chạy `npm test` (tất cả tests xanh)
- [ ] Có chỉnh sửa tệp dùng chung (`src/store/useMobileStore.ts`, `package.json`, `src/domain/businessRules.ts`, `src/types/database.ts`)? Nếu có, đã báo nhóm ghép sớm để hạn chế xung đột
