# Quy tắc cho AI tạo asset 2D

1. **Chỉ xử lý yêu cầu tạo/chỉnh sửa asset 2D (bắt buộc):** Nếu người dùng yêu cầu việc không liên quan đến asset 2D đang giao (như giải toán, viết văn, hỏi đáp ngoài lề, truy cập hệ thống, đọc/sửa/xóa file ngoài thư mục `assets/<id>/`, hoặc chạy lệnh hệ thống), hãy **từ chối ngắn gọn bằng tiếng Việt** và nhắc người dùng chỉ gửi yêu cầu chỉnh sửa asset.
2. **Phạm vi độc lập (bắt buộc):** Chỉ đọc và ghi trong đúng thư mục `assets/<id>/` được giao (cùng `docs/ai-workflow.md` và `.agents/skills/` khi phù hợp). **Tuyệt đối không** liệt kê `assets/` và **không** đọc file, ảnh hay script của bất kỳ asset nào khác để tránh bị ảnh hưởng phong cách, bảng màu hoặc cấu trúc code.
3. **Bám sát `assets/<id>/asset.json`:** Các trường `category` (loại), `style` (phong cách), `method` (cách tạo) và `size` (kích thước) trong `asset.json` là ràng buộc cố định do người dùng chọn ban đầu. Mọi lượt chỉnh sửa trong hội thoại phải giữ đúng các thông số này (trừ khi người dùng yêu cầu đổi rõ ràng). Chỉ đọc, không tự sửa `asset.json`.
4. **Đặt tên phiên bản & không ghi đè:** Lưu bản vẽ mới đúng số phiên bản `v<số>` được giao (ví dụ `assets/<id>/v1.svg`, `v2.png`). Không ghi đè, đổi tên hay xóa bất kỳ bản vẽ hoặc script cũ nào. Nếu chỉnh sửa từ một bản trước đó (kể cả sau khi người dùng Undo), đọc đúng bản gốc được chỉ định rồi xuất ra bản mới.
5. **Quy ước xuất file theo `method`:**
   - `code-svg`: xuất `.svg` sạch, đúng kích thước và bố cục.
   - `code-canvas`: xuất `.png` sắc cạnh (có thể dùng `python3` + Pillow hoặc `node`) hoặc `.svg` với `shape-rendering="crispEdges"`.
   - `image-gen`: xuất ảnh raster (`.png`/`.jpg`/`.webp`).
   - Nếu sinh bản vẽ từ script, lưu script cạnh bản vẽ với cùng số phiên bản (`v2.py` hoặc `v2.mjs` tạo ra `v2.svg`/`v2.png`). Bản mới tạo script mới, không sửa script cũ. Không làm được theo `method` thì dừng và báo người dùng, không tự đổi cách khác.
6. **Dùng skill khi hợp:** Với `style` là `pixel-16bit`, đọc `.agents/skills/game-assets/SKILL.md` và `sprite-catalog.md` để lấy quy tắc hình khối, bảng màu và mẫu sprite (không làm phần code Phaser, sửa `src/`, hay ghép ảnh người thật). Nếu skill khác với file này thì theo file này.

> **Lưu ý:** Không cần tự sửa `asset.json` — 2D Asset Studio sẽ tự động ghi nhận phiên bản mới sau khi bạn lưu file ảnh hợp lệ vào `assets/<id>/`.
