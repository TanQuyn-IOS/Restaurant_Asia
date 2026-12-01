# Changelog — AC-RMS Mobile

## [1.0.0] - 2026-12-01

### Added
- **P0 (Nền tảng & Kết nối)**:
  - Khởi tạo khung Expo SDK 52, Expo Router, TypeScript strict, `eas.json`, cấu hình `.env` trỏ mặc định về `https://ac-rms-asian-restaurant.onrender.com`.
  - Xây dựng bộ Design Tokens "Atelier d'Asie" (`src/theme/tokens.ts`) đồng bộ 2 font (`Source Serif 4`, `Be Vietnam Pro`) và hệ màu 4 trạng thái bàn từ `Restaurant_Asia_Web`.
  - Xây dựng tầng nghiệp vụ thuần 27 bảng 3NF (`src/domain/*`), `apiClient` xử lý cold start Render 45s, `socketClient` realtime `acrms:state_updated`, `expo-secure-store` (JWT), `AsyncStorage` cache, `OfflineBanner`, màn hình Đăng nhập / Đổi mật khẩu / Cấu hình Server.
- **P1 (Cổng Khách hàng Mobile QR — MOD-M02)**:
  - Màn hình quét QR Camera (`expo-camera`) kèm nhập/chọn mã bàn thủ công.
  - Màn hình bàn khách cô lập (`app/(qr)/[tableId].tsx`), ẩn hoàn toàn đăng nhập nội bộ, hỗ trợ lọc 5 trường phái ẩm thực, chọn độ cay (0–3), theo dõi KDS realtime, bảng tạm tính, tra cứu thẻ thành viên bằng SĐT và gọi 4 loại hỗ trợ nhanh.
- **P2 (Sảnh, Phục vụ & Bếp KDS — MOD-M03, M04, M05)**:
  - Bottom Tabs động theo RBAC (`app/(staff)/_layout.tsx`).
  - Sơ đồ bàn 4 màu thời gian thực (`app/(staff)/floor.tsx`), đặt bàn trước, mở bàn 4 nhóm khách, chuyển/ghép/tách bàn, xử lý yêu cầu hỗ trợ QR và chốt chặn nút `DELETE` (FR-02).
  - Màn hình đơn bàn (`app/(staff)/order/[tableId].tsx`) gọi thêm món, hủy món chưa nấu (FR-11), chuông `Ting` + Haptic, đối chiếu món hoàn thành & Chốt Bill (FR-15).
  - Màn hình Bếp KDS (`app/(staff)/kds.tsx`) ưu tiên `VIP Flag`, cảnh báo món quá giờ, nút 1 chạm `Nhận nấu` → `Hoàn thành` (trừ kho BOM, nạp Bill, bắn `Ting`) và công tắc `Còn món / Hết món` realtime.
- **P3 (Thu ngân Read-Only, Nhân sự & Độc quyền Chủ — MOD-M06, M07, M08)**:
  - **P3-01 (`app/(staff)/cashier.tsx`)**: Màn hình Quầy Thu ngân POS chế độ Chỉ đọc (`ReadOnlyInvoiceView`, `PaymentSheet`), kiểm thử chốt chặn sửa món HTTP 403 qua `POST /api/v1/orders/:maOrder/modify-items` (FR-17), đối trừ tiền cọc + chiết khấu VIP + VAT 8%, xuất hóa đơn đỏ VAT (kiểm tra MST 10/13 chữ số), thu tiền Tiền mặt (tính tiền thối + mệnh giá nhanh) / Thẻ POS / VietQR và ghi bút toán `ThuHoaDon`.
  - **P3-02 (`app/(staff)/hr.tsx`)**: Màn hình Nhân sự với lịch phân công chi tiết (`Ca nào – Giờ nào – Khu vực nào`), phân ca mới kèm kiểm tra xung đột đơn nghỉ (`AssignShiftModal`), chấm công Check-in / Check-out trực tiếp, tạo đơn xin nghỉ (`CreateLeaveModal`), lọc 3 trạng thái `ĐÃ NGHỈ – ĐANG NGHỈ – SẮP NGHỈ` và phê duyệt tự động gán người trực thay ca.
  - **P3-03 (`app/(staff)/owner.tsx`)**: Màn hình Độc quyền Chủ nhà hàng gọi `GET /api/v1/owner/cashflow` hiển thị Sổ quỹ tách Tiền mặt / Ngân hàng & Lãi/Lỗ (`CashflowCard`), cảnh báo nguyên liệu dưới ngưỡng & lập phiếu nhập kho (`ImportStockModal`), cấp mới tài khoản (`POST /api/v1/staff`, `CreateStaffAccountModal`) và khóa/mở khóa tài khoản (`POST /api/v1/accounts/:id/toggle-lock`). Ẩn hoàn toàn tab Owner và chặn HTTP 403 đối với `Manager` cùng các vai trò phi-Chủ (FR-19).
  - Cập nhật thanh Bottom Tabs động đủ 6 vai trò nội bộ (`app/(staff)/_layout.tsx`), định tuyến mặc định theo role khi đăng nhập (`app/(auth)/login.tsx`, `app/index.tsx`), thêm nút kiểm chứng FR-19 403 trong `app/(staff)/profile.tsx`.
- **P4 (Kiểm thử ≥ 80%, Tối ưu UX/Accessibility & Đóng gói APK)**:
  - **P4-01**: Bổ sung bộ test `__tests__/p4CoverageAndEdgeCases.test.ts` và thiết lập ngưỡng coverage cứng (`thresholds: 80%`) trong `vitest.config.ts`. Đạt **41/41 tests xanh**, độ phủ **95.24% Statements/Lines**, **86.41% Branches**, **100% Functions** (`src/domain/*` đạt 94.17%, `src/services/*` đạt 99.61%).
  - **P4-02**: Bổ sung `RootErrorBoundary` bảo vệ toàn cục trong `app/_layout.tsx`; nâng cấp `OfflineBanner` với `ActivityIndicator` + bộ đếm giây đánh thức Render Free Tier + `accessibilityLiveRegion="polite"`; thêm `accessibilityRole="alert"` cho `AlertBanner`; xử lý bottom safe-area edge-to-edge trên Android SDK 58 cho Bottom Tabs (`app/(staff)/_layout.tsx`); rà soát vùng chạm ≥ 44–48pt trên `floor.tsx` và `login.tsx`; hoàn thiện version strategy (`versionCode`, `buildNumber`) trong `app.json`, `appVersionSource: "local"` trong `eas.json` và tài liệu `README.md` chuẩn đầy đủ.
- **Testing**:
  - 6 bộ Unit/Integration Test Vitest (`__tests__/*.test.ts`, **41/41 tests xanh**, coverage **95.24%**) kiểm chứng toàn bộ ràng buộc FR-02, FR-11, FR-15, FR-17, FR-19, FR-21, chuyển/ghép/tách bàn, giải mã QR, tra cứu SĐT thành viên, tính tiền/VAT, sổ quỹ/nhập kho/tài khoản, config URL và toàn bộ biên lỗi HTTP/network của `apiClient`.

### Fixed
- **Rà soát & vá lỗi toàn hệ thống + tối ưu giao diện Mobile (`2026-12-01`)**:
  - Chuẩn hóa thời gian hẹn đặt bàn (`normalizeSqlDateTimeInput`) sang chuẩn `YYYY-MM-DD HH:MM:SS` cho MySQL `DATETIME` trong `ReservationModal.tsx` & `createReservation`, gộp/tái sử dụng hồ sơ `tbl_khach_hang` theo SĐT chuẩn hóa, đồng thời giữ bút toán đặt cọc `ThuTienCoc` cho `Waitstaff` / `Cashier` / `Manager`.
  - Siết chặt RBAC `canManageFloorTables` / `canOperateFloorRole` & `canOperateKdsRole` ở cả Store lẫn UI (`floor.tsx`, `TableActionsModal.tsx`, `order/[tableId].tsx`), chặn `Cashier` thao tác bàn/món (FR-17), khóa chuyển trạng thái KDS (`canTransitionKdsStatus`) tránh trừ kho BOM 2 lần, chống lặp chuông `Ting` / Haptic từ echo Socket.IO, lọc dữ liệu nhạy cảm theo role trên Socket (`auth.token` + `sanitizeSnapshotForClient`), và xóa cache tài chính khi đăng xuất.
  - Bổ sung `Hủy đặt trước`, `Đóng phiên bàn trống`, chặn `Chốt Bill` khi còn món `DangCheBien` (`canLockBillForOrder`), rollback UI khi backend từ chối `/api/v1/sync` (HTTP 4xx), kiểm tra tuổi nhân viên `>= 16` & ngày hợp lệ, bộ đếm KDS realtime mỗi 30 giây, đồng bộ `serverDraft` URL, và `confirmActionDialog` hỗ trợ cả Mobile & Web.
  - Tái cấu trúc 10 hộp thoại bottom-sheet qua `BottomSheetModal` (`KeyboardAvoidingView` + `useSafeAreaInsets`), bổ sung safe-area đáy cho thanh giỏ hàng nổi (`(qr)/[tableId].tsx`, `order/[tableId].tsx`), chống cắt chữ nhãn nút trên `AppButton`, sửa layout `GuestSupportModal`, phụ đề `floor.tsx` theo vai trò và giờ đồng bộ địa phương ở `profile.tsx`.
  - Đồng bộ toàn bộ **7 bộ kiểm thử Vitest (`__tests__/*.test.ts`, 54/54 tests xanh)** bao gồm `__tests__/logicAuditRegressions.test.ts` (9 tests) và `__tests__/p4CoverageAndEdgeCases.test.ts` (13 tests).
  - Bổ sung tài liệu quy trình Git làm việc nhóm tách nhánh `mobile` khỏi `main` (`README.md`) kèm `.github/pull_request_template.md`.
- Nâng cấp toàn bộ dự án từ **Expo SDK 52 → Expo SDK 58** (`expo@~58.1.0`, `react@19.3.0`, `react-native@0.88.1`, `expo-router@~58.0.33`, `typescript@~6.0.3`) để khớp 100% với Expo Go SDK 58 trên thiết bị di động; cập nhật `tsconfig.json` (bỏ `baseUrl` deprecated trên TS 6), bỏ `backgroundColor` trên `<StatusBar>` (`app/_layout.tsx`) và thay `StyleSheet.absoluteFillObject` trong `app/(qr)/scan.tsx`.
- Khai báo trực tiếp `expo-asset` trong `package.json` để Metro resolver luôn tải ổn định `expo-asset`.
- Nâng `lucide-react-native` lên `^1.85.0` để tương thích React 19 (`npm ci` không cần `--legacy-peer-deps`), tối ưu nạp trực tiếp 5 tệp font cần dùng trong `app/_layout.tsx`, và tắt `recordAudioAndroid` cho `expo-camera` trong `app.json`.
