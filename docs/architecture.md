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
- **Mô tả đang gõ dở** được giữ khi trang tự tải lại. "Copy lệnh giao AI" và "Yêu cầu sửa" tự lưu mô tả trước; lưu lỗi thì dừng lại. Đóng cửa sổ khi chưa lưu sẽ hỏi xác nhận trước khi bỏ thay đổi.
- **Phiên bản:** đang xem bản mới nhất thì tự chuyển sang bản mới hơn. Đang xem bản cũ thì giữ nguyên.
- **Ghi chú sửa** được gắn với bản đang xem lúc bấm gửi.
- **Lệnh giao AI** trỏ tới [ai-workflow.md](ai-workflow.md) và không ghi sẵn số bản; AI tự xác định để tránh ghi đè. Đổi tên hay chuyển file này thì sửa `AI_WORKFLOW_PATH` trong `app.js`.
- **Lệnh giao AI** chỉ kèm ghi chú gần nhất khi asset chưa ở trạng thái chờ duyệt hoặc đã duyệt.
- **Copy lỗi** không làm dừng việc tạo yêu cầu hay gửi ghi chú; trang báo để người dùng bấm copy lại.
- **`asset.json` hỏng** hiện thành thẻ lỗi ở mọi tab trạng thái.
- **Thứ tự trong chi tiết asset:** chờ duyệt hoặc đã duyệt thì phần đánh giá nằm trên; các trạng thái khác thì phần giao việc cho AI nằm trên.
- **Thông số lựa chọn** (Loại, Phong cách, Cách tạo, Kích thước) hiện ở cả chi tiết asset và cửa sổ xem mẫu, dùng chung hàm `specGridHtml`.
