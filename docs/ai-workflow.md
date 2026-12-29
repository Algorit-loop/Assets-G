# Quy trình cho AI tạo asset

> **Phạm vi độc lập (bắt buộc):** Chỉ được liệt kê, đọc và ghi trong đúng thư mục `assets/<id>/` được giao (cùng `docs/ai-workflow.md` và `.agents/skills/` khi phù hợp). **Tuyệt đối không** liệt kê `assets/` và **không** đọc `asset.json`, ảnh hay script của bất kỳ asset nào khác để tránh bị ảnh hưởng phong cách, bảng màu hoặc cấu trúc code.

1. **Đọc** `assets/<id>/asset.json`. Nếu `status` là `revision`, sửa theo các `feedback` tạo sau bản mới nhất.
2. **Chọn số bản:** lấy số lớn nhất trong các file `v<số>.*` của riêng thư mục `assets/<id>/` và trong `versions`, rồi cộng 1. Chưa có bản nào thì là `v1`.
3. **Đọc skill nếu hợp:** xem `.agents/skills/`. Với `style` là `pixel-16bit`, đọc `.agents/skills/game-assets/SKILL.md` và `sprite-catalog.md` để lấy quy tắc hình khối, bảng màu và mẫu sprite. Không làm phần code Phaser, sửa `src/`, hay ghép ảnh người thật trong skill đó. Skill khác với file này thì theo file này.
4. **Tạo bản vẽ** đúng `method`, `size`, `style`, lưu vào `assets/<id>/v<số>.<đuôi>`. Kiểm tra tên file chưa tồn tại trước khi lưu. Không ghi đè, đổi tên hay xóa bản cũ. Không làm được theo `method` thì dừng và báo người dùng, không tự thay cách khác.
   - Quy ước nhanh theo `method`: `code-svg` xuất `.svg`; `code-canvas` xuất `.png` sắc cạnh (có thể dùng `python` + Pillow hoặc Node `.node/node.exe` / `node`) hoặc `.svg` với `shape-rendering="crispEdges"`; `image-gen` xuất ảnh raster (`.png`/`.jpg`/`.webp`).
   - Nếu bản vẽ sinh ra từ script, lưu script cạnh bản vẽ với cùng số bản: `v3.py` hoặc `v3.mjs` tạo ra `v3.svg`/`v3.png`. Bản mới thì tạo script mới, không sửa script của bản cũ. `file` luôn trỏ tới ảnh, không trỏ tới script.
5. **Cập nhật** `asset.json`: đọc lại file ngay trước khi ghi, vì người dùng có thể vừa sửa trên giao diện. Chỉ đổi các phần sau: thêm bản mới vào cuối `versions`, đổi `status` thành `review`, cập nhật `updatedAt`. Không sửa `id`, `prompt`, `feedback`. Trường `file` chỉ ghi tên file. Mỗi bản chỉ có các trường như mẫu, không thêm `note`:

```json
{ "version": "v3", "file": "v3.svg", "method": "code-svg", "createdAt": "2026-12-29T03:00:00.000Z" }
```

6. **Kiểm tra** JSON hợp lệ và ảnh mở được, rồi báo số bản vừa tạo.
