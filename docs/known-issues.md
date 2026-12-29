# Vấn đề đã biết

Cập nhật ngày 2026-12-29.

## Còn lại

1. **Chưa có git ở thư mục gốc**, nên khó khôi phục khi file bị ghi đè ngoài ý muốn (xóa từ UI đã được chuyển vào `assets/.trash/`).
2. **Server mặc định bind `0.0.0.0` không đăng nhập** (chủ đích để truy cập từ mạng LAN; đã chặn request cross-origin và yêu cầu `Content-Type: application/json` cho các route ghi). Nếu chỉ muốn mở trên máy hiện tại, chạy `HOST=127.0.0.1 ./start.sh`.
3. **4 ảnh mẫu Rồng (Image Gen)** vẫn đang chờ quota, xem [examples.md](examples.md).
