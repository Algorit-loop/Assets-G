# 2D Asset Studio

Dự án tạo, quản lý và review bộ **assets 2D** theo mô hình **Người quản lý / Review (localhost) ↔ AI tạo asset (Code SVG/Canvas & Image Gen)**.

## Cấu trúc thư mục
Mỗi asset được tách thành **một thư mục riêng**, tự chứa yêu cầu và các bản vẽ của nó (không dùng 1 file manifest lớn):

```text
.
├── studio.mjs                 # Script điều khiển đa nền tảng (Windows/Linux/macOS)
├── start.bat                  # Khởi động server nền trên Windows (ưu tiên .node/ cục bộ)
├── stop.bat                   # Dừng server trên Windows
├── start.sh                   # Khởi động server nền trên Linux/macOS (bind 0.0.0.0:4173)
├── stop.sh                    # Dừng server trên Linux/macOS
├── .agents/skills/
│   ├── frontend-design/       # Skill thiết kế giao diện (clone từ anthropics/skills)
│   └── game-assets/           # Skill vẽ sprite/pixel art (từ PlayableIntelligence/game-creator)
├── docs/                      # Tài liệu chi tiết, bắt đầu từ docs/README.md
├── assets/
│   ├── gold-coin/
│   │   ├── asset.json         # Yêu cầu, trạng thái, danh sách version, lịch sử feedback
│   │   └── v1.svg             # Bản vẽ thực tế
│   ├── health-potion/
│   │   ├── asset.json
│   │   └── v1.svg
│   └── rong/
│       ├── asset.json
│       └── v1.png
└── studio/
    ├── server.mjs             # Node.js HTTP server tự quét assets/*/asset.json
    ├── server.test.mjs        # Test API: node --test studio/server.test.mjs
    └── public/                # Giao diện Light-Table tối giản trên localhost
```

## Chạy & dừng server
Trên Windows (tự ưu tiên dùng Node.js cục bộ trong `.node/`, không cần cài global):
```powershell
.\start.bat   # Khởi động tại http://localhost:4173 (bind 0.0.0.0:4173)
.\stop.bat    # Dừng server
```

Hoặc dùng trực tiếp script đa nền tảng (Windows, Linux, macOS):
```bash
node studio.mjs start     # Khởi động tại http://localhost:4173 (bind 0.0.0.0:4173)
node studio.mjs stop      # Dừng server
node studio.mjs restart   # Khởi động lại server
node studio.mjs status    # Kiểm tra trạng thái server
```

Trên Linux/macOS vẫn có thể dùng script shell cũ:
```bash
./start.sh    # Khởi động tại http://localhost:4173 (bind 0.0.0.0:4173)
./stop.sh     # Dừng server
```
Đổi cổng nếu cần: `PORT=8080 node studio.mjs start` (PowerShell: `$env:PORT=8080; .\start.bat`, CMD: `set PORT=8080 && start.bat`). Chỉ mở trên máy này: đặt `HOST=127.0.0.1`.

Sau khi sửa `studio/server.mjs` hoặc `studio/public/presets.js`, chạy lại `.\stop.bat` rồi `.\start.bat` (hoặc `node studio.mjs restart`).

## Quy trình giao việc cho AI (dùng được với mọi AI)
1. *(Tùy chọn)* Mở tab **Mẫu tham khảo** để xem 2 chủ đề **Hiệp sĩ** (26 mẫu và 8 mẫu so sánh cách tạo) và **Rồng** (22/26 mẫu, còn chờ 4 ảnh Image Gen). Bấm **Dùng lựa chọn này** để mở form đã chọn sẵn cấu hình.
2. Nhấn **+ Yêu cầu mới** trên `localhost`: bạn chỉ cần nhập **Tên asset** và **Mô tả chi tiết**; các mục còn lại (*Loại*, *Cách tạo*, *Kích thước*, *Phong cách*) đều là danh sách chọn sẵn.
3. Bấm **Tạo & Copy prompt cho AI** — server tạo file riêng `assets/<id>/asset.json` và tự copy đoạn lệnh dùng **đường dẫn tương đối** (`assets/<id>/asset.json`), mang dự án sang máy khác vẫn dùng bình thường.
4. **Dán đoạn lệnh vào khung chat AI** (Antigravity, Claude Code, Cursor, Codex...):
   - AI làm theo [docs/ai-workflow.md](docs/ai-workflow.md): đọc `assets/<id>/asset.json`, tạo bản tiếp theo `v<số>` vào cùng thư mục (không ghi đè bản cũ), cập nhật `versions` và chuyển `status` sang `"review"`.
5. Quay lại trình duyệt `localhost` (trang tự tải lại khi bạn focus vào tab):
   - Bấm vào asset để kiểm tra trên Light-Table (click ảnh để phóng to 2×, đổi nền Caro/Tối/Sáng, bật Pixel).
   - Xem lại **Thông số lựa chọn** và sửa **Mô tả yêu cầu** bằng nút **Update** (có nút **Quay lại** nếu ghi nhầm); nút **Copy prompt cho AI** sẽ hiện ra khi có cập nhật mô tả hoặc yêu cầu sửa mới.
   - Bấm **Duyệt**, hoặc nhập ghi chú rồi bấm **Yêu cầu sửa & Copy prompt cho AI** (khi AI chưa làm có thể **Chỉnh sửa** hoặc **Xóa** yêu cầu để quay về trạng thái cũ).

## Tài liệu
Xem [docs/README.md](docs/README.md). Các vấn đề chưa sửa nằm ở [docs/known-issues.md](docs/known-issues.md).
