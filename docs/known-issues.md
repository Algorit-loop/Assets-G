# Vấn đề đã biết

Cập nhật ngày 2026-12-31.

## Còn lại

1. **4 ảnh mẫu Rồng (Image Gen)** vẫn đang chờ quota, xem [examples.md](examples.md).
2. **Nhánh tạo ảnh raster `image-gen` qua coding CLI:** Các subscription CLI (`claude`, `codex`, `agy`) hoạt động tốt nhất với `code-svg` và `code-canvas`; riêng `image-gen` phụ thuộc vào việc CLI/môi trường hiện tại có công cụ sinh ảnh hay không.
3. **Server sập nếu AI ghi hỏng `asset.json` trong lúc chạy:** khi CLI thoát, `onExit` trong `studio/server.mjs` đọc file này mà không bắt lỗi, nên server thoát (mã 1) và các lượt đang chạy của asset khác cũng bị ảnh hưởng. Đã tái hiện bằng CLI giả. Hiếm gặp vì prompt cấm AI sửa file này, nhưng code không chặn. Khi gặp: sửa lại `asset.json` rồi khởi động lại server.

### Ghi chú về `asset.json`

Theo thiết kế, **AI không có hành vi nào cần ghi vào `asset.json`**. AI chỉ được đọc; prompt mỗi lượt và [ai-workflow.md](ai-workflow.md) đều cấm sửa.

File này do server ghi vào các lúc:

| Hành vi | Server ghi gì |
|---|---|
| Tạo asset | Toàn bộ thông số, `versions` rỗng |
| Lượt chạy kết thúc và có ảnh mới | Thêm phiên bản vào `versions` |
| Undo | Gỡ các phiên bản bị bỏ |
| Gọi `PATCH /api/assets/<id>` | Thông số hoặc mô tả mới |

AI chỉ ghi vào `asset.json` khi làm trái prompt, vì công cụ `Write`/`Edit` chưa bị code chặn trên file này. Tình huống dễ gặp nhất là khi người dùng nhắn kiểu "đổi sang 512x512" hoặc "đổi phong cách sang pixel art", AI có thể nghĩ nên cập nhật luôn thông số.

Ngoài ra, ngay cả khi AI không sửa `asset.json`, ảnh mới có thể theo yêu cầu mới nhưng `asset.json` vẫn giữ thông số cũ. Các lượt sau được dặn bám sát thông số trong file, nên AI có thể kéo ảnh về kích thước hoặc phong cách cũ — khi gặp, chỉ cần nhắc lại yêu cầu trong tin nhắn.
