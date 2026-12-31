# API

Server nhận và trả JSON (trừ endpoint SSE trả `text/event-stream`). Lỗi có dạng `{ "error": "..." }`. Body tối đa 2 MiB (vượt quá trả về `413`). Các route ghi (`POST`, `PATCH`, `DELETE`) kiểm tra `Origin` trùng `Host` nếu có header `Origin`, và `POST`/`PATCH` yêu cầu `Content-Type: application/json` (sai trả về `415`).

| Phương thức | Đường dẫn | Tác dụng |
|---|---|---|
| `GET` | `/api/providers` | Danh sách 3 subscription CLI (`claude`, `codex`, `antigravity`) và trạng thái có sẵn trên máy |
| `GET` | `/api/usage?provider=<id>` | Hạn mức gói của provider đọc từ CLI (phần trăm đã dùng, thời điểm reset) |
| `GET` | `/api/assets` | Danh sách asset, mới cập nhật trước |
| `POST` | `/api/assets` | Tạo asset (và khởi tạo `conversation.json` với `provider` nếu có) |
| `PATCH` | `/api/assets/<id>` | Sửa thông số hoặc mô tả asset |
| `DELETE` | `/api/assets/<id>` | Dừng tiến trình AI nếu đang chạy và chuyển thư mục asset vào `assets/.trash/` |
| `GET` | `/api/assets/<id>/conversation` | Lấy `asset` cùng trạng thái hội thoại, nhánh active và cờ `running` |
| `GET` | `/api/assets/<id>/stream` | Kênh SSE (`text/event-stream`) đẩy tiến trình AI và cập nhật file theo thời gian thực |
| `POST` | `/api/assets/<id>/turns` | Khởi chạy một lượt AI tạo/chỉnh sửa asset (trả `202`, chặn `409` nếu đang chạy) |
| `POST` | `/api/assets/<id>/turns/stop` | Dừng tiến trình AI đang chạy cho asset |
| `POST` | `/api/assets/<id>/undo` | Undo về lượt trước: xóa hẳn (`mode: "delete"`) hoặc chuyển vào thùng rác (`mode: "trash"`) các phiên bản sau mốc Undo |
| `GET` | `/assets/<id>/<file>` | Bản vẽ (chặn file ẩn như `.trash`, gắn CSP cho `.svg`) |

## GET /api/providers

Trả về danh sách các subscription CLI (`claude`, `codex`, `antigravity`), cờ `available`, `signedIn` (`true`/`false`, `null` nếu không xác định), gợi ý cài đặt và `defaultProvider`.

`models` và `defaultModel` được hỏi trực tiếp từ CLI (`claude` stream-json `initialize`, `codex app-server` `model/list`, `agy models`), giống nguồn của extension, nên luôn đúng version. Mỗi model có `efforts` và `defaultEffort` riêng. Kết quả được lưu tạm và làm mới ngầm sau 60 giây; `live: false` nghĩa là đang dùng danh sách dự phòng trong `studio/model-catalog.mjs`.

## GET /api/usage?provider=\<id\>

Trả `{ provider, available, signedIn, plan, limits, fetchedAt }`. `limits` là mảng `{ label, percent, resetsAt }` (`percent` là phần trăm đã dùng, `resetsAt` theo ISO 8601) hoặc `null` khi CLI chưa cài, chưa đăng nhập hay không trả dữ liệu. Nguồn: Claude dùng `control_request` `get_usage` (trạng thái đăng nhập lấy từ `claude auth status --json`), Codex dùng `account/rateLimits/read` của `codex app-server`, Antigravity dùng `agy usage --json`. Kết quả hợp lệ được giữ 60 giây và làm mới sau mỗi lượt chạy của provider đó; truyền thêm `&force=1` để buộc đọc lại ngay từ CLI. Trạng thái chưa đăng nhập hoặc lỗi tạm thời không bị giữ cache.

## GET /api/assets

```json
{
  "assets": [],
  "errors": [
    { "id": "ten-thu-muc", "specPath": "assets/ten-thu-muc/asset.json", "message": "..." }
  ]
}
```

`errors` chứa các `asset.json` không đọc được. Mỗi asset có thêm `folderPath`, `specPath`, `running`, và `url` cho từng bản vẽ; các trường này không lưu vào file.

## POST /api/assets

Bắt buộc có `title`. Có thể gửi `id`, `category`, `method`, `size`, `style`, `prompt`, `provider`, `model`, `effort`. `id` mặc định tạo từ `title`, trùng thì thêm hậu tố số. `category`, `method`, `size`, `style` phải nằm trong danh sách ở [asset-format.md](asset-format.md), sai trả về `400`. Trả về `201`.

## POST /api/assets/\<id\>/turns

Nhận `{ "prompt": "...", "provider": "claude|codex|antigravity", "model": "", "effort": "", "isInitial": false }`. Server luôn sửa tiếp dựa trên phiên bản mới nhất của hội thoại, tự xác định phiên bản tiếp theo (`v<n>`), khởi chạy CLI tương ứng theo gói đã đăng nhập sẵn trên máy (kèm cờ `--model`/`-m` và `--effort`/`-c model_reasoning_effort=...` nếu chọn), trả `202` cùng `{ turn, asset, conversation }`, ghi nhận `resolvedModel`, `effort`, `usage` (tokens), `durationMs`, và tự cập nhật `versions` trong `asset.json` ngay khi AI xuất file ảnh mới. Tiến trình chi tiết được đẩy qua `/api/assets/<id>/stream` (`turn_started`, `turn_delta`, `turn_text`, `asset_updated`, `turn_completed`).

## POST /api/assets/\<id\>/undo

Nhận `{ "targetTurnId": "<turnId|null>", "mode": "trash|delete" }` (bỏ qua `targetTurnId` sẽ lùi 1 bước; mặc định `mode` là `"trash"`). Các phiên bản sinh sau mốc Undo sẽ bị xóa khỏi `assets/<id>/` và `asset.json` (`mode: "delete"` xóa hẳn, `mode: "trash"` chuyển sang `assets/.trash/<id>-undo-<timestamp>/` kèm `undo-meta.json`), đồng thời lượt tiếp theo không đi tiếp session có chứa các bước vừa Undo.

## PATCH /api/assets/\<id\>

Nhận `title`, `category`, `method`, `size`, `style`, `prompt`. `category`, `method`, `size`, `style` không hợp lệ trả về `400`; riêng giá trị cũ của asset gửi lại y nguyên thì vẫn nhận.

## DELETE /api/assets/\<id\>

Di chuyển thư mục `assets/<id>` vào `assets/.trash/<id>-<timestamp>` để còn khôi phục được. Trả về `200` với `{ "trashPath": "..." }`.
