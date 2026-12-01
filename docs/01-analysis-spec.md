# Đặc Tả Phân Tích & Thiết Kế Ứng Dụng Di Động — AC-RMS Mobile

**Đề tài**: Ứng dụng Di động React Native cho Hệ thống Quản lý & Điều hành Chuỗi Nhà hàng Ẩm thực Châu Á (AC-RMS Mobile)  
**Thư mục dự án**: `Restaurant_Asia_Mobile` (tách độc lập, kết nối trực tiếp tới Backend Express + Socket.IO + MySQL 3NF của `Restaurant_Asia_Web` triển khai trên Render)  
**Phiên bản**: 1.1 | **Ngày lập**: 01/12/2026 | **Trạng thái**: IMPLEMENTED — Đã triển khai 64/64 chức năng nguyên tử trên Expo SDK 58  
**Tài liệu liên quan**: [02-implementation-plan.md](./02-implementation-plan.md)

---

## 1. Tổng Quan Dự Án & Bối Cảnh Tích Hợp (Project Brief)

### 1.1 Tầm nhìn (Vision)
Xây dựng ứng dụng di động đa nền tảng (**Android & iOS**) bằng **React Native (Expo)** giúp cả **khách hàng dùng bữa tại bàn** lẫn **6 vai trò nhân viên nội bộ** vận hành trơn tru ngay trên điện thoại/tablet, đồng bộ dữ liệu thời gian thực (Realtime) 2 chiều với máy chủ Node.js + Socket.IO + MySQL 8.0 (27 bảng chuẩn 3NF) đang triển khai trên Render.

### 1.2 Vấn đề cần giải quyết
- Nhân viên phục vụ phải di chuyển liên tục giữa 4 khu vực sảnh (Tầng 1, Tầng 2, Phòng VIP, Sảnh Đại Tiệc), cần thao tác mở bàn, ghi món, nhận chuông báo bếp `Ting` (kèm rung Haptic) và chốt Bill trực tiếp trên điện thoại cầm tay.
- Đầu bếp tại quầy nóng/lạnh cần màn hình cảm ứng KDS thao tác 1 chạm (`Nhận nấu` → `Hoàn thành`) và gạt trạng thái `Hết món` tức thì.
- Thực khách cần quét mã QR cố định tại bàn bằng camera điện thoại để tự gọi món, chọn độ cay (0–3), theo dõi món đang nấu và gọi hỗ trợ mà không thấy bất kỳ lối vào nội bộ nào của nhân viên.
- Chủ nhà hàng và Quản lý/HR cần theo dõi dòng tiền, duyệt nghỉ phép 3 trạng thái và quản trị ca trực từ xa mà vẫn giữ nguyên hàng rào bảo mật RBAC (`Manager` bị ẩn tài chính 403, `Cashier` bị khóa sửa món Read-only 403).

### 1.3 Đối tượng người dùng & Phạm vi RBAC trên Mobile (7 Actors)

| Mã Actor | Tác nhân | Vai trò RBAC | Chế độ hoạt động trên Mobile App |
| :--- | :--- | :--- | :--- |
| **ACT-01** | Khách hàng (4 nhóm) | `GuestQR` | Cổng Mobile QR cô lập tại bàn: quét QR / nhập mã bàn, ẩn hoàn toàn nút đăng nhập nhân viên, tra cứu thẻ thành viên qua SĐT, gọi món, theo dõi KDS, xem tạm tính, gọi hỗ trợ. |
| **ACT-02** | Nhân viên Phục vụ | `Waitstaff` | Sơ đồ bàn 4 màu, mở bàn (4 nhóm khách), chuyển/ghép/tách bàn, gọi món & hủy món `ChoCheBien`, nhận chuông `Ting` + Haptic, xử lý yêu cầu QR, kiểm & chốt Bill, nút `DELETE` giải phóng bàn. |
| **ACT-03** | Nhân viên Bếp | `Kitchen` | Hàng đợi KDS FIFO ưu tiên `VIP Flag`, cảnh báo quá giờ nấu, bấm `Nhận nấu` → `Hoàn thành` (trừ kho BOM, nạp Bill, bắn chuông `Ting`), bật/tắt Còn món / Hết món. |
| **ACT-04** | Nhân viên Thu ngân | `Cashier` | Danh sách bàn chờ thanh toán, hóa đơn chế độ **Chỉ đọc (`Read-only`)** (chặn 403 mọi thao tác sửa món), trừ cọc, giảm VIP, VAT 8%, thu tiền (Tiền mặt / Thẻ / VietQR), xuất VAT khách đoàn. |
| **ACT-05** | Quản lý sảnh | `Manager` | Điều phối sơ đồ bàn & đặt bàn, quản lý thực đơn, phân ca trực (`Ca nào – Giờ nào – Khu vực`), duyệt nghỉ phép 3 trạng thái. **Bị ẩn hoàn toàn tài chính & kho (FR-19)**. |
| **ACT-06** | Nhân sự (HR) | `HR` | Quản lý lịch phân ca, duyệt nghỉ phép 3 trạng thái (`Đã – Đang – Sắp nghỉ`) kèm người thay ca, chấm công Check-in / Check-out. |
| **ACT-07** | Chủ nhà hàng | `Owner` | Độc quyền Dashboard Sổ quỹ dòng tiền (Tiền mặt / Ngân hàng) & Lãi/Lỗ, cảnh báo tồn kho tối thiểu, lập phiếu nhập kho, cấp mới và khóa/mở khóa tài khoản nội bộ. |

### 1.4 Ràng buộc & Giả định
- **Ràng buộc kỹ thuật**: Dùng chung 100% backend hiện hữu tại `Restaurant_Asia_Web/server/index.ts` (REST `/api/v1/*` + Socket.IO `/socket.io`), không thay đổi schema 27 bảng MySQL 3NF.
- **Môi trường phát triển**: Máy phát triển chạy Windows; kiểm thử trên điện thoại thật qua **Expo Go** (Android & iOS) và Android Emulator, đóng gói `.apk` qua **EAS Build**.
- **Ràng buộc hạ tầng**: Backend trên Render đang dùng `plan: free`, có độ trễ khởi động nguội (cold start) sau thời gian nhàn rỗi; app mobile phải có cơ chế hiển thị trạng thái kết nối, timeout hợp lý và nút thử lại (retry).

---

## 2. Phân Rã Chức Năng Nguyên Tử (Functional Decomposition)

Ứng dụng `Restaurant_Asia_Mobile` gồm **8 Phân hệ (MOD-M01 đến MOD-M08)**, **19 Nhóm chức năng** và **64 Chức năng nguyên tử (Atomic Leaf Functions)**. Mỗi chức năng lá thực hiện đúng 1 hành động đơn lẻ (1 động từ + 1 đối tượng):

```text
ỨNG DỤNG DI ĐỘNG AC-RMS MOBILE (Restaurant_Asia_Mobile)
├── Phân hệ 1: Cấu hình Kết nối, Xác thực & Bảo mật Phiên (MOD-M01) — 10 chức năng nguyên tử
│   ├── 1.1 Cấu hình kết nối Server & Đồng bộ
│   │   ├── 1.1.1 Cấu hình địa chỉ URL máy chủ backend
│   │   ├── 1.1.2 Kiểm tra kết nối sức khỏe máy chủ (/api/v1/health)
│   │   ├── 1.1.3 Tải dữ liệu trạng thái 27 bảng theo quyền RBAC (/api/v1/state)
│   │   ├── 1.1.4 Thiết lập kết nối Socket.IO nhận cập nhật thời gian thực
│   │   ├── 1.1.5 Hiển thị trạng thái mất kết nối mạng trên thanh banner
│   │   └── 1.1.6 Đồng bộ lại dữ liệu mới nhất khi khôi phục kết nối
│   └── 1.2 Xác thực tài khoản nội bộ (JWT + SecureStore)
│       ├── 1.2.1 Đăng nhập tài khoản nhân viên lấy JWT (/api/v1/auth/login)
│       ├── 1.2.2 Khôi phục phiên đăng nhập tự động từ Expo SecureStore
│       ├── 1.2.3 Đổi mật khẩu tài khoản nhân viên (/api/v1/auth/change-password)
│       └── 1.2.4 Đăng xuất tài khoản xóa sạch phiên lưu trữ
│
├── Phân hệ 2: Cổng Khách hàng Mobile QR Độc lập tại bàn (MOD-M02) — 10 chức năng nguyên tử
│   ├── 2.1 Định danh bàn qua QR & Cô lập phiên khách
│   │   ├── 2.1.1 Quét mã QR cố định trên bàn bằng camera thiết bị
│   │   ├── 2.1.2 Nhập mã bàn thủ công mở phiên khách QR
│   │   ├── 2.1.3 Cô lập giao diện khách khóa cứng theo đúng mã bàn
│   │   └── 2.1.4 Tra cứu hồ sơ thành viên bằng số điện thoại
│   └── 2.2 Tự phục vụ gọi món & Theo dõi tại bàn
│       ├── 2.2.1 Lọc thực đơn theo trường phái ẩm thực Châu Á
│       ├── 2.2.2 Thêm món ăn kèm cấp độ cay vào giỏ gọi món
│       ├── 2.2.3 Gửi lượt gọi món từ cổng QR xuống Bếp KDS
│       ├── 2.2.4 Theo dõi tiến độ chế biến từng món theo thời gian thực
│       ├── 2.2.5 Xem bảng tạm tính chi phí của bàn hiện tại
│       └── 2.2.6 Gửi yêu cầu hỗ trợ nhanh tới nhân viên phục vụ
│
├── Phân hệ 3: Điều phối Sơ đồ Bàn & Đặt bàn (MOD-M03) — 9 chức năng nguyên tử
│   ├── 3.1 Quan sát sơ đồ bàn thời gian thực
│   │   ├── 3.1.1 Hiển thị sơ đồ bàn theo 4 mã màu trạng thái thời gian thực
│   │   └── 3.1.2 Lọc danh sách bàn theo khu vực sảnh
│   ├── 3.2 Vận hành phiên bàn ăn
│   │   ├── 3.2.1 Tạo phiếu đặt bàn trước kèm tiền đặt cọc
│   │   ├── 3.2.2 Mở phiên phục vụ bàn chọn đúng 1 trong 4 nhóm khách hàng
│   │   ├── 3.2.3 Chuyển phiên phục vụ sang bàn trống khác
│   │   ├── 3.2.4 Ghép thêm bàn phụ vào bàn chính cho khách đoàn
│   │   ├── 3.2.5 Tách bàn phụ khỏi nhóm bàn đã ghép
│   │   └── 3.2.6 Giải phóng bàn đã thanh toán bằng nút DELETE
│   └── 3.3 Xử lý yêu cầu khách từ Mobile QR
│       └── 3.3.1 Đánh dấu hoàn tất yêu cầu hỗ trợ từ khách hàng QR
│
├── Phân hệ 4: Nghiệp vụ Gọi món tại bàn & Chốt Bill (MOD-M04) — 7 chức năng nguyên tử
│   ├── 4.1 Gọi món & Điều chỉnh trước khi nấu
│   │   ├── 4.1.1 Tìm kiếm món ăn trong thực đơn theo từ khóa
│   │   ├── 4.1.2 Gửi lượt gọi món mới từ máy phục vụ xuống KDS
│   │   └── 4.1.3 Hủy món ăn đang ở trạng thái Chờ chế biến
│   ├── 4.2 Nhận chuông Ting & Phục vụ món
│   │   ├── 4.2.1 Phát cảnh báo chuông Ting kèm rung Haptic khi bếp ra món
│   │   └── 4.2.2 Xác nhận đã phục vụ món lên bàn khách
│   └── 4.3 Đối chiếu & Chốt hóa đơn
│       ├── 4.3.1 Đối chiếu danh sách món hoàn thành cùng khách tại bàn
│       └── 4.3.2 Chốt Bill khóa đơn gọi món đẩy sang quầy Thu ngân
│
├── Phân hệ 5: Màn hình Bếp Thời gian thực — Mobile KDS (MOD-M05) — 6 chức năng nguyên tử
│   ├── 5.1 Quản lý hàng đợi chế biến
│   │   ├── 5.1.1 Hiển thị hàng đợi món bếp theo thứ tự FIFO ưu tiên VIP Flag
│   │   ├── 5.1.2 Cảnh báo món quá thời gian chế biến tiêu chuẩn
│   │   ├── 5.1.3 Bấm nhận nấu chuyển trạng thái món sang Đang chế biến
│   │   └── 5.1.4 Bấm hoàn thành món nạp Bill tự động phát chuông Ting
│   └── 5.2 Cập nhật tình trạng thực đơn tức thì
│       ├── 5.2.1 Đánh dấu món ăn sang trạng thái Hết món thời gian thực
│       └── 5.2.2 Khôi phục món ăn về trạng thái Còn món thời gian thực
│
├── Phân hệ 6: Thu ngân & Thanh toán Chế độ Chỉ đọc (MOD-M06) — 6 chức năng nguyên tử
│   ├── 6.1 Tiếp nhận hóa đơn Read-Only
│   │   ├── 6.1.1 Hiển thị danh sách bàn đang chờ thanh toán
│   │   ├── 6.1.2 Xem chi tiết hóa đơn ở chế độ Chỉ đọc khóa sửa món
│   │   └── 6.1.3 Chặn yêu cầu sửa món từ Thu ngân trả cảnh báo 403
│   └── 6.2 Tính tiền & Hoàn tất thanh toán
│       ├── 6.2.1 Xem bảng tính đối trừ tiền cọc chiết khấu VIP thuế VAT 8%
│       ├── 6.2.2 Nhập thông tin pháp nhân xuất hóa đơn VAT khách đoàn
│       └── 6.2.3 Xác nhận thu tiền hoàn tất hóa đơn ghi bút toán Sổ quỹ
│
├── Phân hệ 7: Nhân sự, Ca trực & Nghỉ phép 3 Trạng thái (MOD-M07) — 8 chức năng nguyên tử
│   ├── 7.1 Lịch phân ca & Chấm công
│   │   ├── 7.1.1 Xem lịch phân công ca theo nhân viên khung giờ khu vực
│   │   ├── 7.1.2 Phân công nhân viên vào ca trực mới
│   │   ├── 7.1.3 Ghi nhận Check-in bắt đầu ca làm việc
│   │   └── 7.1.4 Ghi nhận Check-out kết thúc ca làm việc
│   └── 7.2 Nghỉ phép 3 trạng thái
│       ├── 7.2.1 Tạo đơn xin nghỉ phép kèm người đề xuất thay ca
│       ├── 7.2.2 Lọc đơn nghỉ phép theo 3 trạng thái Đã Đang Sắp nghỉ
│       ├── 7.2.3 Phê duyệt đơn nghỉ phép tự động gán người trực thay ca
│       └── 7.2.4 Từ chối đơn xin nghỉ phép của nhân viên
│
└── Phân hệ 8: Tài chính, Kho & Tài khoản Độc quyền Chủ (MOD-M08) — 8 chức năng nguyên tử
    ├── 8.1 Sổ quỹ dòng tiền & Kiểm soát RBAC
    │   ├── 8.1.1 Xem tổng quan doanh thu chi phí lợi nhuận ròng theo kỳ (/api/v1/owner/cashflow)
    │   ├── 8.1.2 Xem sổ quỹ dòng tiền tách số dư Tiền mặt theo Ngân hàng
    │   └── 8.1.3 Chặn truy cập phân hệ tài chính với vai trò Quản lý sảnh (HTTP 403)
    ├── 8.2 Cảnh báo tồn kho & Nhập hàng
    │   ├── 8.2.1 Xem danh sách nguyên liệu dưới ngưỡng tồn kho tối thiểu
    │   └── 8.2.2 Lập phiếu nhập kho nguyên liệu cộng tồn tự động
    └── 8.3 Quản trị tài khoản nhân viên nội bộ
        ├── 8.3.1 Tạo hồ sơ nhân viên cấp mới tài khoản đăng nhập (/api/v1/staff)
        ├── 8.3.2 Khóa tài khoản nhân viên nội bộ (/api/v1/accounts/:id/toggle-lock)
        └── 8.3.3 Mở khóa tài khoản nhân viên đang bị khóa
```

### Tổng kết phạm vi chức năng nguyên tử

| Mã phân hệ | Tên phân hệ | Số nhóm (Cấp 2) | Số chức năng nguyên tử (Cấp 3) |
| :--- | :--- | :---: | :---: |
| **MOD-M01** | Cấu hình Kết nối, Xác thực & Bảo mật Phiên | 2 | 10 |
| **MOD-M02** | Cổng Khách hàng Mobile QR Độc lập tại bàn | 2 | 10 |
| **MOD-M03** | Điều phối Sơ đồ Bàn & Đặt bàn | 3 | 9 |
| **MOD-M04** | Nghiệp vụ Gọi món tại bàn & Chốt Bill | 3 | 7 |
| **MOD-M05** | Màn hình Bếp Thời gian thực — Mobile KDS | 2 | 6 |
| **MOD-M06** | Thu ngân & Thanh toán Chế độ Chỉ đọc | 2 | 6 |
| **MOD-M07** | Nhân sự, Ca trực & Nghỉ phép 3 Trạng thái | 2 | 8 |
| **MOD-M08** | Tài chính, Kho & Tài khoản Độc quyền Chủ | 3 | 8 |
| **TỔNG CỘNG** | **8 Phân hệ Di động** | **19 Nhóm** | **64 Chức năng nguyên tử** |

---

## 3. Sơ Đồ Use Case & Luồng Tương Tác (Mermaid Diagrams)

### 3.1 Use Case Tuyến đầu Mobile (Guest QR – Waitstaff – Kitchen KDS – Cashier)

```mermaid
flowchart LR
    subgraph FrontActors ["Tác nhân Tuyến đầu"]
        A_Guest["Khách hàng (GuestQR)"]
        A_Waiter["Nhân viên Phục vụ"]
        A_Chef["Nhân viên Bếp (KDS)"]
        A_Cashier["Nhân viên Thu ngân"]
    end

    subgraph FrontUC ["Phân hệ Tuyến đầu Mobile (MOD-M02 đến M06)"]
        UC_M01["UC-M01: Quét QR khóa bàn tự gọi món"]
        UC_M02["UC-M02: Tra cứu thẻ thành viên qua SĐT"]
        UC_M03["UC-M03: Mở bàn 4 nhóm khách và điều phối bàn"]
        UC_M04["UC-M04: Gọi món kèm độ cay gửi xuống KDS"]
        UC_M05["UC-M05: Hủy món khi đang Chờ chế biến"]
        UC_M06["UC-M06: Chế biến KDS và bấm Hoàn thành nạp Bill"]
        UC_M07["UC-M07: Đối chiếu món hoàn thành và Chốt Bill"]
        UC_M08["UC-M08: Thanh toán Read-Only và xuất VAT"]
        UC_M09["UC-M09: Bấm nút DELETE giải phóng bàn"]
    end

    A_Guest --> UC_M01
    A_Waiter --> UC_M03
    A_Waiter --> UC_M04
    A_Waiter --> UC_M07
    A_Waiter --> UC_M09
    A_Chef --> UC_M06
    A_Cashier --> UC_M08

    UC_M01 -.->|extend| UC_M02
    UC_M01 -.->|include| UC_M04
    UC_M04 -.->|extend| UC_M05
    UC_M08 -.->|include| UC_M07
    UC_M09 -.->|include| UC_M08
```

### 3.2 Use Case Quản trị Sảnh, Nhân sự & Độc quyền Chủ trên Mobile

```mermaid
flowchart LR
    subgraph BackActors ["Tác nhân Quản trị & Nội bộ"]
        A_Staff["Nhân viên các bộ phận"]
        A_Mgr["Quản lý sảnh (Ẩn tài chính)"]
        A_HR["Nhân sự (HR)"]
        A_Owner["Chủ nhà hàng (Owner)"]
    end

    subgraph BackUC ["Phân hệ Quản trị Mobile (MOD-M01, M07, M08)"]
        UC_M10["UC-M10: Đăng nhập JWT và lưu phiên SecureStore"]
        UC_M11["UC-M11: Chấm công Check-in và Check-out ca trực"]
        UC_M12["UC-M12: Phân công ca và duyệt nghỉ phép 3 trạng thái"]
        UC_M13["UC-M13: Gán nhân viên trực thay ca"]
        UC_M14["UC-M14: Xem Sổ quỹ dòng tiền và Lãi Lỗ"]
        UC_M15["UC-M15: Cảnh báo tồn kho và lập phiếu nhập kho"]
        UC_M16["UC-M16: Cấp mới và khóa mở tài khoản nội bộ"]
    end

    A_Staff --> UC_M10
    A_Staff --> UC_M11
    A_Mgr --> UC_M10
    A_Mgr --> UC_M12
    A_HR --> UC_M10
    A_HR --> UC_M12
    A_Owner --> UC_M10
    A_Owner --> UC_M14
    A_Owner --> UC_M15
    A_Owner --> UC_M16

    UC_M12 -.->|include| UC_M13
    UC_M15 -.->|include| UC_M14
```

### 3.3 Sequence Diagram: Đăng nhập JWT, Đồng bộ Render Cold-Start & Kết nối Socket.IO

```mermaid
sequenceDiagram
    actor Staff as Nhân viên (Mobile App)
    participant App as Expo App (Zustand)
    participant Secure as Expo SecureStore
    participant API as Render Express API
    participant WS as Render Socket.IO Hub

    Staff->>App: Mở ứng dụng AC-RMS Mobile
    App->>Secure: Đọc AuthSession (token, user)
    alt Đã có token hợp lệ
        App->>API: GET /api/v1/auth/me (Bearer token)
        alt Token còn hạn (200 OK)
            API-->>App: Thông tin user + role RBAC
        else Token hết hạn hoặc bị khóa (401)
            API-->>App: 401 AUTH_REQUIRED_401
            App->>Secure: Xóa token cũ và chuyển về màn Login
        end
    else Chưa đăng nhập
        Staff->>App: Nhập username + password
        App->>API: POST /api/v1/auth/login
        alt Sai quá 10 lần trong 5 phút
            API-->>App: 429 RATE_LIMITED_429
            App-->>Staff: Hiển thị đếm ngược thời gian thử lại
        else Tài khoản bị khóa
            API-->>App: 403 ACCOUNT_LOCKED
            App-->>Staff: Thông báo liên hệ Chủ nhà hàng
        else Hợp lệ (200 OK)
            API-->>App: JWT token (8h) + AuthUser
            App->>Secure: Lưu mã hóa AuthSession
        end
    end

    App->>API: GET /api/v1/state (Bearer token)
    API-->>App: Snapshot 27 bảng đã lọc theo RBAC
    App->>WS: Kết nối Socket.IO (/socket.io)
    WS-->>App: Connected (Realtime ready)
```

### 3.4 Sequence Diagram: Luồng Gọi món Mobile → KDS Hoàn thành → Chuông Ting + Haptic → Thanh toán Read-Only → DELETE Bàn

```mermaid
sequenceDiagram
    actor Guest as Khách hàng (Mobile QR)
    actor Waiter as Phục vụ (Mobile App)
    participant Store as Zustand + Socket.IO Client
    participant Server as Render Backend + MySQL 3NF
    actor Chef as Bếp (Mobile KDS)
    actor Cashier as Thu ngân (Read-Only)

    Guest->>Store: Quét QR bàn B-101, gọi món kèm độ cay
    Store->>Server: emit acrms:push_update (hoặc POST /api/v1/sync)
    Server-->>Chef: broadcast acrms:state_updated (Món mới vào hàng đợi KDS)

    Chef->>Store: Bấm Nhận nấu (DangCheBien) -> Bấm HOÀN THÀNH
    Store->>Server: Cập nhật HoanThanh + trừ kho BOM + tingAlert
    Server-->>Waiter: broadcast acrms:state_updated + tingAlert
    Waiter->>Waiter: Phát âm thanh Ting + rung Haptic + Banner thông báo

    Waiter->>Store: Bấm Đã phục vụ -> Kiểm Bill cùng khách -> CHỐT BILL
    Store->>Server: Đổi bàn sang màu Cam (ChoThanhToan), tạo HoaDon
    Server-->>Cashier: Hiển thị HoaDon chế độ Read-Only (chặn 403 sửa món)

    Cashier->>Store: Thu tiền (Tiền mặt / Thẻ / VietQR) + ghi ThuHoaDon
    Store->>Server: Cập nhật HoaDon = DaThanhToan + cộng Sổ quỹ Chủ
    Server-->>Waiter: Thông báo bàn đã thanh toán xong

    Waiter->>Store: Dọn bàn xong -> Bấm nút DELETE giải phóng bàn
    Store->>Server: Đổi bàn về Xanh lá (Trong), đóng phiên DaGiaiPhong
```

---

## 4. Kiến Trúc Ứng Dụng & Thiết Kế Giao Diện Di Động

### 4.1 Kiến trúc Thành phần (Feature-First Layered Architecture)

Ứng dụng sử dụng kiến trúc **Feature-First Modular Client** kết hợp **Offline-Aware Cache + Realtime Socket.IO Sync**, tách sạch tầng UI (`app/`, `components/`), tầng trạng thái & nghiệp vụ thuần (`domain/`, `store/`) và tầng giao tiếp hạ tầng (`services/`):

```mermaid
flowchart TB
    subgraph MobileApp ["Restaurant_Asia_Mobile (React Native + Expo Router)"]
        UI_Routes["Expo Router Screens: (auth), (qr), (tabs) theo RBAC"]
        UI_Kit["Design System UI Primitives (Theme Tokens Atelier d Asie)"]
        Native_API["Native Modules: Camera QR, Haptics, Audio Ting, NetInfo"]
        Domain_Pure["Pure Domain Rules: Bill FR-15, Cancel FR-11, Delete FR-02, RBAC FR-17/19, Leave 3-State"]
        Zustand_Store["Zustand Store (Snapshot 27 bảng + Optimistic Sync)"]
        Infra_Client["API Client (REST + Retry Cold Start) & Socket.IO Client"]
        Local_Store["Expo SecureStore (JWT) & AsyncStorage (Snapshot Cache + Server URL)"]
    end

    subgraph RenderServer ["Restaurant_Asia_Web Backend trên Render"]
        Express_API["Express REST API /api/v1/* + RBAC Middleware"]
        Socket_Hub["Socket.IO Realtime Hub (acrms:push_update / state_updated)"]
        MySQL_DB[("Cloud MySQL 8.0 (27 Bảng 3NF)")]
    end

    UI_Routes --> UI_Kit
    UI_Routes --> Native_API
    UI_Routes --> Zustand_Store
    Zustand_Store --> Domain_Pure
    Zustand_Store --> Infra_Client
    Zustand_Store --> Local_Store
    Infra_Client -->|HTTPS REST| Express_API
    Infra_Client -.->|WebSocket| Socket_Hub
    Express_API --> MySQL_DB
    Socket_Hub --> MySQL_DB
```

### 4.2 Cấu trúc Thư mục Dự án Đề xuất (`Restaurant_Asia_Mobile/`)

```text
Restaurant_Asia_Mobile/
├── app/                              # Expo Router (file-based navigation)
│   ├── _layout.tsx                   # Root Layout: Fonts, SafeArea, Offline Banner, Ting Toast
│   ├── index.tsx                     # Cổng chọn chế độ: Đăng nhập Nhân viên / Quét QR Khách hàng
│   ├── (auth)/
│   │   ├── login.tsx                 # Đăng nhập nội bộ + cấu hình URL Server Render/LAN
│   │   └── change-password.tsx       # Đổi mật khẩu tài khoản
│   ├── (qr)/
│   │   ├── scan.tsx                  # Quét mã QR bằng Camera hoặc nhập mã bàn thủ công
│   │   └── [tableId].tsx             # Cổng Khách hàng Mobile QR cô lập (ẩn lối vào NV)
│   └── (staff)/
│       ├── _layout.tsx               # Bottom Tabs động theo RoleCode (Waitstaff/Kitchen/Cashier/Manager/HR/Owner)
│       ├── floor.tsx                 # Sơ đồ bàn 4 màu + mở/chuyển/ghép/tách/DELETE + yêu cầu QR
│       ├── order/[tableId].tsx       # Gọi món tại bàn, hủy món ChoCheBien, đối chiếu & chốt Bill
│       ├── kds.tsx                   # Màn hình Bếp KDS Realtime + gạt Còn/Hết món
│       ├── cashier.tsx               # Thu ngân Read-Only POS + VAT + VietQR
│       ├── hr.tsx                    # Lịch phân ca + Check-in/out + Nghỉ phép 3 trạng thái
│       ├── owner.tsx                 # Độc quyền Chủ: Sổ quỹ dòng tiền + Tồn kho + Nhập hàng + Tài khoản RBAC
│       └── profile.tsx               # Thông tin phiên, đổi mật khẩu, cấu hình server, đăng xuất
├── src/
│   ├── theme/
│   │   └── tokens.ts                 # Design tokens đồng bộ 100% với Web "Atelier d'Asie"
│   ├── types/
│   │   └── database.ts               # Định nghĩa 27 bảng 3NF + RoleCode + TingNotification
│   ├── domain/
│   │   ├── businessRules.ts          # Pure functions: Bill FR-15, Cancel FR-11, Delete FR-02, RBAC, Leave 3-State
│   │   ├── tableOperations.ts        # Chuyển bàn, ghép bàn, tách bàn thuần
│   │   └── memberLookup.ts           # Tra cứu SĐT thành viên/VIP không cần mật khẩu
│   ├── services/
│   │   ├── config.ts                 # Quản lý EXPO_PUBLIC_API_URL + override lưu AsyncStorage
│   │   ├── apiClient.ts              # Fetch wrapper: Bearer JWT, timeout, retry cold-start, JSON logger
│   │   ├── socketClient.ts           # Socket.IO client quản lý reconnect + sự kiện acrms:state_updated
│   │   └── storage.ts                # Expo SecureStore (JWT) & AsyncStorage (snapshot cache)
│   ├── store/
│   │   └── useMobileStore.ts         # Zustand store toàn cục + optimistic sync + Ting Haptic trigger
│   └── components/
│       ├── ui/                       # AppButton, AppCard, StatusBadge, OfflineBanner, SkeletonLoader, EmptyState
│       └── domain/                   # TableTile, DishCard, KdsTicketCard, BillSummaryCard, TingBanner
├── __tests__/                        # Unit & integration tests (Jest / Vitest cho domain + apiClient)
├── docs/                             # 01-analysis-spec.md & 02-implementation-plan.md
├── app.json                          # Cấu hình Expo (permissions Camera, splash, icon, scheme acrms://)
├── eas.json                          # Cấu hình EAS Build (preview APK & production)
├── .env.example                      # EXPO_PUBLIC_API_URL=https://<your-render-service>.onrender.com
├── package.json
└── tsconfig.json
```

### 4.3 Hệ thống Thiết kế Giao diện Mobile ("Atelier d'Asie" — Đồng bộ với Web)

Tuân thủ chuẩn **Operate Mode** (cho nhân viên thao tác nhanh 1 tay) và **Persuade / Experience Mode** (cho khách quét QR chọn món), đồng bộ hoàn toàn bộ token nhận diện từ `Restaurant_Asia_Web/src/styles/index.css`:

- **Đúng 2 họ chữ hỗ trợ trọn dấu tiếng Việt** (nạp qua `expo-font` / `@expo-google-fonts`):
  - `display`: `Source Serif 4` — Chỉ dùng cho thương hiệu, tiêu đề khu vực/màn hình chính, tên món đặc sản trên cổng QR.
  - `body`: `Be Vietnam Pro` — Dùng cho toàn bộ điều hướng, thẻ bàn, nút bấm, biểu mẫu và số tiền (`fontVariant: ['tabular-nums']`).
- **Thang kích thước thống nhất (1 scale duy nhất)**: `12 / 14 / 16 / 20 / 24 / 32 / 48` (pt), trọng lượng `400 / 500 / 700`.
- **Bảng màu ngữ nghĩa tập trung trong `src/theme/tokens.ts` (không viết mã màu rời rạc trong component)**:
  - Nền & Bề mặt: Canvas `#f7f5f0` (giấy dó ấm), Card `#ffffff`, Panel dịu `#faf8f4`, Recessed KDS `#eae3d6`, Đường kẻ `#e8e3d9`.
  - Chữ: Ink `#1e1b19`, Ink Soft `#4a433d`, Ink Muted `#70665d` (đạt chuẩn WCAG AA ≥ 4.5:1).
  - Thương hiệu: Đỏ son Chu sa `#a82f2b` (Soft `#f9e9e6`), Vàng đồng VIP `#b3863a` (Soft `#f6eedc`).
  - **4 Màu Trạng thái Bàn chuẩn FR-02**:
    - Trống (`Trong`): `#2c8a5a` / nền `#e6f3ec`
    - Đã đặt (`DaDat`): `#c08419` / nền `#fbf1d9`
    - Đang phục vụ (`DangPhucVu`): `#b83b2f` / nền `#fbe7e3`
    - Chờ thanh toán (`ChoThanhToan`): `#cf6320` / nền `#fcebdc`
- **Chuẩn UX đặc thù di động**:
  - Vùng chạm tối thiểu `48 × 48pt` cho toàn bộ nút thao tác nhanh (đặc biệt nút `Nhận nấu` / `Hoàn thành` trên KDS và nút `+/-` số lượng món).
  - Pull-to-refresh trên tất cả danh sách tải từ server (`/api/v1/state`).
  - Skeleton screen khi server Render đang thức dậy từ trạng thái ngủ (cold start), thay cho màn hình trắng.
  - Phản hồi xúc giác (`expo-haptics`) khi nhận chuông `Ting`, chốt Bill hoặc bị chặn 403.

---

## 5. Mô Hình Dữ Liệu Client & Hợp Đồng API Thực Tế

### 5.1 Quan hệ Thực thể Cốt lõi Đồng bộ về Mobile (trích xuất từ 27 bảng 3NF)

```mermaid
erDiagram
    tbl_khu_vuc ||--o{ tbl_ban : "chua"
    tbl_ban ||--o{ tbl_don_goi_mon : "phuc_vu"
    tbl_ban ||--o{ tbl_yeu_cau_khach_hang : "yeu_cau_QR"
    tbl_khach_hang ||--o{ tbl_don_goi_mon : "dung_bua"
    tbl_danh_muc_mon ||--o{ tbl_mon_an : "phan_loai"
    tbl_don_goi_mon ||--|{ tbl_chi_tiet_don_goi : "gom_mon"
    tbl_mon_an ||--o{ tbl_chi_tiet_don_goi : "duoc_goi"
    tbl_don_goi_mon ||--o| tbl_hoa_don : "chot_bill"
    tbl_nhan_vien ||--o| tbl_tai_khoan : "tai_khoan"
    tbl_nhan_vien ||--o{ tbl_phan_cong_ca : "truc_ca"
    tbl_nhan_vien ||--o{ tbl_don_nghi_phep : "nghi_phep"
    tbl_hoa_don ||--o| tbl_so_quy_dong_tien : "thu_hoa_don"
```

### 5.2 Chiến lược Lưu trữ Cục bộ trên Thiết bị

| Kho lưu trữ | Dữ liệu lưu | Mục đích & Chính sách bảo mật |
| :--- | :--- | :--- |
| **Expo SecureStore** | `authToken` (JWT HS256), `authUser` | Lưu mã hóa phần cứng (Keychain iOS / Keystore Android), tự xóa ngay khi đăng xuất hoặc gặp `401`. |
| **AsyncStorage** | `DatabaseSnapshot` (bản đã lọc RBAC), `apiBaseUrl`, `lastSyncedAt` | Hiển thị tức thì khi mở app hoặc rớt mạng ngắn hạn; không bao giờ lưu mật khẩu plaintext. |

### 5.3 Hợp đồng API & Socket.IO (Khớp 100% với `Restaurant_Asia_Web/server/index.ts`)

Base URL cấu hình qua `EXPO_PUBLIC_API_URL` (ví dụ `https://<render-app>.onrender.com` hoặc `http://192.168.1.x:4000` khi chạy LAN):

| Nhóm | Method / Event | Endpoint / Kênh | Header / Payload chính | Quyền RBAC & Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| **Health** | `GET` | `/api/v1/health` | — | Công khai; kiểm tra kết nối & đánh thức Render Free Tier. |
| **Auth** | `POST` | `/api/v1/auth/login` | `{ username, password }` | Công khai; rate limit 10 lần sai / 5 phút; trả `{ data: { token, user } }`. |
| **Auth** | `GET` | `/api/v1/auth/me` | `Authorization: Bearer <token>` | Mọi nhân viên đã đăng nhập; kiểm tra phiên còn hợp lệ. |
| **Auth** | `POST` | `/api/v1/auth/change-password` | `{ currentPassword, newPassword, confirmPassword }` | Mọi nhân viên đã đăng nhập. |
| **State** | `GET` | `/api/v1/state` | `Authorization: Bearer <token>` *(tùy chọn)* | Trả snapshot 27 bảng đã lọc theo role (`Owner` xem đủ; `Manager`/NV/QR bị ẩn sổ quỹ, NCC, giá nhập). |
| **Sync** | `POST` | `/api/v1/sync` | `{ snapshot, actionType?, tingAlert? }` | Lưu MySQL + broadcast `acrms:state_updated`; server bảo vệ bảng nhạy cảm khi role ≠ `Owner`. |
| **RBAC** | `GET` | `/api/v1/owner/cashflow` | `Authorization: Bearer <token>` | **Độc quyền `Owner`**; trả `403` cho `Manager` và các vai trò khác. |
| **RBAC** | `POST` | `/api/v1/orders/:maOrder/modify-items` | `Authorization: Bearer <token>` | **Chặn `403` với `Cashier`** (chốt chặn Read-only FR-17). |
| **Admin** | `POST` | `/api/v1/staff` | `CreateStaffAccountInput` | **Độc quyền `Owner`**; tạo hồ sơ NV + tài khoản đăng nhập mới. |
| **Admin** | `POST` | `/api/v1/accounts/:maTaiKhoan/toggle-lock` | `Authorization: Bearer <token>` | **Độc quyền `Owner`**; khóa/mở khóa tài khoản (chặn tự khóa mình). |
| **Realtime** | `WS emit` | `acrms:push_update` | `{ snapshot, actionType?, tingAlert? }` | Client đẩy thay đổi realtime qua `/socket.io`. |
| **Realtime** | `WS on` | `acrms:state_updated` | `{ snapshot, actionType, tingAlert, timestamp }` | Server phát cập nhật tới mọi thiết bị web & mobile. |

---

## 6. Đề Xuất Lựa Chọn Tech Stack (So Sánh 3 Phương Án)

Mời bạn chọn **1 trong 3 phương án** dưới đây trước khi khởi tạo mã nguồn:

### Phương án A (Khuyên dùng): Expo Managed + Expo Router + TypeScript + StyleSheet Theme Tokens
- **Nền tảng**: Expo SDK 52+ (Managed Workflow), React Native, TypeScript strict.
- **Điều hướng & State**: `expo-router`, `zustand`, `socket.io-client`.
- **Giao diện & Native**: `StyleSheet.create` kết hợp bộ token `src/theme/tokens.ts` (đồng bộ màu/font web), `lucide-react-native`, `expo-secure-store`, `expo-camera`, `expo-haptics`, `expo-av`, `@react-native-async-storage/async-storage`, `@react-native-community/netinfo`.
- **Ưu điểm**: Khởi chạy nhanh và ổn định nhất trên Windows; test trực tiếp trên cả Android và iPhone bằng Expo Go; không phát sinh lỗi cấu hình Metro/Babel với CSS compiler; hiệu năng render mượt trên máy tầm trung; đóng gói `.apk` miễn phí bằng EAS Build.
- **Đánh đổi**: Viết style bằng object `StyleSheet.create` thay vì chuỗi class Tailwind; nếu về sau cần SDK phần cứng native đặc thù (máy in Bluetooth ngoài) sẽ cần chuyển sang Expo Prebuild/Dev Client.
- **Phù hợp khi**: Ưu tiên chạy ổn định, code sạch, hoàn thiện đủ tính năng nhanh cho đồ án/MVP và demo mượt trên điện thoại thật.

### Phương án B: Expo Managed + Expo Router + TypeScript + NativeWind v4 (Tailwind CSS)
- **Nền tảng**: Giống Phương án A nhưng thay `StyleSheet.create` bằng `nativewind` + `tailwindcss`.
- **Ưu điểm**: Cú pháp `className` quen thuộc giống hệt `Restaurant_Asia_Web`, tái sử dụng nhanh tư duy viết layout Tailwind.
- **Đánh đổi**: Cấu hình `babel.config.js`, `metro.config.js`, `global.css` nhạy cảm với phiên bản Expo SDK và React Native; dễ phát sinh lỗi cache Metro khi chạy trên Windows hoặc Expo Go.
- **Phù hợp khi**: Bạn muốn giữ đồng nhất cú pháp Tailwind giữa web và mobile và chấp nhận tốn thêm thời gian chỉnh cấu hình bundler.

### Phương án C: React Native CLI (Bare Workflow) + React Navigation + TypeScript
- **Nền tảng**: `@react-native-community/cli` thuần (có sẵn thư mục `android/` và `ios/`), `@react-navigation/native`, `zustand`, `socket.io-client`.
- **Ưu điểm**: Kiểm soát 100% mã nguồn native Java/Kotlin/Swift, tích hợp trực tiếp mọi thư viện phần cứng (máy in nhiệt Bluetooth ESC/POS, đầu đọc thẻ POS).
- **Đánh đổi**: Bắt buộc cài đặt đầy đủ Android Studio, Android SDK, JDK 17 và Gradle ngay trước khi chạy dòng code đầu tiên; không chạy/build được iOS trên Windows; thời gian dựng khung và debug môi trường lâu hơn đáng kể.
- **Phù hợp khi**: Cần đóng gói thiết bị POS Android chuyên dụng có kết nối trực tiếp phần cứng ngoại vi ngay ở giai đoạn đầu.
