# API

Server nhận và trả JSON. Lỗi có dạng `{ "error": "..." }`. Body tối đa 2 MiB (vượt quá trả về `413`). Các route ghi (`POST`, `PATCH`, `DELETE`) kiểm tra `Origin` trùng `Host` nếu có header `Origin`, và `POST`/`PATCH` yêu cầu `Content-Type: application/json` (sai trả về `415`).

| Phương thức | Đường dẫn | Tác dụng |
|---|---|---|
| `GET` | `/api/assets` | Danh sách asset, mới cập nhật trước |
| `POST` | `/api/assets` | Tạo asset |
| `PATCH` | `/api/assets/<id>` | Sửa asset |
| `DELETE` | `/api/assets/<id>` | Chuyển thư mục asset vào `assets/.trash/` |
| `POST` | `/api/assets/<id>/feedback` | Thêm ghi chú |
| `GET` | `/assets/<id>/<file>` | Bản vẽ (chặn file ẩn như `.trash`, gắn CSP cho `.svg`) |

## GET /api/assets

```json
{
  "assetsDir": "assets",
  "assets": [],
  "errors": [
    { "id": "ten-thu-muc", "specPath": "assets/ten-thu-muc/asset.json", "message": "..." }
  ]
}
```

`errors` chứa các `asset.json` không đọc được. Mỗi asset có thêm `folderPath`, `specPath`, và `url` cho từng bản vẽ; các trường này không lưu vào file.

## POST /api/assets

Bắt buộc có `title`. Có thể gửi `id`, `category`, `method`, `size`, `style`, `prompt`. `id` mặc định tạo từ `title`, trùng thì thêm hậu tố số. `category`, `method`, `size`, `style` phải nằm trong danh sách ở [asset-format.md](asset-format.md), sai trả về `400`. Asset mới có `status` là `idea`. Trả về `201`.

## PATCH /api/assets/\<id\>

Nhận `title`, `category`, `method`, `size`, `style`, `prompt`, `status`. `status`, `category`, `method`, `size`, `style` không hợp lệ trả về `400`; riêng giá trị cũ của asset gửi lại y nguyên thì vẫn nhận.

## DELETE /api/assets/\<id\>

Di chuyển thư mục `assets/<id>` vào `assets/.trash/<id>-<timestamp>` để còn khôi phục được. Trả về `200` với `{ "trashPath": "..." }`.

## POST /api/assets/\<id\>/feedback

Bắt buộc có `comment`. Có thể gửi `version` và `status` (`status` không hợp lệ, hoặc `version` không có trong asset, trả về `400`). Trả về `201`.
