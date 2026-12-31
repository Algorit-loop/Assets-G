# 2D Asset Studio

Dự án tạo và chỉnh sửa **assets 2D** trực tiếp trên trình duyệt local, kết nối các **AI CLI dùng gói đăng ký (Subscription)**: **Claude** (Claude Pro/Max), **Codex** (ChatGPT Plus/Pro) và **Antigravity** (Google AI Pro/Ultra).

## Cấu trúc thư mục
Mỗi asset nằm trong **một thư mục riêng**, tự chứa thông số, các phiên bản ảnh và lịch sử hội thoại:

```text
.
├── studio.mjs                 # Script điều khiển đa nền tảng (Windows/Linux/macOS)
├── start.bat / stop.bat       # Khởi động / dừng server nền trên Windows
├── start.sh / stop.sh         # Khởi động / dừng server nền trên Linux/macOS (mặc định 0.0.0.0:4173)
├── .agents/skills/
│   ├── frontend-design/       # Skill thiết kế giao diện
│   └── game-assets/           # Skill vẽ sprite/pixel art
├── docs/                      # Tài liệu chi tiết, bắt đầu từ docs/README.md
├── assets/
│   └── <id>/
│       ├── asset.json         # Thông số asset và danh sách phiên bản (do server tự cập nhật)
│       ├── conversation.json  # Lịch sử hội thoại tương tác, nhánh Undo và session CLI
│       ├── v1.svg / v1.png    # Các phiên bản bản vẽ (không bao giờ ghi đè bản cũ)
│       └── v1.py / v1.mjs     # Script sinh bản vẽ (nếu có)
└── studio/
    ├── server.mjs             # Node.js HTTP + SSE server (zero-dependency)
    ├── providers.mjs          # Runner cho 3 subscription CLI: claude, codex, antigravity
    ├── model-catalog.mjs      # Danh mục model & effort lấy trực tiếp từ CLI
    ├── conversation.mjs       # Quản lý lịch sử hội thoại, nhánh Undo và đồng bộ version
    ├── server.test.mjs        # Test API asset
    ├── interactive.test.mjs   # Test provider runner, streaming, Undo và version
    └── public/                # Giao diện Gallery + Workspace chia đôi (Conversation ↔ Preview)
```

## Chạy & dừng server
Trên Windows (tự ưu tiên dùng Node.js cục bộ trong `.node/`, không cần cài global):
```powershell
.\start.bat   # Khởi động tại http://localhost:4173 (mặc định bind 0.0.0.0:4173)
.\stop.bat    # Dừng server
```

Hoặc dùng trực tiếp script đa nền tảng (Windows, Linux, macOS):
```bash
node studio.mjs start     # Khởi động tại http://localhost:4173
node studio.mjs stop      # Dừng server
node studio.mjs restart   # Khởi động lại server
node studio.mjs status    # Kiểm tra trạng thái server
```

Trên Linux/macOS:
```bash
./start.sh
./stop.sh
```
Đổi cổng nếu cần: `PORT=8080 node studio.mjs start`. Server mặc định lắng nghe `0.0.0.0:4173` (đặt `HOST=127.0.0.1` nếu chỉ muốn mở trên máy hiện tại).

Sau khi sửa code trong `studio/*.mjs` hoặc `studio/public/presets.js`, chạy lại `node studio.mjs restart`.

## Quy trình làm việc
1. Đăng nhập sẵn CLI gói bạn muốn dùng trên máy local (`claude`, `codex`, hoặc `agy`).
2. *(Tùy chọn)* Mở tab **Mẫu tham khảo** để xem mẫu **Hiệp sĩ** / **Rồng**, bấm **Dùng lựa chọn này** để điền sẵn cấu hình.
3. Nhấn **+ Tạo asset**: nhập tên, chọn Loại, Phong cách, Cách tạo, Kích thước, chọn **AI sử dụng (Claude / Codex / Antigravity)** và mô tả chi tiết, rồi bấm **Tạo**.
4. Giao diện mở thẳng **workspace chia đôi (`/asset/<id>`)**:
   - **Cột trái (Hội thoại với AI):** theo dõi trực tiếp phản hồi và các bước AI làm; nhắn yêu cầu chỉnh sửa ngay trong khung chat (luôn sửa tiếp từ phiên bản mới nhất của hội thoại); có nút **Dừng** khi AI đang chạy và nút **Undo** (hỏi bạn muốn **xóa hẳn** hay **cho vào thùng rác** `assets/.trash/` các phiên bản sau mốc Undo).
   - **Cột phải (Live Preview):** tự động cập nhật ngay khi AI xuất `v1`, `v2`, `v3`...; bấm tab phiên bản bất kỳ chỉ để xem ảnh (không ảnh hưởng tới hội thoại), đổi nền Caro/Tối/Sáng, bật Pixel, phóng to 2×.
   - Trên thanh trên cùng có thể đổi nhanh giữa **Claude / Codex / Antigravity** hoặc mở ngăn **Thông số** để xem lại thông số, mô tả gốc và xóa asset.

## Tài liệu
Xem [docs/README.md](docs/README.md). Các vấn đề chưa sửa nằm ở [docs/known-issues.md](docs/known-issues.md).
