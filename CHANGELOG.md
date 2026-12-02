# Changelog — AC-RMS Mobile

## [1.1.1] - 2026-12-02

### Added
- **Thêm nhà cung cấp mới (`src/domain/managementRules.ts`, `src/services/apiClient.ts`, `src/store/useMobileStore.ts`, `src/components/domain/CreateSupplierModal.tsx`, `app/(staff)/owner.tsx`, `src/components/domain/ImportStockModal.tsx`)**:
  - Cho phép Chủ nhà hàng (`Owner`) thêm nhà cung cấp mới (tự sinh mã `NCC-xx` hoặc nhập mã tùy chỉnh, kiểm tra trùng mã/SĐT/tên, công nợ đầu kỳ ≥ 0), gọi `POST /api/v1/owner/suppliers` kèm fallback `/api/v1/sync`.
  - Hiển thị danh sách nhà cung cấp trực tiếp trong thẻ **Nhà cung cấp & Công nợ** trên màn `Owner` (tab Kho) kèm nút **Thêm NCC** và lối tắt **+ Thêm nhà cung cấp mới** ngay trong hộp thoại `ImportStockModal`.

### Fixed
- **Lịch ca (`src/components/domain/ShiftScheduleSection.tsx`, `src/components/domain/AssignShiftModal.tsx`, `src/domain/managementRules.ts`)**:
  - Loại bỏ lặp khung giờ khi `ten_ca` đã có sẵn giờ (vd. `Ca Sáng (06:00 - 14:00)`), bỏ mã `PC-01` trên thẻ lịch ca và chuẩn hóa hiển thị ngày `DD/MM/YYYY`.

## [1.1.0] - 2026-12-01

### Added
- **Tích hợp 14 REST API chuyên biệt kèm fallback tự động `/api/v1/sync` (`src/domain/managementRules.ts`, `src/services/apiClient.ts`, `src/store/useMobileStore.ts`)**:
  - Ưu tiên gọi REST endpoint riêng trên Backend để tránh ghi đè snapshot khi nhiều thiết bị thao tác đồng thời; tự động nhận diện backend phiên bản cũ (`isRestRouteUnavailableError`) để fallback về `POST /api/v1/sync`, đồng thời không che giấu lỗi nghiệp vụ `400/401/403/409`.
- **Mở rộng CRUD trên các màn hình Mobile hiện có**:
  - **Sơ đồ bàn (`app/(staff)/floor.tsx`)**: Thêm `ManageSpaceModal` cho `Owner`/`Manager` Thêm/Sửa/Xóa khu vực và bàn ăn; nâng cấp `TableActionsModal` cho phép Hủy phiếu đặt bàn kèm chọn hoàn tiền cọc (Tiền mặt / Ngân hàng).
  - **Nhân sự & Bảng lương (`app/(staff)/hr.tsx`)**: Bổ sung tab **Bảng lương** (`PayrollSection`) tính lương ca đồng bộ nghỉ phép (ẩn hoàn toàn dữ liệu doanh thu/sổ quỹ theo FR-19) và chốt chi trả lương tháng (`Owner`/`HR`); thêm `ManageHrCatalogModal` cho phép Thêm/Sửa hồ sơ nhân viên và định nghĩa khung ca làm việc.
  - **Độc quyền Chủ nhà hàng (`app/(staff)/owner.tsx`)**: Thêm `ManualCashflowModal` ghi phiếu Thu/Chi thủ công trên `CashflowCard`, khối công nợ NCC kèm `PaySupplierDebtModal` thanh toán công nợ, `AdjustStockModal` kiểm kê/điều chỉnh tồn kho nguyên liệu và `EditAccountModal` đổi vai trò / đặt lại mật khẩu tài khoản khác (giữ chặn nâng quyền `Owner`).
- **Kiểm thử (`__tests__/managementRestAndRules.test.ts`)**:
  - Bổ sung unit & integration tests bao phủ toàn bộ quy tắc domain mới, 14 phương thức REST của `apiClient` và cơ chế fallback `/api/v1/sync` trong `useMobileStore`.

### Fixed
- **Vá logic Bảng lương, Hoàn cọc, Đồng bộ nhân sự và Bảo vệ dữ liệu Owner (`src/domain/managementRules.ts`, `src/store/useMobileStore.ts`, `app/(staff)/owner.tsx`, `src/components/domain/PayrollSection.tsx`)**:
  - Sửa lỗi trừ đúp ngày nghỉ `DangNghi`/`SapNghi` và giữ đúng giờ ca tùy chỉnh trong `calculateMobilePayrollSummary` sau khi chốt bảng lương; mở bộ chọn kênh quỹ (`TienMat` / `TaiKhoanNganHang`) và hạch toán đầy đủ bút toán `ChiLuong` (cho `HR`) cũng như `ChiVanHanhKhac` hoàn cọc đặt bàn (cho `Waitstaff`/`Manager`) khi chạy fallback `/api/v1/sync` hoặc offline.
  - Bảo vệ toàn bộ các bảng độc quyền của `Owner` (`tbl_tai_khoan`, `tbl_so_quy_dong_tien`, `tbl_nha_cung_cap`, `tbl_phieu_nhap_hang`, `don_gia_nhap_bq`) trước các gói broadcast thiếu dữ liệu hoặc race condition khi tải song song trên màn `Owner`.
  - Đồng bộ vai trò tài khoản khi `Owner` đổi chức vụ nhân sự, tự khóa tài khoản khi chuyển `DaNghiViec`, và chặn mở/đặt/chuyển khu vực bàn đang phục vụ hoặc khu vực đang `BaoTri`.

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
- **Nâng cấp Khung cuộn danh sách (`ScrollableFrame`) & Bảng chọn lọc thu gọn (`FilterSelectPanel`) (`2026-12-01`)**:
  - Bổ sung `ScrollableFrame` (`nestedScrollEnabled`, `persistentScrollbar`, `maxHeight` co giãn) đóng khung cuộn kiểu hộp chat cho toàn bộ danh sách có thể kéo dài màn hình: Sơ đồ bàn, Chuông Ting, Yêu cầu hỗ trợ QR, Danh sách bàn quét QR, Thực đơn & Món đã gọi, Hàng đợi Bếp KDS & Gạt món, Hóa đơn POS & Danh sách món hoàn thành, Lịch ca trực, Đơn nghỉ phép, Bút toán Sổ quỹ, Nguyên liệu kho, Tài khoản nội bộ và danh sách bàn ghép/chuyển trong Modal.
  - Bổ sung `FilterSelectPanel` thu gọn toàn bộ dải nút lọc (`Tất cả / Sảnh Đại Tiệc / Tầng 1`, trường phái ẩm thực, trạng thái bàn, nhóm phiếu KDS, hóa đơn POS, ca trực, nghỉ phép, bút toán, tồn kho) và danh sách chọn mục trong `AssignShiftModal`, `CreateLeaveModal`, `ImportStockModal` thành 1 thanh gọn có tìm kiếm nhanh.
- **Sửa lỗi tràn ngang giao diện (Flexbox Overflow) & chặn tạo thêm tài khoản Owner (`2026-12-01`)**:
  - Khắc phục triệt để lỗi tràn số tiền, huy hiệu (`StatusBadge`), icon nút (`AppButton`) và nhãn Tab Bar trên màn hình điện thoại hẹp / phóng cỡ chữ Android (`flexShrink: 1`, `minWidth: 0`, `maxWidth: '100%'`, `adjustsFontSizeToFit`, `tabBarAllowFontScaling: false`) trên `ReadOnlyInvoiceView`, `profile.tsx`, `AppButton`, `StatusBadge`, `(staff)/_layout.tsx`, `(qr)/[tableId].tsx`, `order/[tableId].tsx`, `kds.tsx`, `owner.tsx`, `CashflowCard`, `floor.tsx`, `hr.tsx`, `cashier.tsx`, `scan.tsx`, `index.tsx` và toàn bộ các Modal.
  - Bổ sung cộng `insets.bottom` cho thanh giỏ hàng nổi (`cartBarWrap`) trên màn Gọi món tại bàn và Cổng QR.
  - Chặn tạo mới tài khoản vai trò Chủ nhà hàng (`Owner`) đồng bộ trên `CreateStaffAccountModal`, `useMobileStore` và Backend `POST /api/v1/staff`.
- **Rà soát logic vòng 2 — Realtime, MySQL Constraints & RBAC (`2026-12-01`)**:
  - Chặn sự kiện Socket.IO `acrms:state_updated` reset trắng form đang nhập dở trên 5 modal (`AssignShiftModal`, `CreateLeaveModal`, `ImportStockModal`, `CreateStaffAccountModal`, `OpenTableModal`).
  - Xử lý hóa đơn `0đ` (tiền đặt cọc bù đủ tổng bill) trong `processReadOnlyInvoicePayment`: không chèn bản ghi `0đ` vi phạm `CHECK (so_tien_nhan > 0)` / `CHECK (so_tien > 0)` trên MySQL.
  - Chặn Chốt Bill khi còn món `DangCheBien` (`lockBillAndSendToCashier`) và chỉ hiển thị/xử lý KDS cho đơn `DangPhucVu` (`getKdsSortedQueue`, `advanceKdsDishStatus`), ngăn lệch tổng tiền Read-Only POS với danh sách món hoàn thành.
  - Chuẩn hóa kiểm tra ngày thực tế (`isValidIsoDateString`, chặn `2026-02-31`), tuổi nhân sự 16–80 (`validateCreateStaffInput`), giới hạn độ dài chuỗi ghi chú/lý do/VAT theo `VARCHAR` MySQL.
  - Đồng bộ quyền KDS khớp Web (`canOperateKdsRole` chỉ cho `Kitchen | Manager | Owner`, `Waitstaff` chỉ theo dõi tiến độ), ẩn món `TamNgung` trên KDS, đồng hồ quá giờ tự cập nhật 30 giây.
  - Bổ sung RBAC/chống trùng lặp/chống duyệt đúp & kiểm tra trùng ca thay thế cho luồng Nghỉ phép & Chấm công; bảo toàn `vip_flag` & `ma_khach_hang` khi ghép bàn; sửa thông báo trạng thái `DaThanhToan` ở Cổng QR, điều hướng chặn 403 trên màn Owner theo role và đồng bộ `serverDraft`/`onlyMine`.
- **Rà soát & vá lỗi logic toàn hệ thống (`2026-12-01`)**:
  - Chuẩn hóa thời gian hẹn đặt bàn (`normalizeSqlDateTimeInput`) sang chuẩn `YYYY-MM-DD HH:MM:SS` cho MySQL `DATETIME` trong `ReservationModal.tsx` & `createReservation`, khắc phục lỗi rollback SQL khi truyền `'19:00 hôm nay'`, đồng thời reset form modal mỗi lần mở bàn khác.
  - Gộp/tái sử dụng hồ sơ `tbl_khach_hang` theo SĐT chuẩn hóa khi đặt bàn (`createReservation`), tránh vi phạm ràng buộc `UNIQUE (so_dien_thoai)` trên MySQL.
  - Sửa lỗi rớt bút toán `ThuTienCoc` / `ThuHoaDon` của `Waitstaff` / `Cashier` / `Manager` khi đồng bộ `/api/v1/sync`: bỏ điều kiện `tbl_so_quy_dong_tien.length > 0` ở Mobile và nâng cấp `mergeClientSnapshotForSync` (`Restaurant_Asia_Web/server/syncHelpers.ts`) để ghép nối bút toán thu mới vào sổ quỹ chuẩn server, tính lại số dư nối tiếp và bảo vệ `don_gia_nhap_bq` không bị ghi đè `0đ`.
  - Bổ sung kiểm tra chuyển trạng thái KDS một chiều (`canTransitionKdsDishStatus`) chặn double-tap Hoàn thành trừ định mức BOM 2 lần, và chống phát lặp chuông `Ting` / Haptic khi nhận echo Socket.IO.
  - Bổ sung chốt chặn RBAC `canOperateFloorRole` & `canOperateKdsRole` ở cả Store lẫn UI (`floor.tsx`, `TableActionsModal.tsx`, `order/[tableId].tsx`), lọc dữ liệu nhạy cảm trên Socket.IO (`auth.token` + `sanitizeSnapshotForClient`) và xóa sạch cache tài chính khi đăng xuất offline (`logoutStaff`).
  - Thay ID cắt đuôi `Date.now().slice(-3/-4)` dễ trùng bằng `generateEntityId` bảo toàn giới hạn `VARCHAR` MySQL, kiểm tra `so_luong > 0` khi gọi món và reset giỏ hàng khi đổi `tableId` trên màn hình gọi món/QR.
  - Bổ sung bộ test hồi quy `__tests__/logicAuditRegressions.test.ts` (9 test) và `Restaurant_Asia_Web/server/syncHelpers.test.ts` (3 test).
- Nâng cấp toàn bộ dự án từ **Expo SDK 52 → Expo SDK 58** (`expo@~58.1.0`, `react@19.3.0`, `react-native@0.88.1`, `expo-router@~58.0.33`, `typescript@~6.0.3`) để khớp 100% với Expo Go SDK 58 trên thiết bị di động; cập nhật `tsconfig.json` (bỏ `baseUrl` deprecated trên TS 6), bỏ `backgroundColor` trên `<StatusBar>` (`app/_layout.tsx`) và thay `StyleSheet.absoluteFillObject` trong `app/(qr)/scan.tsx`.
- Khai báo trực tiếp `expo-asset` trong `package.json` để Metro resolver luôn tải ổn định `expo-asset`.
