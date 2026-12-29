# Định dạng asset

Mỗi asset nằm ở `assets/<id>/`, gồm `asset.json`, các bản vẽ `v1.svg`, `v2.png`... và script tạo ra bản vẽ nếu có (`v1.py`, `v2.mjs`, cùng số với bản vẽ).

```json
{
  "id": "khien-go",
  "title": "Khiên gỗ",
  "category": "icon",
  "method": "code-svg",
  "status": "review",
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
  "feedback": [
    {
      "id": "fb-1766976300000",
      "version": "v1",
      "comment": "Viền dày hơn",
      "createdAt": "2026-12-29T03:00:00.000Z"
    }
  ],
  "createdAt": "2026-12-29T02:45:00.000Z",
  "updatedAt": "2026-12-29T03:00:00.000Z"
}
```

## Giá trị

- `category`: `icon`, `ui`, `sprite`, `prop`, `weapon`, `environment`, `texture`, `illustration`
- `method`: `code-svg`, `code-canvas`, `image-gen`, `hybrid`
- `style`: `flat-minimal`, `cel-shaded`, `metallic-emblem`, `line-art`, `pixel-16bit`, `isometric`, `watercolor`, `dark-fantasy`. Asset cũ có thể ghi chữ tự do; giao diện hiện nguyên văn.
- `size`: `32x32`, `64x64`, `128x128`, `256x256`, `512x512`, `1024x1024`

| `status` | Hiển thị |
|---|---|
| `idea` | Chờ AI |
| `in_progress` | Đang tạo (nằm trong tab Chờ AI) |
| `review` | Chờ duyệt |
| `revision` | Cần sửa |
| `approved` | Đã duyệt |

Server từ chối (`400`) giá trị ngoài các danh sách trên khi tạo hoặc sửa qua API. Danh sách lấy từ `studio/public/presets.js`, dùng chung với giao diện. File `asset.json` do AI ghi trực tiếp thì không được kiểm tra.

## Lưu ý

- Phần tử cuối của `versions` được coi là bản mới nhất.
- `file` nên chỉ ghi tên file (ví dụ `v1.svg`). Nếu AI lỡ ghi kèm `assets/<id>/v1.svg`, server tự chuẩn hóa khi tạo URL.
- `id` là tên thư mục. Nếu ghi khác, server dùng tên thư mục và sửa lại ở lần lưu sau.
- Có thể thêm trường riêng; server giữ nguyên khi lưu.

Các bước AI phải làm nằm ở [ai-workflow.md](ai-workflow.md).
