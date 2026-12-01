# AC-RMS Mobile (`Restaurant_Asia_Mobile`)

Ứng dụng di động đa nền tảng Android & iOS xây dựng bằng **React Native + Expo SDK 58 + Expo Router + TypeScript strict** cho **Hệ thống Quản lý & Điều hành Chuỗi Nhà hàng Ẩm thực Châu Á (AC-RMS)**.  
Ứng dụng kết nối trực tiếp thời gian thực (REST `/api/v1/*` + Socket.IO `/socket.io`) tới máy chủ Express + MySQL 3NF (27 bảng) của `Restaurant_Asia_Web` triển khai trên Render.

## Quick Start

```powershell
cd Restaurant_Asia_Mobile
npm install
npx expo start -c
```

Mở ứng dụng **Expo Go** (Android — SDK 58) hoặc **Camera** (iPhone) và quét mã QR hiển thị trên terminal.

---

## Tính năng hoàn chỉnh (8 phân hệ · 64/64 chức năng nguyên tử · 7 vai trò RBAC)

| Phân hệ | Mô tả tính năng chính |
| :--- | :--- |
| **MOD-M01 · Kết nối & Xác thực** | Cấu hình nhanh URL Backend (Render HTTPS / IP LAN), tự chuẩn hóa origin, xử lý cold-start Render Free Tier (timeout 45s, bộ đếm giây trực tiếp + nút thử lại), lưu JWT mã hóa qua `expo-secure-store`, cache offline `AsyncStorage`, đồng bộ Socket.IO `acrms:state_updated`, đổi mật khẩu và `RootErrorBoundary` chống crash trắng màn hình. |
| **MOD-M02 · Cổng Khách hàng Mobile QR** | Quét mã QR cố định trên bàn (`expo-camera`) hoặc nhập/chọn mã bàn thủ công; **cô lập hoàn toàn phiên khách theo bàn và ẩn mọi nút đăng nhập nội bộ**; lọc 5 trường phái Châu Á, chọn độ cay (0–3), tra cứu thẻ thành viên bằng SĐT, theo dõi tiến độ KDS & bảng tạm tính realtime, gửi 4 yêu cầu hỗ trợ nhanh. |
| **MOD-M03 · Sơ đồ Bàn & Đặt bàn** | Sơ đồ bàn 4 mã màu FR-02 (`Trong`, `DaDat`, `DangPhucVu`, `ChoThanhToan`), lọc theo khu vực sảnh, đặt bàn trước kèm tiền cọc, mở bàn 4 nhóm khách (`VangLai`, `Thuong`, `VIP`, `Doan`), chuyển bàn / ghép bàn / tách bàn bảo toàn đúng món, xử lý yêu cầu QR và chốt chặn nút `DELETE` giải phóng bàn (FR-02). |
| **MOD-M04 · Gọi món tại bàn & Chốt Bill** | Tìm kiếm món nhanh, gửi lượt gọi món xuống KDS, hủy món `ChoCheBien` (chặn hủy FR-11 khi bếp đã nhận nấu), nhận chuông `Ting` + rung Haptic, bấm `Đã phục vụ`, đối chiếu món hoàn thành (FR-15) và Chốt Bill đẩy sang Thu ngân. |
| **MOD-M05 · Bếp KDS Realtime** | Hàng đợi FIFO ưu tiên thẻ `VIP Flag`, cảnh báo vượt thời gian nấu chuẩn, nút cảm ứng lớn `Nhận nấu` → `Hoàn thành` (trừ kho BOM, nạp Bill, bắn chuông `Ting`), công tắc bật/tắt `Còn món / Hết món` đồng bộ tức thì sang Web và Mobile QR. |
| **MOD-M06 · Thu ngân Read-Only POS** | Hóa đơn khóa cứng chế độ Chỉ đọc (FR-17) kèm nút kiểm thử trực tiếp chốt chặn `POST /api/v1/orders/:maOrder/modify-items` trả HTTP `403`; đối trừ tiền cọc + chiết khấu VIP + VAT 8%; xuất hóa đơn đỏ VAT (kiểm tra MST 10/13 số); thu tiền Tiền mặt (tính tiền thối + mệnh giá nhanh) / Thẻ POS / VietQR; ghi bút toán `ThuHoaDon` và mở khóa nút `DELETE`. |
| **MOD-M07 · Nhân sự, Ca trực & Nghỉ phép** | Lịch trực chi tiết (`Nhân viên – Ca nào – Giờ nào – Khu vực nào`), phân ca mới kiểm tra xung đột đơn nghỉ, chấm công Check-in / Check-out trực tiếp, tạo đơn xin nghỉ kèm người thay ca, lọc 3 trạng thái `ĐÃ NGHỈ – ĐANG NGHỈ – SẮP NGHỈ` (FR-21) và phê duyệt tự động gán người trực thay ca. |
| **MOD-M08 · Độc quyền Chủ nhà hàng** | Gọi `GET /api/v1/owner/cashflow` hiển thị Sổ quỹ tách biệt **Tiền mặt** / **Ngân hàng** & Doanh thu/Chi phí/Lợi nhuận ròng; **ẩn tab & chặn HTTP 403 tuyệt đối đối với `Manager` và mọi vai trò phi-Chủ (FR-19)**; cảnh báo nguyên liệu dưới ngưỡng tối thiểu & lập phiếu nhập kho (`ChiNhapHang`); cấp mới (`POST /api/v1/staff`) và khóa/mở khóa tài khoản nội bộ (`POST /api/v1/accounts/:id/toggle-lock`). |

---

## Biến môi trường

Sao chép `.env.example` thành `.env` (hoặc chỉnh trực tiếp trong màn hình **Đăng nhập → Cấu hình máy chủ Backend** ngay trên điện thoại):

| Biến | Bắt buộc | Mô tả | Ví dụ |
| :--- | :---: | :--- | :--- |
| `EXPO_PUBLIC_API_URL` | Không | Origin máy chủ Backend (Render HTTPS hoặc IP LAN nội bộ) | `https://ac-rms-asian-restaurant.onrender.com` |

> **Lưu ý kết nối LAN (khi chạy backend local trên Windows)**: Không dùng `localhost:4000` trên điện thoại thật; hãy dùng IP LAN của máy tính (ví dụ `http://192.168.1.15:4000`) và mở cổng `4000` trên Windows Firewall. Với Render Free Tier, lần đánh thức đầu tiên có thể mất 20–40 giây — thanh trạng thái phía trên sẽ tự hiển thị bộ đếm chờ.

---

## Tài khoản thử nghiệm (Seed Backend — mật khẩu mặc định `123456`)

| Vai trò RBAC | Tên đăng nhập | Màn hình mặc định sau đăng nhập |
| :--- | :--- | :--- |
| **Phục vụ (`Waitstaff`)** | `waiter.thien` | Sơ đồ bàn 4 màu (`/(staff)/floor`) |
| **Bếp KDS (`Kitchen`)** | `chef.hao` | Hàng đợi Bếp KDS (`/(staff)/kds`) |
| **Thu ngân (`Cashier`)** | `cashier.anh` | Quầy Thu ngân Read-Only (`/(staff)/cashier`) |
| **Nhân sự (`HR`)** | `hr.trang` | Lịch phân ca & Nghỉ phép 3 trạng thái (`/(staff)/hr`) |
| **Quản lý sảnh (`Manager`)** | `manager.thang` | Sơ đồ bàn *(bị ẩn tab Chủ NH & chặn 403 FR-19)* |
| **Chủ nhà hàng (`Owner`)** | `owner.quyn` | Sổ quỹ, Tồn kho & Tài khoản (`/(staff)/owner`) |

---

## Kiểm thử & Kiểm tra chất lượng

```powershell
# Kiểm tra TypeScript strict (0 lỗi)
npm run typecheck

# Chạy toàn bộ 54 Unit & Integration Tests (Vitest)
npm test

# Kiểm tra độ phủ kiểm thử (yêu cầu >= 80%; hiện đạt > 94% tầng domain & > 99% services)
npm run test:coverage

# Kiểm tra tương thích phiên bản thư viện Expo SDK 58
npx expo install --check
```

---

## Đóng gói file `.apk` cài trực tiếp trên Android (EAS Build)

File cấu hình [eas.json](./eas.json) đã thiết lập sẵn 3 profile: `development`, `preview` (xuất `.apk` cài trực tiếp để demo/test) và `production` (xuất `.aab` phát hành Google Play).

```powershell
npm install -g eas-cli
eas login
eas build -p android --profile preview
```

Sau khi EAS Build hoàn tất, mở liên kết QR/URL do EAS cung cấp để tải và cài trực tiếp file `.apk` lên điện thoại Android.

---

## Quy trình Git làm việc nhóm (Nhánh `mobile`)

- **Phân tách nhánh chuẩn**:
  - `main`: Giữ riêng cho **Web & Backend** đang chạy trên Render (không ghép code Mobile vào `main` để tránh xung đột `package.json`, `tsconfig.json`, `README.md`).
  - `mobile`: Nhánh chuẩn chung của nhóm **Mobile App**. Mọi tính năng mới đều tách nhánh cá nhân từ `mobile` (ví dụ `mobile_hao`, `mobile_thien`, `mobile_thang`) và gộp về `mobile` qua **Pull Request** trên GitHub.
- **Quy trình hằng ngày (3 bước)**:
  1. **Kéo bản mới nhất từ `mobile` và làm việc trên nhánh riêng**:
     ```powershell
     # Lần đầu tạo nhánh cá nhân:
     git checkout mobile
     git pull origin mobile
     git checkout -b mobile_tenban

     # Những lần tiếp theo (khi nhánh cá nhân đã tồn tại):
     git fetch origin
     git checkout mobile_tenban
     git merge origin/mobile
     ```
  2. **Kiểm tra lỗi trước khi commit & push** (chạy tại thư mục chứa `package.json`):
     ```powershell
     npm run typecheck
     npm test
     git add .
     git commit -m "mo ta ngan gon phan vua sua"
     git push -u origin mobile_tenban
     ```
  3. **Tạo Pull Request trên GitHub**:
     - Chọn **base: `mobile`** ← **compare: `mobile_tenban`** (tuyệt đối không trỏ base về `main`).
     - Rà soát phần thay đổi/trùng dòng trên GitHub trước khi bấm **Merge**.
- **Tránh xung đột code**:
  - Chia rõ từng người phụ trách màn hình riêng trong `app/`.
  - Các tệp dùng chung dễ đụng nhất gồm `src/store/useMobileStore.ts`, `package.json`, `package-lock.json`, `src/domain/businessRules.ts`, `src/types/database.ts`, `app/(staff)/_layout.tsx`, `README.md` và `CHANGELOG.md` — ai sửa các tệp này nên tạo PR ghép sớm về `mobile` để cả nhóm `pull`/`merge` kịp thời.

---

## Tài liệu Kiến trúc & Kế hoạch
- [docs/01-analysis-spec.md](./docs/01-analysis-spec.md) — Đặc tả phân tích 64 chức năng nguyên tử, Use Case, Sequence & Kiến trúc
- [docs/02-implementation-plan.md](./docs/02-implementation-plan.md) — Kế hoạch triển khai P0–P4 & Ma trận đối soát 64/64 chức năng
- [CHANGELOG.md](./CHANGELOG.md) — Nhật ký thay đổi phiên bản
