# Kế Hoạch Triển Khai — AC-RMS Mobile (`Restaurant_Asia_Mobile`)

**Phiên bản**: 2.0 | **Ngày lập**: 01/12/2026 | **Trạng thái**: COMPLETED — Hoàn tất 100% (P0 + P1 + P2 + P3 + P4 · 17/17 tasks · 64/64 chức năng nguyên tử · Expo SDK 58)  
**Tài liệu liên quan**: [01-analysis-spec.md](./01-analysis-spec.md)

---

## 0. Tổng Quan Dự Án (Executive Summary)

| Thông tin | Giá trị |
| :--- | :--- |
| **Kiến trúc** | Feature-First Modular Client (React Native + Expo Router) kết nối Backend Render hiện có |
| **Công nghệ đề xuất** | Phương án A (Khuyên dùng): Expo Managed + TypeScript + Zustand + Socket.IO + StyleSheet Tokens |
| **Tổng số chức năng nguyên tử** | **64 chức năng nguyên tử** (8 phân hệ `MOD-M01` → `MOD-M08`, 19 nhóm) |
| **Số giai đoạn (Phases)** | 5 giai đoạn (`P0` đến `P4`) |
| **Thời lượng dự kiến** | 2 tuần (76 giờ làm việc) |

---

## 1. Lộ Trình Triển Khai Tổng Quan (Milestone Overview)

| Giai đoạn | Tên Phase | Thời lượng | Mục tiêu cốt lõi | Sản phẩm bàn giao chính |
| :--- | :--- | :--- | :--- | :--- |
| **P0** | Khởi tạo & Nền tảng kết nối | 14h | Dựng khung Expo, Design Tokens, API/Socket Client, Auth JWT | App chạy được trên Expo Go, login vào backend Render & tải snapshot 27 bảng |
| **P1** | Cổng Khách hàng Mobile QR | 14h | Quét QR khóa bàn, tra cứu thành viên, chọn món & theo dõi KDS | Luồng thực khách tự gọi món và gọi hỗ trợ hoạt động end-to-end |
| **P2** | Vận hành Sảnh, Gọi món & Bếp KDS | 20h | Sơ đồ bàn 4 màu, gọi/hủy món, KDS VIP Flag, chuông Ting + Haptic, chốt Bill | Phục vụ ↔ Bếp đồng bộ realtime mượt giữa Web và Mobile |
| **P3** | Thu ngân Read-Only, Nhân sự & Chủ | 18h | POS Thu ngân khóa sửa món 403, phân ca/nghỉ phép 3 trạng thái, Sổ quỹ & Kho Chủ | Đủ 7 vai trò RBAC tuân thủ chốt chặn bảo mật FR-17 & FR-19 |
| **P4** | Kiểm thử, Tối ưu & Đóng gói APK | 10h | Unit test domain ≥ 80%, xử lý cold start/offline, cấu hình EAS Build | Test xanh, app ổn định trên Android/iOS, sẵn sàng build file `.apk` |

```mermaid
flowchart LR
    P0["P0: Nền tảng & Auth (14h)"] --> P1["P1: Cổng Mobile QR (14h)"]
    P1 --> P2["P2: Sảnh, Gọi món & KDS (20h)"]
    P2 --> P3["P3: Thu ngân, HR & Chủ (18h)"]
    P3 --> P4["P4: Test & Đóng gói APK (10h)"]
```

---

## 2. Kế Hoạch Chi Tiết Từng Giai Đoạn

### Giai đoạn P0: Khởi tạo Dự án, Hệ thống Giao diện & Kết nối Backend (14h)
> **Mục tiêu**: Thiết lập dự án Expo chuẩn TypeScript strict, bộ token "Atelier d'Asie", tầng API/Socket.IO và luồng đăng nhập JWT bảo mật qua SecureStore.  
> **Phạm vi chức năng**: `1.1.1` → `1.1.6`, `1.2.1` → `1.2.4`

#### Danh sách công việc chi tiết:

- [x] **[P0-01] Khởi tạo khung Expo Router, TypeScript strict & cấu hình môi trường** `(2h)`
  - **Module / File**: `package.json`, `tsconfig.json`, `app.json`, `.env.example`, `.gitignore`
  - **Phụ thuộc**: Không
  - **Chi tiết**: Khởi tạo ứng dụng Expo TypeScript, khai báo quyền Camera (quét QR), scheme deep link `acrms://`, biến `EXPO_PUBLIC_API_URL` và script `typecheck`, `test`.
  - **Tiêu chuẩn nghiệm thu (DoD)**: Chạy `npx tsc --noEmit` không có lỗi; ứng dụng mở được khung trắng có SafeArea trên Expo Go.

- [x] **[P0-02] Xây dựng hệ thống Design Tokens "Atelier d'Asie" & bộ UI cơ bản** `(3h)`
  - **Module / File**: `src/theme/tokens.ts`, `src/components/ui/AppButton.tsx`, `src/components/ui/AppCard.tsx`, `src/components/ui/StatusBadge.tsx`, `src/components/ui/SkeletonLoader.tsx`, `src/components/ui/EmptyState.tsx`, `app/_layout.tsx`
  - **Phụ thuộc**: P0-01
  - **Chi tiết**: Nạp 2 font `Source Serif 4` và `Be Vietnam Pro`, chuẩn hóa thang cỡ chữ `12/14/16/20/24/32/48` và toàn bộ bảng màu 4 trạng thái bàn, màu thương hiệu Chu sa / Vàng đồng.
  - **Tiêu chuẩn nghiệm thu (DoD)**: Không còn raw hex hoặc raw font-size trong component UI; hiển thị sắc nét dấu tiếng Việt trên màn hình điện thoại 375px–430px.

- [x] **[P0-03] Chuyển đổi bộ Type 27 bảng 3NF & Pure Domain Rules** `(3h)`
  - **Module / File**: `src/types/database.ts`, `src/domain/businessRules.ts`, `src/domain/tableOperations.ts`, `src/domain/memberLookup.ts`
  - **Phụ thuộc**: P0-01
  - **Chi tiết**: Đồng bộ chính xác 27 interface CSDL từ backend và tách toàn bộ hàm nghiệp vụ thuần (`calculateCompletedOrderBill`, `canCancelOrderItem`, `canReleaseTableWithDeleteButton`, `verifyRbacPermission`, `classifyLeaveThreeState`, `lookupGuestMemberByPhone`, chuyển/ghép/tách bàn).
  - **Tiêu chuẩn nghiệm thu (DoD)**: Tầng `src/domain/*` không phụ thuộc React Native UI hay browser DOM; biên dịch TypeScript strict sạch 100%.

- [x] **[P0-04] Xây dựng tầng kết nối API, Socket.IO, SecureStore & Offline Monitor** `(3h)`
  - **Module / File**: `src/services/config.ts`, `src/services/storage.ts`, `src/services/apiClient.ts`, `src/services/socketClient.ts`, `src/store/useMobileStore.ts`, `src/components/ui/OfflineBanner.tsx`
  - **Phụ thuộc**: P0-03
  - **Chi tiết**: Cài đặt structured JSON logger, gắn `Authorization: Bearer <token>`, xử lý timeout & retry thân thiện khi Render Free Tier đang khởi động nguội, lắng nghe `@react-native-community/netinfo` hiển thị banner rớt mạng và tự đồng bộ `/api/v1/state` khi có mạng lại.
  - **Tiêu chuẩn nghiệm thu (DoD)**: Gọi `GET /api/v1/health` và `GET /api/v1/state` thành công tới URL Render/LAN; tự động nhận gói tin `acrms:state_updated` từ Socket.IO.

- [x] **[P0-05] Xây dựng màn hình chọn chế độ, Đăng nhập JWT, Đổi mật khẩu & Cấu hình Server** `(3h)`
  - **Module / File**: `app/index.tsx`, `app/(auth)/login.tsx`, `app/(auth)/change-password.tsx`, `app/(staff)/profile.tsx`
  - **Phụ thuộc**: P0-02, P0-04
  - **Chi tiết**: Màn hình mở đầu cho chọn "Quét mã QR tại bàn" hoặc "Đăng nhập Nhân viên"; form đăng nhập gọi `/api/v1/auth/login` (xử lý lỗi 400/401/403 khóa TK/429 rate-limit), tự khôi phục phiên từ SecureStore khi mở lại app, cho phép đổi mật khẩu, đăng xuất và chỉnh nhanh URL backend khi test LAN/Render.
  - **Tiêu chuẩn nghiệm thu (DoD)**: Đăng nhập thành công với tài khoản seed, tắt mở lại app vẫn giữ phiên; đăng xuất xóa sạch token trong SecureStore.

#### Tiêu chuẩn hoàn thành Phase P0 (Exit Criteria):
- [x] 100% task P0 đạt DoD, `tsc --noEmit` không lỗi.
- [x] Kết nối thật tới backend Render (hoặc LAN) tải được 27 bảng snapshot và nhận sự kiện Socket.IO.
- [x] User kiểm tra giao diện nền tảng & luồng login trước khi sang P1.

---

### Giai đoạn P1: Cổng Khách hàng Mobile QR Độc lập tại bàn (14h)
> **Mục tiêu**: Hoàn thiện trải nghiệm thực khách quét QR tại bàn, cô lập hoàn toàn khỏi hệ thống nội bộ và đồng bộ gọi món realtime xuống Bếp KDS.  
> **Phạm vi chức năng**: `2.1.1` → `2.1.4`, `2.2.1` → `2.2.6`

#### Danh sách công việc chi tiết:

- [x] **[P1-01] Xây dựng màn hình Quét QR Camera & Nhập mã bàn thủ công** `(4h)`
  - **Module / File**: `app/(qr)/scan.tsx`, `src/domain/qrParser.ts`
  - **Phụ thuộc**: P0-05
  - **Chi tiết**: Tích hợp `expo-camera` quét mã QR (`QR-ACRMS-B101` hoặc URL `/qr/B-101`), xin quyền camera có thông điệp rõ ràng, kèm ô chọn/nhập mã bàn thủ công dự phòng trên máy ảo.
  - **Tiêu chuẩn nghiệm thu (DoD)**: Quét đúng mã QR hoặc nhập mã bàn hợp lệ chuyển thẳng vào `app/(qr)/[tableId].tsx`; mã không tồn tại báo lỗi thân thiện.

- [x] **[P1-02] Xây dựng giao diện Thực đơn Châu Á, Tra cứu SĐT thành viên & Giỏ hàng QR** `(5h)`
  - **Module / File**: `app/(qr)/[tableId].tsx`, `src/components/domain/DishCard.tsx`, `src/components/domain/CartSheet.tsx`
  - **Phụ thuộc**: P1-01
  - **Chi tiết**: Khóa cứng giao diện theo `tableId` và ẩn hoàn toàn mọi nút/điều hướng đăng nhập nhân viên; bộ lọc 5 trường phái ẩm thực (Việt, Hoa, Nhật, Hàn, Thái); ẩn/khóa nút đặt với món `HetMon`; chọn cấp độ cay (0–3), ghi chú khẩu vị; tra cứu thành viên/VIP qua SĐT (không cần mật khẩu) để gắn ưu đãi vào phiên bàn.
  - **Tiêu chuẩn nghiệm thu (DoD)**: Khách thêm nhiều món kèm độ cay, gửi đơn thành công xuất hiện ngay trên KDS ở Web & Mobile; không có bất kỳ nút nào thoát sang màn hình nội bộ ngoài nút xác nhận rời phiên khách.

- [x] **[P1-03] Xây dựng theo dõi tiến độ KDS, Bảng tạm tính & Gửi yêu cầu hỗ trợ nhanh** `(5h)`
  - **Module / File**: `src/components/domain/GuestOrderTracker.tsx`, `src/components/domain/GuestSupportModal.tsx`, `app/(qr)/[tableId].tsx`
  - **Phụ thuộc**: P1-02
  - **Chi tiết**: Hiển thị trạng thái từng món theo thời gian thực (`Chờ chế biến` → `Đang nấu` → `Hoàn thành` → `Đã phục vụ`), bảng tạm tính tự động cập nhật kèm mức chiết khấu VIP nếu đã liên kết SĐT, và 4 nút gọi hỗ trợ (`Gọi nước lọc`, `Khăn lạnh`, `Yêu cầu kiểm Bill`, `Gặp phục vụ`).
  - **Tiêu chuẩn nghiệm thu (DoD)**: Khi Bếp bấm `Hoàn thành` trên Web hoặc Mobile, trạng thái món trên màn hình khách cập nhật trong < 2 giây; yêu cầu hỗ trợ hiện tức thì bên Phục vụ.

#### Tiêu chuẩn hoàn thành Phase P1 (Exit Criteria):
- [x] Toàn bộ 10 chức năng nguyên tử của `MOD-M02` hoạt động end-to-end.
- [x] Kiểm tra thủ công bảo đảm cổng QR không hiển thị nút login nhân viên hay dữ liệu nhạy cảm.

---

### Giai đoạn P2: Vận hành Sảnh, Phục vụ tại bàn & Màn hình Bếp KDS Realtime (20h)
> **Mục tiêu**: Xây dựng trọn bộ luồng vận hành tuyến đầu cho `Waitstaff` và `Kitchen` với phản hồi chuông `Ting` + Haptic tức thì.  
> **Phạm vi chức năng**: `3.1.1` → `3.3.1`, `4.1.1` → `4.3.2`, `5.1.1` → `5.2.2`

#### Danh sách công việc chi tiết:

- [x] **[P2-01] Khung Bottom Tabs động theo RBAC & Màn hình Sơ đồ bàn 4 màu** `(5h)`
  - **Module / File**: `app/(staff)/_layout.tsx`, `app/(staff)/floor.tsx`, `src/components/domain/TableTile.tsx`
  - **Phụ thuộc**: P0-05
  - **Chi tiết**: Hiển thị thanh tab dưới phù hợp từng `RoleCode`; lưới sơ đồ bàn chuẩn 4 màu FR-02 (`Trong`, `DaDat`, `DangPhucVu`, `ChoThanhToan`), bộ lọc khu vực sảnh, pull-to-refresh và danh sách yêu cầu hỗ trợ QR đang chờ xử lý để phục vụ bấm hoàn tất.
  - **Tiêu chuẩn nghiệm thu (DoD)**: Đổi vai trò khác nhau tự động ẩn/hiện đúng các tab được phép; chạm vào yêu cầu QR bấm hoàn tất đồng bộ ngay lên server.

- [x] **[P2-02] Nghiệp vụ Đặt bàn trước, Mở bàn 4 nhóm khách, Chuyển/Ghép/Tách & Nút DELETE** `(6h)`
  - **Module / File**: `src/components/domain/OpenTableModal.tsx`, `src/components/domain/ReservationModal.tsx`, `src/components/domain/TableActionsSheet.tsx`, `app/(staff)/floor.tsx`
  - **Phụ thuộc**: P2-01
  - **Chi tiết**: Form đặt bàn trước (kèm tiền cọc tiệc đoàn), mở bàn gán đúng 1 trong 4 nhóm khách (`VangLai`, `Thuong`, `VIP` gắn `vip_flag`, `Doan`), thao tác chuyển bàn, ghép bàn phụ, tách bàn phụ, và chốt chặn nút `DELETE` giải phóng bàn (chỉ mở khi hóa đơn đã `DaThanhToan`).
  - **Tiêu chuẩn nghiệm thu (DoD)**: Thử bấm `DELETE` trên bàn chưa thanh toán bị chặn kèm lý do rõ ràng; bàn đã thanh toán giải phóng về màu Xanh lá đồng bộ tức thì sang Web.

- [x] **[P2-03] Màn hình Gọi món tại bàn, Hủy món chưa nấu, Chuông Ting + Haptic & Chốt Bill** `(5h)`
  - **Module / File**: `app/(staff)/order/[tableId].tsx`, `src/components/domain/TingBanner.tsx`, `src/services/tingFeedback.ts`
  - **Phụ thuộc**: P2-02
  - **Chi tiết**: Tìm kiếm món nhanh, gửi lượt gọi món từ phục vụ xuống KDS, hủy món khi trạng thái là `ChoCheBien` (chặn hủy nếu đã `DangCheBien`), nhận sự kiện `tingAlert` phát âm thanh + rung `expo-haptics`, bấm `Đã phục vụ`, xem danh sách món hoàn thành đối chiếu với khách và bấm `Chốt Bill` chuyển bàn sang màu Cam.
  - **Tiêu chuẩn nghiệm thu (DoD)**: Chỉ món `HoanThanh`/`DaPhucVu` được cộng vào tổng tiền Bill (FR-15); chuông Ting + Haptic kích hoạt ngay khi Bếp hoàn thành món.

- [x] **[P2-04] Màn hình Bếp KDS Realtime & Công tắc Còn món / Hết món** `(4h)`
  - **Module / File**: `app/(staff)/kds.tsx`, `src/components/domain/KdsTicketCard.tsx`, `src/components/domain/DishAvailabilitySheet.tsx`
  - **Phụ thuộc**: P2-01
  - **Chi tiết**: Sắp xếp hàng đợi FIFO với thẻ `VIP Flag` ghim lên đầu, viền cảnh báo đỏ cho món vượt `thoi_gian_nau_tb`, nút cảm ứng lớn `Nhận nấu` (`DangCheBien`) và `Hoàn thành` (`HoanThanh` + trừ kho BOM + nạp Bill + bắn `tingAlert`), kèm danh sách bật/tắt `HetMon` / `ConMon` đồng bộ realtime.
  - **Tiêu chuẩn nghiệm thu (DoD)**: Bấm `Hoàn thành` trên Mobile KDS cập nhật tức thì hóa đơn & phát chuông Ting bên Phục vụ; gạt `Hết món` khóa ngay món đó ở màn hình Mobile QR.

#### Tiêu chuẩn hoàn thành Phase P2 (Exit Criteria):
- [x] Luồng đầy đủ Mở bàn → Gọi món → KDS Hoàn thành → Chuông Ting → Chốt Bill → DELETE bàn đồng bộ 2 chiều giữa Mobile và Web qua Render.
- [x] Toàn bộ 22 chức năng nguyên tử của `MOD-M03`, `MOD-M04`, `MOD-M05` đạt DoD.

---

### Giai đoạn P3: Thu ngân Read-Only, Nhân sự Ca kíp & Quản trị Độc quyền Chủ (18h)
> **Mục tiêu**: Hoàn thiện đầy đủ 3 phân hệ quản trị & kiểm soát nội bộ còn lại với chốt chặn phân quyền HTTP 403 nghiêm ngặt.  
> **Phạm vi chức năng**: `6.1.1` → `6.2.3`, `7.1.1` → `7.2.4`, `8.1.1` → `8.3.3`

#### Danh sách công việc chi tiết:

- [x] **[P3-01] Màn hình Thu ngân POS Chế độ Chỉ đọc (Read-Only) & Thanh toán** `(5h)`
  - **Module / File**: `app/(staff)/cashier.tsx`, `src/components/domain/ReadOnlyInvoiceView.tsx`, `src/components/domain/PaymentSheet.tsx`
  - **Phụ thuộc**: P2-03
  - **Chi tiết**: Liệt kê các bàn `ChoThanhToan`, hiển thị hóa đơn khóa cứng thêm/sửa/xóa món (nút kiểm thử chốt chặn gọi `/api/v1/orders/:maOrder/modify-items` xác nhận mã `403`), hiển thị bảng tính tự động trừ tiền cọc + giảm VIP + VAT 8%, nhập MST/tên công ty xuất VAT khách đoàn và xác nhận thu tiền (Tiền mặt / Thẻ / VietQR) ghi bút toán `ThuHoaDon` vào Sổ quỹ.
  - **Tiêu chuẩn nghiệm thu (DoD)**: Không thể sửa món ở vai trò `Cashier`; sau khi thu tiền, hóa đơn chuyển `DaThanhToan`, Sổ quỹ cộng thêm đúng số tiền, và Phục vụ mở khóa được nút `DELETE` bàn.

- [x] **[P3-02] Màn hình Nhân sự: Lịch phân ca, Chấm công & Nghỉ phép 3 Trạng thái** `(6h)`
  - **Module / File**: `app/(staff)/hr.tsx`, `src/components/domain/ShiftScheduleSection.tsx`, `src/components/domain/LeaveThreeStateSection.tsx`, `src/components/domain/CreateLeaveModal.tsx`, `src/components/domain/AssignShiftModal.tsx`
  - **Phụ thuộc**: P2-01
  - **Chi tiết**: Xem lịch trực chi tiết (`Nhân viên – Ca nào – Giờ nào – Khu vực nào`), phân công ca mới (Manager/HR), chấm công Check-in và Check-out, tạo đơn xin nghỉ phép kèm người đề xuất thay ca, bộ lọc 3 trạng thái `ĐÃ NGHỈ – ĐANG NGHỈ – SẮP NGHỈ`, và thao tác Phê duyệt (tự động gán thay ca) hoặc Từ chối đơn.
  - **Tiêu chuẩn nghiệm thu (DoD)**: Phân loại đúng 3 trạng thái nghỉ phép; duyệt đơn tự động cập nhật người trực thay ca đồng bộ về server.

- [x] **[P3-03] Màn hình Độc quyền Chủ: Sổ quỹ Dòng tiền, Tồn kho & Quản trị Tài khoản** `(7h)`
  - **Module / File**: `app/(staff)/owner.tsx`, `src/components/domain/CashflowCard.tsx`, `src/components/domain/ImportStockModal.tsx`, `src/components/domain/CreateStaffAccountModal.tsx`
  - **Phụ thuộc**: P2-01, P0-04
  - **Chi tiết**: Gọi `/api/v1/owner/cashflow` hiển thị doanh thu, chi phí, lợi nhuận ròng và số dư tách biệt Tiền mặt / Ngân hàng; chặn tuyệt đối (ẩn tab + trả cảnh báo 403 nếu điều hướng trái phép) đối với `Manager` và các role khác; liệt kê nguyên liệu dưới ngưỡng tồn tối thiểu, lập phiếu nhập kho cộng tồn & ghi `ChiNhapHang`; quản lý tài khoản gọi `/api/v1/staff` tạo tài khoản mới và `/api/v1/accounts/:id/toggle-lock` khóa/mở khóa tài khoản.
  - **Tiêu chuẩn nghiệm thu (DoD)**: Tài khoản `Manager` tuyệt đối không thấy tab Owner và bị chặn 403 khi gọi API tài chính; tài khoản `Owner` tạo tài khoản nhân viên mới đăng nhập được ngay trên máy khác.

#### Tiêu chuẩn hoàn thành Phase P3 (Exit Criteria):
- [x] Toàn bộ 22 chức năng nguyên tử của `MOD-M06`, `MOD-M07`, `MOD-M08` đạt DoD.
- [x] Đã kiểm chứng chốt chặn bảo mật 403 trên cả UI lẫn Backend API cho `Manager` và `Cashier`.

---

### Giai đoạn P4: Kiểm thử Tự động, Hoàn thiện UX Offline & Cấu hình Đóng gói APK (10h)
> **Mục tiêu**: Đạt độ phủ kiểm thử tầng nghiệp vụ ≥ 80%, tinh chỉnh trải nghiệm cold start / offline và chuẩn bị cấu hình build `.apk` qua EAS Build.  
> **Phạm vi chức năng**: Kiểm thử hồi quy toàn bộ 64 chức năng nguyên tử & tối ưu phát hành

#### Danh sách công việc chi tiết:

- [x] **[P4-01] Viết Unit Test tầng Domain & Integration Test API Client (Coverage ≥ 80%)** `(5h)`
  - **Module / File**: `__tests__/businessRules.test.ts`, `__tests__/tableOperations.test.ts`, `__tests__/qrAndMember.test.ts`, `__tests__/apiClientAndConfig.test.ts`, `__tests__/p3DomainAndApi.test.ts`, `__tests__/p4CoverageAndEdgeCases.test.ts`, `vitest.config.ts`
  - **Phụ thuộc**: P3-03
  - **Chi tiết**: Kiểm thử đầy đủ các ràng buộc sống còn: FR-15 (chỉ nạp món hoàn thành vào Bill), FR-11 (chặn hủy món đã nấu), FR-02 (chặn nút DELETE khi chưa thanh toán), FR-17 (chặn Cashier 403), FR-19 (chặn Manager 403), phân loại 3 trạng thái nghỉ phép, tra cứu SĐT thành viên và xử lý lỗi 401/403/429/timeout của `apiClient`.
  - **Tiêu chuẩn nghiệm thu (DoD)**: `npm test` vượt qua 100% (41/41 tests), coverage tầng `src/domain/*` đạt 94.17% (tổng 95.24% ≥ 80%).

- [x] **[P4-02] Tinh chỉnh trải nghiệm Cold Start Render, Haptic, Accessibility & Cấu hình EAS Build** `(5h)`
  - **Module / File**: `src/components/ui/RootErrorBoundary.tsx`, `src/components/ui/OfflineBanner.tsx`, `src/components/ui/AlertBanner.tsx`, `app/_layout.tsx`, `app/(staff)/_layout.tsx`, `eas.json`, `app.json`, `README.md`, `CHANGELOG.md`
  - **Phụ thuộc**: P4-01
  - **Chi tiết**: Rà soát vùng chạm ≥ 44–48pt, tương phản WCAG AA, `RootErrorBoundary` chống crash trắng màn hình, thanh trạng thái đánh thức Render Free Tier có spinner + bộ đếm giây, bottom safe-area edge-to-edge SDK 58, thiết lập `eas.json` cho profile `preview` (xuất `.apk` cài thử Android) và hoàn thiện hướng dẫn chạy Expo Go / build APK trong `README.md`.
  - **Tiêu chuẩn nghiệm thu (DoD)**: `tsc --noEmit` và `npm run test:coverage` sạch 100%; bundle Android (`expo export`) đóng gói sạch; tài liệu `README.md` có đầy đủ bước cấu hình `.env`, chạy Expo Go và lệnh `eas build -p android --profile preview`.

#### Tiêu chuẩn hoàn thành Phase P4 (Exit Criteria):
- [x] Unit test domain đạt ≥ 80% coverage (94.17% domain / 95.24% tổng), không có lỗi TypeScript hay crash runtime.
- [x] Kiểm thử đóng gói bundle Android Hermes (SDK 58) sạch 0 lỗi, sẵn sàng chạy song song Web Render ↔ Mobile Expo Go.
- [x] `README.md` và `CHANGELOG.md` được cập nhật đầy đủ.

---

## 3. Ma Trận Đối Soát Chức Năng (Traceability Matrix — 64/64 Atomic Functions)

| Mã chức năng | Tên chức năng nguyên tử | Task phụ trách | Phase |
| :--- | :--- | :--- | :--- |
| `1.1.1` | Cấu hình địa chỉ URL máy chủ backend | P0-04, P0-05 | P0 |
| `1.1.2` | Kiểm tra kết nối sức khỏe máy chủ (`/api/v1/health`) | P0-04 | P0 |
| `1.1.3` | Tải dữ liệu trạng thái 27 bảng theo quyền RBAC (`/api/v1/state`) | P0-04 | P0 |
| `1.1.4` | Thiết lập kết nối Socket.IO nhận cập nhật thời gian thực | P0-04 | P0 |
| `1.1.5` | Hiển thị trạng thái mất kết nối mạng trên thanh banner | P0-04 | P0 |
| `1.1.6` | Đồng bộ lại dữ liệu mới nhất khi khôi phục kết nối | P0-04 | P0 |
| `1.2.1` | Đăng nhập tài khoản nhân viên lấy JWT (`/api/v1/auth/login`) | P0-05 | P0 |
| `1.2.2` | Khôi phục phiên đăng nhập tự động từ Expo SecureStore | P0-05 | P0 |
| `1.2.3` | Đổi mật khẩu tài khoản nhân viên (`/api/v1/auth/change-password`) | P0-05 | P0 |
| `1.2.4` | Đăng xuất tài khoản xóa sạch phiên lưu trữ | P0-05 | P0 |
| `2.1.1` | Quét mã QR cố định trên bàn bằng camera thiết bị | P1-01 | P1 |
| `2.1.2` | Nhập mã bàn thủ công mở phiên khách QR | P1-01 | P1 |
| `2.1.3` | Cô lập giao diện khách khóa cứng theo đúng mã bàn | P1-02 | P1 |
| `2.1.4` | Tra cứu hồ sơ thành viên bằng số điện thoại | P1-02 | P1 |
| `2.2.1` | Lọc thực đơn theo trường phái ẩm thực Châu Á | P1-02 | P1 |
| `2.2.2` | Thêm món ăn kèm cấp độ cay vào giỏ gọi món | P1-02 | P1 |
| `2.2.3` | Gửi lượt gọi món từ cổng QR xuống Bếp KDS | P1-02 | P1 |
| `2.2.4` | Theo dõi tiến độ chế biến từng món theo thời gian thực | P1-03 | P1 |
| `2.2.5` | Xem bảng tạm tính chi phí của bàn hiện tại | P1-03 | P1 |
| `2.2.6` | Gửi yêu cầu hỗ trợ nhanh tới nhân viên phục vụ | P1-03 | P1 |
| `3.1.1` | Hiển thị sơ đồ bàn theo 4 mã màu trạng thái thời gian thực | P2-01 | P2 |
| `3.1.2` | Lọc danh sách bàn theo khu vực sảnh | P2-01 | P2 |
| `3.2.1` | Tạo phiếu đặt bàn trước kèm tiền đặt cọc | P2-02 | P2 |
| `3.2.2` | Mở phiên phục vụ bàn chọn đúng 1 trong 4 nhóm khách hàng | P2-02 | P2 |
| `3.2.3` | Chuyển phiên phục vụ sang bàn trống khác | P2-02 | P2 |
| `3.2.4` | Ghép thêm bàn phụ vào bàn chính cho khách đoàn | P2-02 | P2 |
| `3.2.5` | Tách bàn phụ khỏi nhóm bàn đã ghép | P2-02 | P2 |
| `3.2.6` | Giải phóng bàn đã thanh toán bằng nút DELETE | P2-02 | P2 |
| `3.3.1` | Đánh dấu hoàn tất yêu cầu hỗ trợ từ khách hàng QR | P2-01 | P2 |
| `4.1.1` | Tìm kiếm món ăn trong thực đơn theo từ khóa | P2-03 | P2 |
| `4.1.2` | Gửi lượt gọi món mới từ máy phục vụ xuống KDS | P2-03 | P2 |
| `4.1.3` | Hủy món ăn đang ở trạng thái Chờ chế biến | P2-03 | P2 |
| `4.2.1` | Phát cảnh báo chuông Ting kèm rung Haptic khi bếp ra món | P2-03 | P2 |
| `4.2.2` | Xác nhận đã phục vụ món lên bàn khách | P2-03 | P2 |
| `4.3.1` | Đối chiếu danh sách món hoàn thành cùng khách tại bàn | P2-03 | P2 |
| `4.3.2` | Chốt Bill khóa đơn gọi món đẩy sang quầy Thu ngân | P2-03 | P2 |
| `5.1.1` | Hiển thị hàng đợi món bếp theo thứ tự FIFO ưu tiên VIP Flag | P2-04 | P2 |
| `5.1.2` | Cảnh báo món quá thời gian chế biến tiêu chuẩn | P2-04 | P2 |
| `5.1.3` | Bấm nhận nấu chuyển trạng thái món sang Đang chế biến | P2-04 | P2 |
| `5.1.4` | Bấm hoàn thành món nạp Bill tự động phát chuông Ting | P2-04 | P2 |
| `5.2.1` | Đánh dấu món ăn sang trạng thái Hết món thời gian thực | P2-04 | P2 |
| `5.2.2` | Khôi phục món ăn về trạng thái Còn món thời gian thực | P2-04 | P2 |
| `6.1.1` | Hiển thị danh sách bàn đang chờ thanh toán | P3-01 | P3 |
| `6.1.2` | Xem chi tiết hóa đơn ở chế độ Chỉ đọc khóa sửa món | P3-01 | P3 |
| `6.1.3` | Chặn yêu cầu sửa món từ Thu ngân trả cảnh báo 403 | P3-01 | P3 |
| `6.2.1` | Xem bảng tính đối trừ tiền cọc chiết khấu VIP thuế VAT 8% | P3-01 | P3 |
| `6.2.2` | Nhập thông tin pháp nhân xuất hóa đơn VAT khách đoàn | P3-01 | P3 |
| `6.2.3` | Xác nhận thu tiền hoàn tất hóa đơn ghi bút toán Sổ quỹ | P3-01 | P3 |
| `7.1.1` | Xem lịch phân công ca theo nhân viên khung giờ khu vực | P3-02 | P3 |
| `7.1.2` | Phân công nhân viên vào ca trực mới | P3-02 | P3 |
| `7.1.3` | Ghi nhận Check-in bắt đầu ca làm việc | P3-02 | P3 |
| `7.1.4` | Ghi nhận Check-out kết thúc ca làm việc | P3-02 | P3 |
| `7.2.1` | Tạo đơn xin nghỉ phép kèm người đề xuất thay ca | P3-02 | P3 |
| `7.2.2` | Lọc đơn nghỉ phép theo 3 trạng thái Đã Đang Sắp nghỉ | P3-02 | P3 |
| `7.2.3` | Phê duyệt đơn nghỉ phép tự động gán người trực thay ca | P3-02 | P3 |
| `7.2.4` | Từ chối đơn xin nghỉ phép của nhân viên | P3-02 | P3 |
| `8.1.1` | Xem tổng quan doanh thu chi phí lợi nhuận ròng theo kỳ (`/api/v1/owner/cashflow`) | P3-03 | P3 |
| `8.1.2` | Xem sổ quỹ dòng tiền tách số dư Tiền mặt theo Ngân hàng | P3-03 | P3 |
| `8.1.3` | Chặn truy cập phân hệ tài chính với vai trò Quản lý sảnh (HTTP 403) | P3-03 | P3 |
| `8.2.1` | Xem danh sách nguyên liệu dưới ngưỡng tồn kho tối thiểu | P3-03 | P3 |
| `8.2.2` | Lập phiếu nhập kho nguyên liệu cộng tồn tự động | P3-03 | P3 |
| `8.3.1` | Tạo hồ sơ nhân viên cấp mới tài khoản đăng nhập (`/api/v1/staff`) | P3-03 | P3 |
| `8.3.2` | Khóa tài khoản nhân viên nội bộ (`/api/v1/accounts/:id/toggle-lock`) | P3-03 | P3 |
| `8.3.3` | Mở khóa tài khoản nhân viên đang bị khóa | P3-03 | P3 |

**Số chức năng chưa phân bổ**: **0** (64 / 64 chức năng nguyên tử đã có task phụ trách).

---

## 4. Quản Lý Rủi Ro Dự Án (Risk Register)

| Mã | Rủi ro tiềm ẩn | Mức độ | Kế hoạch dự phòng & Giảm thiểu | Phụ trách |
| :--- | :--- | :--- | :--- | :--- |
| **R-01** | Render Free Tier tự ngủ gây timeout ở request đầu tiên (30–50 giây) | Cao | Đặt timeout 45s cho lần wake-up đầu, hiển thị màn hình chờ "Đang đánh thức máy chủ Render..." + nút thử lại và đọc cache AsyncStorage tạm thời. | Dev Mobile |
| **R-02** | Xung đột ghi đè snapshot khi 2 máy thao tác cùng lúc | Trung bình | Lắng nghe `acrms:state_updated` liên tục, luôn kéo state mới nhất khi focus màn hình và dựa vào cơ chế bảo vệ bảng nhạy cảm đã có sẵn ở `/api/v1/sync`. | Dev Mobile |
| **R-03** | Điện thoại thật không kết nối được máy local do Windows Firewall chặn cổng 4000 | Trung bình | Ưu tiên trỏ thẳng URL HTTPS đã push lên Render; màn hình Cài đặt Server cho đổi nhanh URL và có nút "Kiểm tra kết nối" (`/api/v1/health`). | Dev Mobile |
| **R-04** | Người dùng từ chối quyền Camera nên không quét được mã QR bàn | Thấp | Cung cấp sẵn chế độ nhập/chọn mã bàn thủ công ngay dưới khung quét QR và nút mở nhanh Cài đặt quyền ứng dụng. | Dev Mobile |
| **R-05** | Phiên bản Expo Go trên điện thoại không khớp Expo SDK của dự án | Trung bình | Ghim phiên bản Expo SDK mới nhất tương thích Expo Go hiện hành và dùng `npx expo install` khi cài thư viện native. | Dev Mobile |
