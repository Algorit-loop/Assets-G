---
description: Quy tắc chung, kiến trúc, tài liệu và commit cho dự án 2D Asset Studio.
---

# Quy tắc dự án

## Chung

- Chỉ dùng đường dẫn tương đối tính từ thư mục gốc repo.
- Không ghi đè, đổi tên hay xóa bản vẽ cũ trong `assets/<id>/` — luôn tăng số phiên bản.
- Chạy test (`node --test`) pass trước khi kết thúc thay đổi code.

## Kiến trúc

- **Dữ liệu độc lập theo từng asset:** mỗi asset là một thư mục tự chứa `assets/<id>/` (`asset.json` + các bản vẽ); không gom chung vào một file manifest lớn.
- **Một nguồn chân lý (Single Source of Truth):** danh sách lựa chọn / cấu hình dùng ở cả server và UI chỉ định nghĩa một nơi, không copy trùng lặp.
- **Ranh giới server ↔ UI:** UI chỉ đọc/ghi dữ liệu qua API; server kiểm tra dữ liệu đầu vào và ghi file an toàn để không làm mất thay đổi đồng thời.
- **Giữ tối giản:** ưu tiên công cụ chuẩn có sẵn, không thêm dependency hay framework mới khi chưa cần thiết hoặc chưa được yêu cầu.

## Tài liệu & Đồng bộ với code

- Đọc `docs/` trước khi làm (`docs/ai-workflow.md` khi tạo asset).
- **Phân vai rõ ràng, không viết trùng:**
  - `docs/Rule.md`: nguyên tắc cốt lõi và quy tắc commit (ngắn, ổn định).
  - `README.md`: tổng quan và cách chạy nhanh.
  - `docs/`: đặc tả chi tiết (kiến trúc, API, định dạng asset, quy trình AI, vấn đề đã biết).
- **Đồng bộ bắt buộc (code ↔ docs):** mọi thay đổi về API, định dạng dữ liệu, luồng làm việc, hành vi giao diện hoặc khi xử lý một mục trong `docs/known-issues.md` phải cập nhật tài liệu tương ứng **trong cùng lần sửa / cùng commit**.
- Tài liệu chỉ ghi đúng trạng thái hiện tại của code — không để mô tả cũ tồn tại song song.

## Commit Rule

### Format

```text
<type>(scope): <title>

<body>
```

### Rules

- **Language**: English only.
- **Atomic**: One commit = one purpose (one feature, fix, or refactor). Never bundle unrelated changes.
- **Title**: Imperative mood, lowercase after `:`, max 72 characters, no trailing period.
- **Body**: Required. Leave one blank line after the title. Match the level of detail to the size of the change — brief for small changes, more thorough (using short paragraphs or bullets) for larger ones — focusing on *why* and key impact.

### Types

- `feat` — new feature
- `fix` — bug fix
- `refactor` — code restructure without behavior change
- `perf` — performance improvement
- `style` — formatting or visual polish
- `test` — add or update tests
- `docs` — documentation changes
- `chore` — config, dependencies, or tooling

### Example

```text
feat(scope): add cancel support for active downloads

Allow users to cancel queued or running tasks cleanly. Queued tasks are
removed immediately, and running tasks stop mid-stream and clean up
partial files on disk.
```
- Không tự ý `git push` hoặc thao tác ghi đè lịch sử git khi chưa được yêu cầu.
