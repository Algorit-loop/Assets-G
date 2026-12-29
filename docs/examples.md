# Mẫu tham khảo

Mỗi chủ đề dùng chung một tên và một mô tả cho 26 tổ hợp Loại × Phong cách có điểm phù hợp từ 90% trở lên.

| Chủ đề | Dữ liệu | Hiện có |
|---|---|---|
| Hiệp sĩ | `TOP_FIT_EXAMPLES` trong `presets.js` | 26/26 |
| Hiệp sĩ, so sánh cách tạo | `METHOD_COMPARE_EXAMPLES` trong `presets.js` | 8 |
| Rồng Lửa Hoàng Kim | `DRAGON_TOP_FIT_EXAMPLES` trong `dragon-examples.js` | 22/26 |

Tên và mô tả của chủ đề nằm ở `EXAMPLE_THEMES` trong `presets.js`.

## 4 ảnh Rồng còn thiếu

Các mẫu này phải là ảnh Image Gen thật, không thay bằng SVG. Trong lúc chờ, thẻ hiện "Chờ quota Image Gen".

| Tổ hợp | Tên file |
|---|---|
| Bối cảnh × Dark Fantasy | `dragon-environment-dark-fantasy.jpg` |
| Minh họa × Dark Fantasy | `dragon-illustration-dark-fantasy.jpg` |
| Minh họa × Watercolor | `dragon-illustration-watercolor.jpg` |
| Minh họa × Cel-Shaded | `dragon-illustration-cel-shaded.jpg` |

Khi có ảnh:

1. Lưu vào `studio/public/examples/dragon/`.
2. Trong `dragon-examples.js`, đổi `file: null` thành `/examples/dragon/<tên file>`.
3. Xóa `pendingImageGen: true` và viết lại `note`.
4. Tải lại trang; tab Rồng phải tăng số lượng, đủ 4 ảnh thì hiện `26`.
