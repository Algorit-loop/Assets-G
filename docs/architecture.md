# Kiến trúc

Ứng dụng chạy bằng Node.js thuần, không có dependency ngoài và không cần bước build. Dữ liệu nằm hoàn toàn trong file, không dùng database.

| File | Vai trò |
|---|---|
| `studio.mjs`, `start.sh`, `stop.sh`, `start.bat`, `stop.bat` | Chạy nền và dừng server. PID lưu ở `.studio.pid`, log ở `.studio.log` |
| `studio/server.mjs` | HTTP + SSE server: điều phối API asset, hội thoại tương tác, stream thời gian thực (`fs.watch`) và phục vụ ảnh trong `assets/` |
| `studio/assets-store.mjs`, `studio/http-utils.mjs`, `studio/fs-utils.mjs` | Đọc/ghi `asset.json`, chuẩn hóa dữ liệu, ghi file nguyên tử (`writeFileAtomic`) và tiện ích HTTP/SSE/tệp tĩnh |
| `studio/providers.mjs` | Nhận diện và thực thi 3 subscription CLI (`claude`, `codex`, `agy`), parse stream NDJSON về sự kiện thống nhất |
| `studio/sessions.mjs` | Xóa session của CLI mà Studio không dùng lại nữa |
| `studio/usage.mjs` | Đọc hạn mức gói (5 giờ, tuần...) từ từng CLI cho popup **Usage** |
| `studio/conversation.mjs` | Đọc/ghi `conversation.json`, tính phiên bản đang làm việc và tự động ghi nhận file ảnh phiên bản mới vào `asset.json` |
| `studio/server.test.mjs`, `studio/interactive.test.mjs` | Test tự động toàn bộ API, provider runner, SSE và luồng Undo trên thư mục tạm |
| `studio/public/index.html` | Giao diện danh sách asset, màn hình workspace chia đôi (`/asset/<id>`), cửa sổ xem mẫu và hộp tạo asset |
| `studio/public/app.js`, `studio/public/js/*.js` | Điểm khởi chạy gallery và các module giao diện tách biệt (`state`, `popover`, `usage`, `examples`, `create-modal`, `workspace`) |
| `studio/public/presets.js` | Danh sách loại, phong cách, cách tạo, kích thước, điểm phù hợp và mẫu Hiệp sĩ (dùng chung cho server và UI) |
| `studio/public/dragon-examples.js` | Mẫu Rồng |
| `studio/public/styles.css` | Giao diện Light-Table & Workspace |
| `assets/<id>/` | Mỗi asset một thư mục độc lập (`asset.json`, `conversation.json`, các bản `v1.*`, `v2.*`...), xem [asset-format.md](asset-format.md) |

## Cấu hình

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `PORT` | `4173` | Cổng |
| `HOST` | `0.0.0.0` | Địa chỉ lắng nghe (đặt `127.0.0.1` nếu chỉ mở trên máy hiện tại) |
| `ASSETS_DIR` | `assets/` của dự án | Thư mục dữ liệu; test dùng để trỏ sang thư mục tạm |
| `STUDIO_CLAUDE_BIN` | `claude` | Đường dẫn tùy chỉnh cho Claude Code CLI |
| `STUDIO_CODEX_BIN` | `codex` | Đường dẫn tùy chỉnh cho OpenAI Codex CLI |
| `STUDIO_AGY_BIN` | `agy` | Đường dẫn tùy chỉnh cho Antigravity CLI |

Server không có đăng nhập và dùng cho cá nhân trên máy local. Sửa file trong `studio/*.mjs` hoặc `studio/public/presets.js` thì cần chạy lại `node studio.mjs restart`. Sửa các file khác trong `studio/public/` chỉ cần tải lại trang.

## Test

```bash
node --test studio/*.test.mjs
```

Test tự chạy server riêng ở cổng trống với thư mục tạm và mock CLI, không đụng tới `assets/` hay server đang chạy. Chạy lại sau mỗi lần sửa code server.

## Luồng làm việc

1. Người dùng bấm **+ Tạo asset**, điền thông số, chọn provider theo gói (**Claude**, **Codex** hoặc **Antigravity**) rồi bấm **Tạo**.
2. Server ghi `assets/<id>/asset.json` và `conversation.json`; giao diện chuyển sang màn hình workspace chia đôi `/asset/<id>` và tự khởi chạy lượt đầu tiên tạo `v1`.
3. Server spawn CLI chính chủ theo phiên đăng nhập gói sẵn có trên máy, đẩy từng đoạn text qua SSE về cột **Hội thoại với AI** (không hiển thị tool call hay chi tiết kỹ thuật). AI chỉ cần xuất file ảnh `assets/<id>/v<n>.<đuôi>` theo [ai-workflow.md](ai-workflow.md); server tự động ghi nhận phiên bản mới vào `asset.json` và cập nhật cột **Live Preview**. Cả ba CLI chạy với thư mục làm việc là `assets/` (Claude và Antigravity được thêm `../docs` và `../.agents` qua `--add-dir`), nên session được CLI lưu theo `assets/` (extension Claude Code ẩn các session tạo bằng `claude -p` khỏi danh sách; mở bằng `claude --resume <id>` trong `assets/`). Template (quy tắc + yêu cầu) chỉ gửi làm tin nhắn ở lượt tạo; các lượt sau tin nhắn đúng bằng chữ người dùng gõ, còn quy tắc và phiên bản cần lưu đi qua `--append-system-prompt` (Claude) hoặc `-c developer_instructions=...` (Codex). Antigravity CLI không có tuỳ chọn tương đương nên vẫn nhận template mỗi lượt. Quy tắc yêu cầu AI trả lời bằng lời thường, không nêu đường dẫn file, lệnh hay lỗi nội bộ.
   Session của CLI chỉ bị xóa khỏi máy (`studio/sessions.mjs`) khi không còn lượt nào dùng: xóa asset, hoặc Undo hết các lượt của session đó. Undo một phần thì giữ session làm lịch sử nhưng lượt sau mở session mới. Claude xóa file trong `~/.claude` (hoặc `CLAUDE_CONFIG_DIR`), Codex dùng `thread/delete` của `codex app-server`, Antigravity dùng `agy conversations clean --yes <id>`.
   Mọi đường dẫn truyền cho CLI hoặc lưu vào dữ liệu (đường dẫn trong prompt, `--add-dir`) đều tương đối, để chuyển dự án sang máy khác vẫn dùng được.
4. Người dùng nhắn yêu cầu chỉnh sửa trực tiếp trong hội thoại để sinh `v2`, `v3`... (tự động resume session nếu đi thẳng trên cùng provider).
5. Khi bấm **Undo** về một mốc trước (ví dụ từ `v3` về `v1`), hộp thoại hỏi bạn muốn **Xóa hẳn** hay **Cho vào thùng rác** (`assets/.trash/`) các phiên bản sau đó (`v2`, `v3`). Sau khi Undo, hội thoại và phiên bản hiện tại quay sạch về `v1` để lần prompt tiếp theo sửa tiếp từ `v1`.

## Hành vi giao diện cần giữ

- **Không có trạng thái tĩnh (`status`) hay "yêu cầu sửa" (`feedback`):** danh sách chính chỉ có 2 tab **Asset của tôi** và **Mẫu tham khảo** (kèm ô tìm kiếm và bộ lọc theo loại); chỉ hiển thị chỉ báo động `Đang tạo...` khi tiến trình AI thực sự đang chạy.
- **Đường dẫn theo asset:** bấm vào một asset hoặc bấm **Tạo** sẽ chuyển sang `/asset/<id>` trên cùng tab trình duyệt (hỗ trợ Back/Forward, mở trực tiếp bằng link hoặc Ctrl/Cmd+Click để mở tab mới); bấm **← Thư viện** sẽ đưa URL về `/`.
- **Chỉ dùng subscription local, chọn model & effort chuẩn extension:** chọn giữa 3 provider (`Claude`, `Codex`, `Antigravity`) với danh sách model kèm version lấy trực tiếp từ CLI (có ô lọc / nhập model tùy chỉnh) và **Effort** theo đúng các mức model đó hỗ trợ. Nút chọn luôn hiện tên model và effort thật sẽ chạy, không ghi chung chung "Mặc định". CLI đi kèm extension trong editor được ưu tiên hơn bản trong `PATH` (ghi đè bằng `STUDIO_CLAUDE_BIN`, `STUDIO_CODEX_BIN`, `STUDIO_AGY_BIN`). Toàn bộ hộp chọn dùng Custom Popover nổi đồng bộ, không dùng `<select>` native. Không yêu cầu API key.
- **Chân mỗi câu trả lời:** bên trái là model, effort và thời gian chạy; bên phải là token của lượt đó (in / out / cache).
- **Thanh kéo chia đôi:** có thanh kéo ở giữa để điều chỉnh tỷ lệ Conversation ↔ Preview (lưu vào `localStorage`, nhấp đúp để đặt lại). Không hiển thị thông tin kỹ thuật (thư mục, file lưu, session ID) trên giao diện.
- **Popup Usage:** nút **Usage** ở góc trên phải (cả trang danh sách và workspace) mở popup có 3 tab Claude / Codex / Antigravity; mỗi tab hiện thanh tiến trình phần trăm đã dùng cho từng hạn mức (5 giờ, tuần), giờ reset và tên gói. Thanh đổi màu từ 75% và 90%.
- **Preview tách biệt khỏi Conversation:** bấm chọn tab `v1`, `v2`, `v3` ở Preview chỉ để xem ảnh, không làm thay đổi phiên bản đang chỉnh sửa trong hội thoại (prompt mới luôn sửa tiếp từ phiên bản mới nhất của hội thoại).
- **Undo có xác nhận rõ ràng:** khi Undo qua các bước đã tạo phiên bản mới, popup cho chọn **Đưa vào thùng rác** (di chuyển sang `assets/.trash/`) hoặc **Xóa vĩnh viễn** (xóa hẳn file).
- **Ngăn Thông số tối giản:** chỉ hiển thị thông số lựa chọn, mô tả gốc và nút Xóa asset.
- **Giới hạn phạm vi & quyền công cụ của AI:** [ai-workflow.md](ai-workflow.md) và prompt gửi AI yêu cầu từ chối mọi yêu cầu ngoài phạm vi tạo/chỉnh sửa asset 2D; riêng Claude CLI được giới hạn `--allowedTools` theo `method` (`code-svg`/`image-gen`: `Read,Write,Edit`, không mở `Bash`; `code-canvas`/`hybrid`: chỉ mở thêm `Bash(python3 *)`, `Bash(node *)`).
- **`asset.json` hỏng** hiện thành thẻ lỗi ở danh sách asset.
- **Thông số lựa chọn** (Loại, Phong cách, Cách tạo, Kích thước) hiện ở cả ngăn **Thông số** của workspace và cửa sổ xem mẫu, dùng chung hàm `specGridHtml`.
