# CHANGELOG — Hệ Thống Quản Lý Nhà Hàng Châu Á (AC-RMS)

## [2.5.1] - 2026-12-02
### Added
- **REST API thêm nhà cung cấp (`server/restOperations.ts`, `server/index.ts`, `server/restOperations.test.ts`):**
  - Bổ sung `POST /api/v1/owner/suppliers` (chỉ `Owner`, RBAC 403 đối với vai trò khác) hỗ trợ tự sinh mã `NCC-xx` hoặc nhận mã tùy chỉnh, kiểm tra hợp lệ SĐT (9–15 số), công nợ đầu kỳ ≥ 0, chặn trùng mã/SĐT/tên (409), lưu MySQL và phát realtime `acrms:state_updated`.

## [2.5.0] - 2026-12-01
### Added
- **Tách 14 REST API nghiệp vụ chi tiết trên Backend (`server/restOperations.ts`, `server/index.ts`):**
  - Sảnh & Đặt bàn: `POST/PATCH/DELETE /api/v1/areas(/:maKhuVuc)`, `POST/PATCH/DELETE /api/v1/tables(/:maBan)`, `POST /api/v1/reservations/:maPhieuDat/cancel` (hỗ trợ hoàn tiền cọc vào sổ quỹ).
  - Nhân sự & Bảng lương: `POST/PATCH /api/v1/hr/staff(/:maNhanVien)`, `POST /api/v1/hr/shift-definitions`, `POST /api/v1/hr/payroll/settle` (tự động chốt `tbl_bang_luong` và hạch toán `ChiLuong`).
  - Độc quyền Chủ nhà hàng (chặn 403 đối với phi-Owner): `POST /api/v1/owner/cashflow`, `POST /api/v1/owner/suppliers/:maNhaCungCap/pay-debt`, `POST /api/v1/owner/inventory/adjust`, `PATCH /api/v1/accounts/:maTaiKhoan` (đổi vai trò, khóa/mở khóa, đặt lại mật khẩu; chặn nâng quyền `Owner` và chặn tự khóa/tự hạ quyền).
  - Mọi endpoint đều kiểm tra RBAC phía server, ghi MySQL/TiDB và phát realtime `acrms:state_updated` đã lọc dữ liệu nhạy cảm theo từng vai trò socket.
  - Bổ sung 7 bộ kiểm thử trong `server/restOperations.test.ts` (nâng tổng Web lên 105 tests xanh).
### Fixed
- **Rà soát & vá logic đồng bộ, phân quyền, bảng lương và khóa tuần tự MySQL (`server/index.ts`, `server/syncHelpers.ts`, `server/restOperations.ts`, `server/db/mysqlPool.ts`, `src/features/hr/payroll.ts`, `src/lib/auth.ts`):**
  - Chặn trừ đúp đơn nghỉ phép `DangNghi`/`SapNghi` và giữ đủ số giờ ca tùy chỉnh sau khi chốt chi trả bảng lương (`ngay_chi_tra !== null`); chuyển dấu thời gian ghi sổ trên server sang giờ Việt Nam (`UTC+7`) để không bị lùi ngày lúc `00:00–06:59`.
  - Hỗ trợ nối bút toán hoàn cọc đặt bàn (`ChiVanHanhKhac` đã đối chứng phiếu `DaHuy`) và chi trả lương (`ChiLuong` của `HR` khớp tổng thực lĩnh mới chốt) trong `mergeClientSnapshotForSync`, đồng thời bảo vệ dữ liệu Sổ quỹ / NCC / Phiếu nhập / Giá vốn của `Owner` nếu client gửi snapshot bị thiếu.
  - Đổi `/api/v1/staff`, `/api/v1/reset` và `/api/v1/accounts/:id/toggle-lock` sang `emitStateUpdated` lọc theo đúng vai trò từng socket (bỏ `maskedFallback` lộ dữ liệu tài chính cho kết nối chưa xác thực), gắn kèm JWT handshake cho `socketClient` trên Web.
  - Đồng bộ `tbl_nhan_vien.chuc_vu` ↔ `tbl_tai_khoan.ma_vai_tro` khi Owner cập nhật nhân sự, tự động khóa tài khoản và chặn đăng nhập đối với nhân sự `DaNghiViec`, chặn chuyển khu vực có bàn hoạt động sang `BaoTri` và tuần tự hóa transaction MySQL qua `withMutationLock`.

## [2.4.0] - 2026-11-30
### Added
- **Chủ nhà hàng thêm hồ sơ nhân viên & tài khoản đăng nhập mới (MOD-07 / MOD-10):**
  - Bổ sung lõi kiểm tra dữ liệu và sinh mã nhân viên/tài khoản trong `src/lib/staffAccount.ts` (kiểm tra trùng tên đăng nhập, SĐT, CCCD, tuổi >= 16, băm mật khẩu SHA-256 salted) kèm 4 unit tests trong `src/lib/staffAccount.test.ts`.
  - Bổ sung API `POST /api/v1/staff` trong `server/index.ts` (chặn RBAC chỉ cho quyền `Owner`), lưu giao dịch vào MySQL/TiDB Cloud và phát sự kiện realtime `acrms:state_updated` đã ẩn `mat_khau_hash`.
  - Bổ sung action `createStaffAccount` trong `src/store/useRestaurantStore.ts`, nút `Thêm nhân viên` tại `InternalAccountsTab.tsx` và hộp thoại `AddStaffAccountModal.tsx`.
### Fixed
- **Triển khai Render & TiDB Cloud:**
  - Cập nhật `render.yaml` (`npm install --include=dev && npm run build`) để cài đủ `vite` khi `NODE_ENV=production`.
  - Cập nhật `runSqlMigrationsAndSeed()` trong `server/db/mysqlPool.ts` (kèm `server/db/mysqlPool.test.ts`) để bỏ qua chạy lại schema khi đủ 27 bảng và bỏ qua lỗi trùng index (`ER_DUP_KEYNAME`), tránh rơi về chế độ `hybrid-memory` khi server khởi động lại.

## [2.3.0] - 2026-11-26
### Changed
- **Nâng cấp hệ thống phông chữ 2 font (`Source Serif 4` + `Be Vietnam Pro`):**
  - Chuyển font hiển thị sang **Source Serif 4** (`opsz` 8..60, hỗ trợ đầy đủ dấu tiếng Việt) cho nhận diện thương hiệu (`t-brand`), tiêu đề hero (`t-hero`), tiêu đề trang `h1` (`t-page`) và tiêu đề modal/sheet/cổng QR (`t-display`).
  - Giữ **Be Vietnam Pro** cho toàn bộ giao diện thao tác (điều hướng, bảng, nút, nhãn, biểu mẫu, số liệu `tabular-nums`). Chuyển nhãn `StatCard`, `Field`, `Th` từ chữ in hoa giãn rộng (`0.12em`) sang chữ thường gọn (`t-label`), bổ sung `caret-color` và bù tracking nhẹ trên nền tối `.on-chrome`.
- **Tinh gọn và tự nhiên hóa nội dung giao diện (Humanizer + Distill + Clarify):**
  - Gỡ bỏ các dòng kicker/eyebrow dư thừa cùng mã nội bộ (`MOD-0x`, `FR-xx`, `UC-xx`, tên bảng `tbl_*`) khỏi đầu trang, modal và thông báo cho người dùng.
  - Gộp hai khối thương hiệu trùng nhau trên `Sidebar` thành một khối duy nhất (bỏ icon mũi tên giả không bấm được), rút gọn `Topbar` (bỏ pill trạng thái tĩnh và nút đăng xuất trùng trên desktop), gọn chân trang `AppShell`.
  - Bỏ bộ lọc trạng thái `<Select>` bị trùng với hàng nút lọc trạng thái trên `FloorPage`; bỏ thẻ `RoleWorkspaceCard` cồng kềnh lặp lại ở đầu 3 trang Nhân sự (chuyển thành dải thông báo 1 dòng khi không phải Chủ); bỏ thẻ lặp ở `PendingBillsList`, `RevenuePage` và `InternalAccountsTab`.
  - Viết lại các câu dài, bỏ dấu gạch ngang dài (`—`) và dấu ngoặc kép cong trong văn bản giao diện trên toàn bộ màn hình nhân viên lẫn Cổng khách Mobile QR.
  - Thu gọn thẻ bàn trên Sơ đồ bàn (`TableCard`, `TableIllustration`, lưới tới 5 cột trên màn hình rộng); chuyển thanh thông báo `QrSupportStrip` thành dải 1 dòng chạy mượt từ phải sang trái (tạm dừng khi rê chuột) và mở ngăn kéo chi tiết trượt từ bên phải (`QrSupportSheet`) khi bấm vào.
  - Làm gọn màn hình Bếp KDS (`KitchenPage`, `KdsTicketCard`, `MenuAvailabilityPanel`): tách nền bảng phiếu bếp (`--color-kds-board`), phân màu rõ theo trạng thái (đầu thẻ than chì + viền vàng đồng cho VIP đang nấu, nền đỏ nhạt/vàng nhạt cho bàn đang nấu/chờ, nền xanh ngọc cho phiếu xong), bỏ nhãn VIP trùng và đồng hồ lớn trên phiếu đã hoàn tất, đưa nút `Nấu`/`Xong` lên cùng dòng món và ẩn nhãn mặc định (`Không cay`, `Phục vụ`, `Lượt #1`).

## [2.2.0] - 2026-11-24
### Added & Fixed
- **Tách bàn thông minh tự động trả đúng món bàn đó đã gọi (MOD-01 / MOD-04):**
  - Bổ sung tiện ích theo dõi nguồn bàn gọi món [tableOriginTag.ts](file:///e:/KIEN_TRUC/NAM_4/KI_1/LAPTRINHMANG/nha_hang/src/features/floor/tableOriginTag.ts) (gắn dấu `[BAN:<ma_ban>]` trong `ghi_chu_mon`, giữ nguyên 100% schema 27 bảng 3NF) và lõi ghép/tách/chuyển bàn [tableSplit.ts](file:///e:/KIEN_TRUC/NAM_4/KI_1/LAPTRINHMANG/nha_hang/src/features/floor/tableSplit.ts):
    - **Ghép bàn (`applyTransferOrMergeTable`):** Hỗ trợ ghép cả bàn Trống lẫn bàn Đang phục vụ khác (chưa chốt bill); tự động lưu nguồn bàn cho mọi món gọi từ bàn phụ (qua QR bàn phụ, Phục vụ chọn bàn hoặc món có sẵn trước khi gộp).
    - **Tách bàn (`applyDetachMergedTable` / `detachMergedTable`):** Bỏ hẳn giao diện chia bill/tách đơn thủ công — khi bấm tách bàn, hệ thống **tự động kiểm tra và trả về đúng các món bàn đó đã gọi** sang phiên riêng (giữ nguyên nhật ký bếp KDS), hoặc trả bàn về trạng thái `Trong` nếu bàn phụ chưa gọi món nào. Chặn tách khi bàn chính đã chốt bill.
    - **Chuyển bàn:** Tự động cập nhật `ma_ban_chinh` của các bàn phụ đi kèm sang bàn đích mới.
  - Tinh gọn [MergeTransferModal.tsx](file:///e:/KIEN_TRUC/NAM_4/KI_1/LAPTRINHMANG/nha_hang/src/features/floor/components/MergeTransferModal.tsx) còn đúng 3 chế độ **Ghép bàn · Tách bàn · Chuyển bàn** kèm xem trước danh sách món sẽ tự động trả về; cập nhật [OrderingSheet.tsx](file:///e:/KIEN_TRUC/NAM_4/KI_1/LAPTRINHMANG/nha_hang/src/features/floor/components/OrderingSheet.tsx), [OrderingBillTab.tsx](file:///e:/KIEN_TRUC/NAM_4/KI_1/LAPTRINHMANG/nha_hang/src/features/floor/components/OrderingBillTab.tsx), [KdsTicketCard.tsx](file:///e:/KIEN_TRUC/NAM_4/KI_1/LAPTRINHMANG/nha_hang/src/features/kds/components/KdsTicketCard.tsx) và [OrderTrackingSheet.tsx](file:///e:/KIEN_TRUC/NAM_4/KI_1/LAPTRINHMANG/nha_hang/src/features/qr/components/OrderTrackingSheet.tsx) hiển thị badge nguồn bàn sạch sẽ thay cho tag nội bộ.
  - Bổ sung [tableSplit.test.ts](file:///e:/KIEN_TRUC/NAM_4/KI_1/LAPTRINHMANG/nha_hang/src/features/floor/tableSplit.test.ts) (6 unit tests).

## [2.1.0] - 2026-11-24
### Added
- **Xác thực đăng nhập phân quyền RBAC thật (FR-26):**
  - Trang đăng nhập nội bộ `/dang-nhap` ([LoginPage.tsx](file:///e:/KIEN_TRUC/NAM_4/KI_1/LAPTRINHMANG/nha_hang/src/features/auth/LoginPage.tsx)) xác thực 7 tài khoản nhân viên (`tbl_tai_khoan`), kiểm tra trạng thái khóa tài khoản, kèm chọn nhanh tài khoản demo (mật khẩu mặc định `123456`).
  - Bảo vệ toàn bộ route nhân viên qua `AppShell`, bỏ hoàn toàn dropdown tự chuyển vai trò trên Topbar/MobileNav và bỏ nút nâng quyền trên `RoleWorkspaceCard` để chống leo thang đặc quyền.
  - Modal **Đổi mật khẩu** ([ChangePasswordModal.tsx](file:///e:/KIEN_TRUC/NAM_4/KI_1/LAPTRINHMANG/nha_hang/src/features/auth/ChangePasswordModal.tsx)), nút **Đăng xuất** ở Sidebar/Topbar và nút **Khóa / Mở khóa tài khoản** dành cho Chủ nhà hàng tại `/phan-quyen`.
  - Backend Express ([server/auth.ts](file:///e:/KIEN_TRUC/NAM_4/KI_1/LAPTRINHMANG/nha_hang/server/auth.ts), [server/index.ts](file:///e:/KIEN_TRUC/NAM_4/KI_1/LAPTRINHMANG/nha_hang/server/index.ts)): cấp & kiểm chứng **JWT ký số HMAC-SHA256**, giới hạn tốc độ đăng nhập chống brute-force (HTTP 429), tách API `/api/v1/auth/{login,me,change-password}` và `/api/v1/accounts/:id/toggle-lock`, đồng thời lọc bảng nhạy cảm trên `/api/v1/state` theo đúng vai trò trong token.
- **Nhận diện thành viên tùy chọn bằng SĐT trên Cổng Mobile QR (`/qr/:maBan`):**
  - Khách vãng lai vẫn gọi món ngay không cần mật khẩu (đúng FR-04 & FR-25); khách Thường/VIP/Đoàn có thể bấm thanh nhận diện SĐT ([MemberLookupSheet.tsx](file:///e:/KIEN_TRUC/NAM_4/KI_1/LAPTRINHMANG/nha_hang/src/features/qr/components/MemberLookupSheet.tsx)) để liên kết thẻ ưu đãi & kích hoạt cờ VIP KDS cho bàn đang ngồi.
- **Unit Tests:** Bổ sung `src/lib/auth.test.ts` (9 tests) và `server/auth.test.ts` (3 tests) kiểm chứng SHA-256, khóa tài khoản, đổi mật khẩu, chống giả mạo JWT, rate limit và tra cứu thành viên QR.

## [2.0.0] - 2026-11-24
### Changed
- **Dựng lại toàn bộ giao diện Frontend theo 18 ảnh mockup (`docs/ui-mockups/`)** bằng **Tailwind CSS v4 + React Router v7 + Recharts + Lucide Icons**, chuyển 100% nhãn sang tiếng Việt và giữ nguyên lõi nghiệp vụ Zustand 27 bảng 3NF + Socket.io/BroadcastChannel.
- **Hệ thống Design Tokens (`src/styles/index.css`) & Kiểm soát thiết kế (`npm run lint:ui`)**: Khóa cứng bảng màu thương hiệu *Atelier d'Asie* (giấy kem `#F7F5F0`, khung than chì `#25211F`, đỏ son `#A82F2B`, vàng đồng `#B3863A`, 4 màu trạng thái bàn), đúng 2 font tiếng Việt (`Spectral` + `Be Vietnam Pro`) và thang cỡ chữ chuẩn 12–48px.
- **Bộ linh kiện UI dùng chung (`src/components/ui/`, `src/components/layout/`, `src/components/domain/`)**: Sidebar than chì theo vai trò, Topbar có tìm nhanh `Ctrl+K` và chuông thông báo Ting/QR, `Modal`/`Sheet` có focus-trap, `StatCard`, `UnderlineTabs`, `Table`, `ToastViewport`.
- **Tách route riêng độc lập cho Cổng Khách hàng Mobile QR (`/qr`, `/qr/:maBan`)**: Nằm hoàn toàn ngoài `AppShell` nhân viên — khóa cứng số bàn (`ĐÃ KHÓA`), ẩn tuyệt đối nút đăng nhập/điều hướng nội bộ (FR-25), hỗ trợ chọn độ cay 0–3, ghi chú ăn uống, theo dõi tiến độ Bếp realtime, xem tạm tính và gọi hỗ trợ có cooldown chống spam.
- **15 màn hình hoàn chỉnh có code-splitting theo route**:
  - `/tong-quan`: Tổng quan vận hành thích ứng vai trò (ẩn hoàn toàn tài chính với phi-Chủ theo FR-19).
  - `/so-do-ban`: Sơ đồ bàn 4 màu theo khu vực, mở bàn 4 nhóm khách, đặt bàn thu cọc, ghép/chuyển bàn, ngăn gọi món, chốt bill và nút `DELETE` giải phóng bàn sau thanh toán.
  - `/bep`: Màn hình Bếp KDS Realtime ưu tiên `VIP Flag` + FIFO, đồng hồ phút sống, gạt Còn món / Hết món tức thì.
  - `/thu-ngan`: Thu ngân POS chế độ Chỉ đọc (`Read-Only`) khóa cứng thêm/sửa/xóa món (test chặn HTTP 403), khấu trừ cọc/VIP + VAT 8%, Tiền mặt / Thẻ / mô phỏng VietQR SVG và in/xuất hóa đơn VAT.
  - `/nhan-su/{ca-lam,nghi-phep,bang-luong}`: Lịch phân ca rõ giờ chính xác & chấm công, nghỉ phép 3 trạng thái (`Đã nghỉ – Đang nghỉ – Sắp nghỉ`) kèm modal duyệt & xếp người thay, bảng lương ca đồng bộ nghỉ phép (ẩn hoàn toàn doanh thu với Quản lý/HR).
  - `/tai-chinh/{so-quy,doanh-thu,kho}` *(độc quyền Chủ)*: Sổ quỹ dòng tiền Thu–Chi + xuất CSV, biểu đồ Donut Recharts doanh thu theo 4 nhóm khách + Top món bán chạy (kèm bảng a11y), quản lý tồn kho cảnh báo tối thiểu, công nợ NCC và modal lập phiếu nhập kho.
  - `/thuc-don`, `/khach-hang`, `/phan-quyen`: Thực đơn Châu Á & định mức BOM/Combo, danh bạ 4 nhóm khách + thông tin pháp nhân VAT, ma trận RBAC + tài khoản ẩn hash + trình duyệt 27 bảng 3NF (ẩn bảng tài chính với phi-Chủ) + khôi phục dữ liệu mẫu có xác nhận `XOA`.
- **Tài liệu & Kiểm thử**: Bổ sung `docs/03-ui-design-system.md`, `docs/ADR-002-ui-rebuild-tailwind-router.md`, sao lưu bản giao diện v1.0 tại `legacy/ui-v1.0/` và mở rộng bộ kiểm thử lên **10 file / 69 unit tests** (`npm test`).

## [1.0.0] - 2026-11-24
### Added
- **Đặc tả & Kế hoạch (`docs/`)**: Hoàn thiện `01-analysis-spec.md` (96 chức năng nguyên tử qua 10 phân hệ) và `02-implementation-plan.md`.
- **CSDL MySQL Chuẩn 3NF (`database/`)**: Đầy đủ 27 bảng dữ liệu (`schema_27_tables.sql` & `seed_27_tables.sql`) khớp 100% với Chương 4 báo cáo.
- **Backend Node.js (`server/`)**: Express REST API `/api/v1/*`, `Socket.io` Realtime Hub, `mysql2/promise` Connection Pool hỗ trợ SSL cho Cloud MySQL (Aiven / TiDB Cloud) kèm Hybrid Fallback Engine và Middleware chặn HTTP 403 theo vai trò RBAC.
- **Giao diện React 10 Phân hệ (`src/`)**:
  - `MOD-01 & MOD-04`: Sơ đồ bàn 4 màu trạng thái (`Xanh lá`, `Vàng`, `Đỏ`, `Cam`), đặt bàn thu cọc đoàn, ghép bàn, gọi món/hủy món chưa nấu, kiểm chốt Bill và **Nút `DELETE` giải phóng bàn**.
  - `MOD-02`: Quản lý 4 nhóm khách hàng (`Vãng lai`, `Thường`, `VIP`, `Đoàn` kèm MST xuất hóa đơn đỏ VAT).
  - `MOD-03`: Thực đơn 5 trường phái ẩm thực Châu Á, độ cay 0–3, gói Combo đoàn, định mức BOM và gạt Còn món / Hết món Realtime.
  - `MOD-05`: Màn hình Bếp KDS Realtime ưu tiên `VIP Flag`, bấm **`Hoàn thành`** tự động trừ kho BOM, phát chuông **`Ting`** và **TỰ ĐỘNG NẠP MÓN VÀO BILL**.
  - `MOD-06`: Quầy Thu ngân POS chế độ **Chỉ đọc (`Read-Only`)** khóa cứng thêm/sửa/xóa món, khấu trừ tiền cọc, giảm VIP, thanh toán VietQR và xuất hóa đơn đỏ VAT.
  - `MOD-07`: Quản trị nhân sự ca kíp (`Ca nào – Giờ nào – Khu vực nào`), lọc nghỉ phép **3 trạng thái (`ĐÃ NGHỈ – ĐANG NGHỈ – SẮP NGHỈ`)** kèm người trực thay ca và tính bảng lương.
  - `MOD-08`: Dashboard Sổ quỹ dòng tiền Thu–Chi, Lãi/Lỗ ròng và Lập phiếu nhập kho nguyên liệu dành **độc quyền cho Chủ nhà hàng** (Ẩn 100% với Quản lý sảnh).
  - `MOD-09`: Cổng Khách hàng quét mã QR độc lập tại bàn trên Mobile (khóa cứng số bàn, ẩn hoàn toàn nút đăng nhập nhân viên).
  - `MOD-10`: Quản lý tài khoản, ma trận phân quyền RBAC 6 vai trò và trình duyệt trực tiếp 27 bảng CSDL 3NF.
- **Triển khai Cloud (`render.yaml`)**: Cấu hình Unified Web Service trên Render kết nối Cloud MySQL miễn phí.
