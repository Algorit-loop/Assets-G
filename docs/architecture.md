# Kiến trúc

Ứng dụng chạy bằng Node.js, không có dependency và không cần bước build. Dữ liệu nằm trong file, không dùng database.

| File | Vai trò |
|---|---|
| `start.sh`, `stop.sh` | Chạy nền và dừng server. PID lưu ở `.studio.pid`, log ở `.studio.log` |
| `studio/server.mjs` | HTTP server: API, giao diện và ảnh trong `assets/` |
| `studio/server.test.mjs` | Test API, chạy trên thư mục tạm |
| `studio/public/index.html` | Khung trang và 3 cửa sổ: chi tiết asset, xem mẫu, tạo yêu cầu |
| `studio/public/app.js` | Toàn bộ xử lý giao diện |
| `studio/public/presets.js` | Danh sách loại, phong cách, cách tạo, kích thước, điểm phù hợp và mẫu Hiệp sĩ. Server cũng dùng file này để kiểm tra dữ liệu |
| `studio/public/dragon-examples.js` | Mẫu Rồng |
| `studio/public/styles.css` | Giao diện |
| `studio/public/examples/` | Ảnh mẫu; mẫu Rồng ở thư mục con `dragon/` |
| `assets/<id>/` | Mỗi asset một thư mục, xem [asset-format.md](asset-format.md) |

## Cấu hình

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `PORT` | `4173` | Cổng |
| `HOST` | `0.0.0.0` | Địa chỉ lắng nghe. Dùng `127.0.0.1` nếu chỉ mở trên máy này |
| `ASSETS_DIR` | `assets/` của dự án | Thư mục dữ liệu; test dùng để trỏ sang thư mục tạm |

Server không có đăng nhập. Sửa `server.mjs` hoặc `presets.js` thì phải chạy lại `./stop.sh && ./start.sh`. Sửa file khác trong `public/` thì chỉ cần tải lại trang.

## Test

```bash
node --test studio/server.test.mjs
```

Test tự chạy server riêng ở cổng trống với thư mục tạm, không đụng tới `assets/` hay server đang chạy. Chạy lại sau mỗi lần sửa `server.mjs`.

## Luồng làm việc

1. Người dùng tạo yêu cầu. Server ghi `assets/<id>/asset.json`, trang copy lệnh giao AI.
2. AI làm theo [ai-workflow.md](ai-workflow.md): đọc yêu cầu, tạo bản tiếp theo, thêm vào `versions` và đổi `status` thành `review`.
3. Người dùng quay lại tab, trang tự tải lại dữ liệu.
4. Người dùng duyệt, hoặc gửi ghi chú để chuyển sang `revision` và copy lệnh mới.

## Hành vi giao diện cần giữ

- **Đường dẫn theo asset:** bấm vào một asset sẽ đổi URL sang `/asset/<id>` (hỗ trợ Back/Forward, mở trực tiếp bằng link hoặc mở tab mới); đóng cửa sổ sẽ đưa URL về `/`.
- **Khối "Giao việc cho AI" & nút "Copy prompt cho AI":** bị ẩn khi asset đang ở `review` hoặc `approved` mà chưa có yêu cầu sửa mới hay cập nhật mô tả mới. Chỉ hiện lại khi asset ở `idea`/`in_progress`, khi có yêu cầu sửa đang chờ AI, hoặc khi vừa Update mô tả yêu cầu.
- **Yêu cầu sửa (mỗi lượt 1 yêu cầu):** khi đã gửi yêu cầu sửa mà AI chưa tạo bản mới thì ẩn form gửi thêm, thay vào đó hiện nút **Chỉnh sửa** (giữ nguyên trạng thái `revision`) và **Xóa** (quay về trạng thái trước đó).
- **Mô tả yêu cầu (Update / Quay lại):** sửa mô tả hiện nút **Update**; sau khi Update chỉ được cập nhật 1 lần cho tới khi AI tạo bản mới, khóa ô nhập và hiện nút **Quay lại** để hoàn tác mô tả cũ nếu ghi nhầm. Mô tả đang gõ dở vẫn được giữ khi trang tự tải lại; đóng cửa sổ khi chưa Update sẽ hỏi xác nhận.
- **Phiên bản:** đang xem bản mới nhất thì tự chuyển sang bản mới hơn. Đang xem bản cũ thì giữ nguyên.
- **Ghi chú sửa** được gắn với bản đang xem lúc bấm gửi.
- **Prompt cho AI** trỏ tới [ai-workflow.md](ai-workflow.md), khóa phạm vi độc lập trong `assets/<id>/` (không đọc các asset khác) và không ghi sẵn số bản; AI tự xác định để tránh ghi đè. Đổi tên hay chuyển file này thì sửa `AI_WORKFLOW_PATH` trong `app.js`.
- **Copy lỗi** không làm dừng việc tạo yêu cầu hay gửi ghi chú; trang báo để người dùng bấm copy lại.
- **`asset.json` hỏng** hiện thành thẻ lỗi ở mọi tab trạng thái.
- **Thông số lựa chọn** (Loại, Phong cách, Cách tạo, Kích thước) hiện ở cả chi tiết asset và cửa sổ xem mẫu, dùng chung hàm `specGridHtml`.
