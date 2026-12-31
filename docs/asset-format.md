# Định dạng asset

Mỗi asset nằm ở `assets/<id>/`, gồm:
- `asset.json`: thông số asset và danh sách phiên bản (do server tự cập nhật khi AI xuất file ảnh mới).
- `conversation.json`: lịch sử hội thoại tương tác với AI, nhánh đang active (cho Undo/khôi phục) và session ID của từng provider.
- Các bản vẽ `v1.svg`, `v2.png`... và script tạo ra bản vẽ nếu có (`v1.py`, `v2.mjs`, cùng số với bản vẽ).

## `asset.json`

```json
{
  "id": "khien-go",
  "title": "Khiên gỗ",
  "category": "icon",
  "method": "code-svg",
  "size": "256x256",
  "style": "flat-minimal",
  "prompt": "Khiên gỗ tròn, viền sắt, nền trong suốt",
  "versions": [
    {
      "version": "v1",
      "file": "v1.svg",
      "method": "code-svg",
      "createdAt": "2026-12-29T02:45:00.000Z"
    }
  ],
  "createdAt": "2026-12-29T02:45:00.000Z",
  "updatedAt": "2026-12-29T03:00:00.000Z"
}
```

## `conversation.json`

```json
{
  "provider": "claude",
  "activeTurnId": "turn-1766976300000",
  "sessions": {
    "claude": "sess_...",
    "codex": null,
    "antigravity": null
  },
  "turns": [
    {
      "id": "turn-1766976300000",
      "parentTurnId": null,
      "provider": "claude",
      "isInitial": true,
      "prompt": "Khiên gỗ tròn, viền sắt, nền trong suốt",
      "baseVersion": null,
      "targetVersion": "v1",
      "producedVersion": "v1",
      "status": "done",
      "assistantText": "Đã tạo v1.svg...",
      "tools": [{ "name": "Write", "detail": "assets/khien-go/v1.svg" }],
      "sessionId": "sess_...",
      "error": null,
      "createdAt": "2026-12-29T02:45:00.000Z",
      "completedAt": "2026-12-29T02:45:12.000Z"
    }
  ]
}
```

- `turns` lưu các lượt trên nhánh hội thoại hiện tại (khi người dùng Undo, các lượt sau mốc Undo bị cắt và file ảnh tương ứng được xóa hẳn hoặc chuyển vào `assets/.trash/` tùy lựa chọn).
- `activeTurnId` trỏ tới lượt hiện tại trên nhánh đang làm việc; lần ngược theo `parentTurnId` sẽ ra chuỗi hội thoại đang hiển thị.

## Giá trị hợp lệ

- `category`: `icon`, `ui`, `sprite`, `prop`, `weapon`, `environment`, `texture`, `illustration`
- `method`: `code-svg`, `code-canvas`, `image-gen`, `hybrid`
- `style`: `flat-minimal`, `cel-shaded`, `metallic-emblem`, `line-art`, `pixel-16bit`, `isometric`, `watercolor`, `dark-fantasy`. Asset cũ có thể ghi chữ tự do; giao diện hiện nguyên văn.
- `size`: `32x32`, `64x64`, `128x128`, `256x256`, `512x512`, `1024x1024`
- `provider`: `claude`, `codex`, `antigravity`

Server từ chối (`400`) giá trị ngoài các danh sách trên khi tạo hoặc sửa qua API. Danh sách lấy từ `studio/public/presets.js`, dùng chung với giao diện.

## Lưu ý

- Asset cũ còn trường thừa (như `status`, `feedback` từ phiên bản trước) vẫn đọc bình thường; server bỏ qua trên giao diện và giữ nguyên trường riêng khi lưu.
- Trong workspace tương tác, phiên bản đang làm việc bám theo `activeTurnId` trong `conversation.json` (khi Undo sẽ quay về bản cũ nhưng không xóa bản sau).
- `file` chỉ ghi tên file (ví dụ `v1.svg`). Nếu ghi kèm `assets/<id>/v1.svg`, server tự chuẩn hóa khi tạo URL.
- `id` là tên thư mục. Nếu ghi khác, server dùng tên thư mục và sửa lại ở lần lưu sau.

Quy tắc AI phải theo khi tạo file ảnh nằm ở [ai-workflow.md](ai-workflow.md).
