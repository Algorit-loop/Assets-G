# Kiến trúc và luồng hoạt động của 2D Asset Studio

Tài liệu viết theo mã nguồn trong `studio/` ngày 2026-12-31.

## 1. Bức tranh tổng thể

Studio không gọi API của hãng AI và không cần API key. Nó là một server Node.js chạy trên máy, **khởi chạy chính các CLI đã đăng nhập sẵn** (`claude`, `codex`, `agy`) như những tiến trình con, đọc output của chúng và đẩy về trình duyệt.

```mermaid
flowchart LR
  B[Trình duyệt<br/>studio/public] -- "HTTP POST/GET" --> S[server.mjs]
  S -- "SSE: tiến trình, kết quả" --> B
  S -- "spawn + tham số dòng lệnh" --> C[CLI: claude / codex / agy]
  C -- "stdout: mỗi dòng một JSON" --> S
  C -- "đọc quy tắc, ghi v1.svg..." --> F[(assets/&lt;id&gt;/)]
  S -- "đọc/ghi asset.json,<br/>conversation.json" --> F
  C -- "dùng đăng nhập gói" --> M[Model của hãng]
```

Ba nguyên tắc:

- **AI chỉ làm ra file ảnh** (và script sinh ảnh nếu có) cùng một câu trả lời ngắn.
- **Code của server quản lý mọi thứ còn lại**: trạng thái, số phiên bản, `asset.json`, hội thoại, session, token, hạn mức.
- **Không có database**, mọi dữ liệu là file.

| File | Việc nó làm |
|---|---|
| `studio/server.mjs` | Định tuyến API, chạy một lượt AI, SSE, Undo, xóa |
| `studio/providers.mjs` | Tìm CLI, soạn prompt, dựng tham số, spawn, parse output |
| `studio/conversation.mjs` | `conversation.json`, tính số phiên bản, ghi nhận bản mới |
| `studio/assets-store.mjs` | Đọc/ghi `asset.json` |
| `studio/sessions.mjs` | Xóa session CLI không còn dùng |
| `studio/usage.mjs` | Đọc hạn mức gói |
| `studio/model-catalog.mjs` | Hỏi CLI danh sách model và effort |
| `studio/public/js/create-modal.js` | Hộp "Tạo asset" |
| `studio/public/js/workspace.js` | Màn hình hội thoại và xem trước |

## 2. Khi bấm nút "Tạo asset"

```mermaid
sequenceDiagram
  participant U as Trình duyệt
  participant S as server.mjs
  participant F as assets/<id>/
  participant C as CLI

  U->>S: POST /api/assets (tên, loại, style, method, size, mô tả, provider, model, effort)
  S->>F: ghi asset.json (versions rỗng)
  S->>F: ghi conversation.json (turns rỗng)
  S-->>U: 201 + id
  U->>S: GET /api/assets/<id>/conversation
  U->>S: GET /api/assets/<id>/stream (mở kênh SSE)
  U->>S: POST /api/assets/<id>/turns {isInitial: true, prompt: mô tả}
  S->>C: spawn CLI (cwd = assets/)
  S->>F: ghi lượt "running" vào conversation.json
  S-->>U: 202 + turn
  C-->>S: các dòng JSON (session, chữ, usage)
  S-->>U: SSE turn_delta / turn_text
  C->>F: ghi v1.svg
  C-->>S: thoát
  S->>F: cập nhật asset.json, conversation.json
  S-->>U: SSE turn_completed
```

Chi tiết từng bước:

1. `create-modal.js` gom form thành JSON và gửi `POST /api/assets`. Tên và mô tả là bắt buộc.
2. `handleCreateAsset` tạo `id` từ tên (bỏ dấu, nối bằng `-`; trùng thì thêm hậu tố số), kiểm tra các giá trị lựa chọn, rồi ghi hai file. **Bước này chưa gọi AI.**
3. Trình duyệt gọi `openWorkspace(id, { autoStartInitial: true })`, chuyển sang `/asset/<id>`.
4. Nếu CLI đã cài và không bị đánh dấu "chưa đăng nhập", trình duyệt tự gửi lượt đầu. Ngược lại chỉ hiện thông báo; asset vẫn được tạo.
5. `handleStartTurn` tạo một đối tượng `turn`, spawn CLI và trả `202` ngay, không chờ AI xong.

### Conversation được tạo ở đâu, bằng cách nào?

Có **hai thứ khác nhau**:

| | Hội thoại của Studio | Session của CLI |
|---|---|---|
| Ở đâu | `assets/<id>/conversation.json` | Kho riêng của CLI (Claude: `~/.claude/projects/...`) |
| Ai tạo | Server, ngay khi tạo asset (đang rỗng) | CLI, ở lượt chạy đầu tiên |
| Chứa gì | Danh sách lượt: prompt, trả lời, trạng thái, phiên bản, token | Toàn bộ ngữ cảnh của model, gồm cả các bước dùng công cụ |
| Liên kết | Mỗi lượt lưu `sessionId` | Studio truyền lại ID đó để nối tiếp |

Studio không tự đặt session ID. CLI in ID ra stdout (`session_id` với Claude, `thread_id` với Codex, `conversation_id` hoặc `session_id` với Antigravity), server đọc được thì gắn vào lượt đang chạy.

## 3. Prompt gửi đi thực sự là gì

### 3.1. Lượt đầu (bấm Tạo)

Cả ba CLI nhận **template đầy đủ** làm tin nhắn. Ví dụ với asset "Khiên gỗ", method `code-svg`:

```text
Bạn đang làm việc trực tiếp trong 2D Asset Studio cho asset "Khiên gỗ" (khien-go).

Quy tắc bắt buộc:
- Đọc và tuân theo quy tắc tạo ảnh tại: ../docs/ai-workflow.md (và ../.agents/skills/ nếu style là pixel-16bit).
- Đọc cấu hình cố định (category, style, method, size, prompt) từ khien-go/asset.json. Chỉ đọc, KHÔNG tự sửa file này.
- CHỈ xử lý yêu cầu liên quan đến tạo/chỉnh sửa asset 2D này. Từ chối ngắn gọn mọi yêu cầu ngoài phạm vi (...).
- Phạm vi độc lập: CHỈ đọc/ghi trong thư mục khien-go/ (...). KHÔNG liệt kê hay đọc các thư mục asset khác cùng cấp.
- KHÔNG ghi đè, đổi tên hay xóa bất kỳ bản vẽ hoặc script cũ nào.
- Lưu bản mới lần này thành: khien-go/v1.<đuôi> (đúng theo method "code-svg"; ...).

Sau khi hoàn tất, trả lời ngắn gọn bằng tiếng Việt về những gì đã tạo/chỉnh sửa, viết cho người không rành kỹ thuật (...).

Yêu cầu lần đầu: Hãy tạo phiên bản v1 bám sát thông số và mô tả trong khien-go/asset.json.
```

(`...` là chỗ tài liệu rút gọn; bản đầy đủ ở hàm `buildTurnContext`.)

Mô tả bạn nhập **không được chép vào prompt**. AI tự đọc nó trong `asset.json`. Chỉ khi nội dung lượt đầu khác mô tả đã lưu thì mới có thêm dòng `Ghi chú thêm: ...`.

### 3.2. Các lượt sau (nhắn tin chỉnh sửa)

Giả sử bạn gõ `đổi viền sang vàng`:

| Provider | Tin nhắn gửi đi | Quy tắc đi đường nào |
|---|---|---|
| Claude | đúng nguyên văn `đổi viền sang vàng` | `--append-system-prompt` |
| Codex | đúng nguyên văn `đổi viền sang vàng` | `-c developer_instructions=...` |
| Antigravity | template đầy đủ, cuối là `Yêu cầu chỉnh sửa của người dùng:` + chữ bạn gõ | nằm luôn trong tin nhắn (CLI không có tùy chọn riêng) |

Phần quy tắc được **soạn lại mỗi lượt**, có thêm:

```text
Phiên bản gốc cần chỉnh sửa: v1 (trong khien-go/).
Hãy đọc bản v1 (và script v1.* nếu có) làm nền để chỉnh sửa, rồi xuất ra bản mới v2.
```

Server tự tính hai số này:

- **Phiên bản gốc** = bản của lượt gần nhất có tạo ảnh. Tab `v1`/`v2` bạn đang xem bên Preview không ảnh hưởng.
- **Phiên bản mới** = số lớn nhất từng thấy trong `asset.json` và trong tên file `v<n>.*`, cộng 1.

### 3.3. Nối tiếp session hay mở mới

Server chỉ nhìn **lượt ngay trước**:

| Tình huống | Kết quả |
|---|---|
| Cùng provider, session còn dùng được | Nối tiếp (`--resume`, `resume`, `--conversation`) |
| Đổi provider (kể cả đổi rồi đổi về) | Session mới |
| Vừa Undo một phần của session đó | Session mới (`sessionClosed: true`) |
| CLI báo không còn session (nhận diện này chỉ viết cho Claude) | Tự chạy lại một lần với session mới |

Đổi model hoặc effort **không** làm mở session mới.

Khi mở session mới, AI chưa biết gì về trước đó, nên server kèm **tóm tắt tối đa 6 lượt thành công gần nhất** (chỉ lời yêu cầu và phiên bản tạo ra, không kèm câu trả lời của AI) vào phần quy tắc.

## 4. Cơ chế gửi: vì sao web làm được như extension

Extension trong editor và Studio đều là **lớp giao diện bọc quanh cùng một chương trình CLI**. Trình duyệt không nói chuyện với Claude; nó chỉ gọi server Node, và server chạy trên chính máy đã đăng nhập nên có quyền spawn CLI.

```text
Extension:  Giao diện editor ──► tiến trình extension ──► claude (native binary) ──► model
Studio:     Trình duyệt ──HTTP──► server.mjs ──spawn──► claude (cùng binary) ──► model
```

Studio còn ưu tiên đúng binary nằm trong thư mục extension. Thứ tự tìm: biến môi trường `STUDIO_*_BIN`, rồi CLI kèm extension (bản mới nhất), cuối cùng là `PATH`. Việc đăng nhập do CLI tự lo, server không đọc hay lưu token.

### Lệnh thực tế

Lượt chỉnh sửa bằng Claude:

```bash
claude -p --output-format stream-json --verbose --include-partial-messages \
  --permission-mode acceptEdits --allowedTools Read,Write,Edit \
  --add-dir ../docs --add-dir ../.agents \
  --append-system-prompt "<quy tắc của lượt>" \
  --model sonnet --effort low \
  --resume <sessionId> \
  -- "đổi viền sang vàng"
```

```bash
codex exec --json --sandbox workspace-write -c approval_policy="never" \
  -c developer_instructions="<quy tắc>" -m <model> -c model_reasoning_effort="low" \
  resume -- <sessionId> "đổi viền sang vàng"
```

```bash
agy --add-dir ../docs --add-dir ../.agents --model <model> --effort low \
  --conversation <sessionId> -p "<template đầy đủ>" --output-format stream-json
```

Với `code-canvas` và `hybrid`, Claude được thêm `Bash(python3 *),Bash(node *)`.

### Khác extension ở đâu

| | Extension Claude Code | Studio |
|---|---|---|
| Tiến trình | Chạy lâu dài, nhận nhiều tin nhắn qua stdin (`--input-format stream-json`) | Mỗi lượt một tiến trình, prompt nằm trong tham số, stdin đóng |
| Nhớ ngữ cảnh | Ngay trong tiến trình | Nhờ `--resume` |
| Hỏi quyền | Hỏi người dùng (`--permission-prompt-tool=stdio`) | Không hỏi; quyền định sẵn bằng tham số |
| Hiển thị | Cả các bước dùng công cụ | Chỉ phần chữ |

Cột extension lấy từ lệnh của các tiến trình đang chạy trên máy này (bản 2.1.358).

### Đường về: từ CLI tới màn hình

1. CLI in ra stdout, mỗi dòng một JSON.
2. `parseProviderLine` quy ba định dạng khác nhau về một bộ sự kiện: `session`, `model`, `delta`, `assistant_block`, `final`, `usage`, `error`, `session_missing`.
3. Server cộng dồn chữ vào `turn.assistantText` và phát qua **SSE** (kết nối HTTP một chiều giữ mở; trình duyệt dùng `EventSource`, server gửi `ping` mỗi 25 giây).

| Sự kiện SSE | Khi nào |
|---|---|
| `connected` | Mở hoặc nối lại kênh, gửi toàn bộ trạng thái |
| `turn_started` | Lượt bắt đầu |
| `turn_delta` | Thêm một đoạn chữ |
| `turn_text` | Thay toàn bộ phần chữ |
| `asset_updated` | File trong thư mục asset đổi, hoặc sửa thông số |
| `turn_completed` | CLI đã thoát, có kết quả cuối |
| `conversation_updated` | Sau Undo |

## 5. Sau khi gửi: AI làm gì, code làm gì

### AI làm gì

1. Đọc `docs/ai-workflow.md` (và skill trong `.agents/skills/` nếu là pixel art).
2. Đọc `<id>/asset.json` để lấy loại, style, method, size, mô tả.
3. Nếu là sửa: đọc bản gốc `v<n-1>` và script của nó.
4. Ghi `v<n>.svg`/`.png`; nếu sinh bằng script thì lưu `v<n>.py`/`.mjs` bên cạnh.
5. Trả lời ngắn bằng tiếng Việt, không nhắc file hay lệnh.

Đây là điều prompt **yêu cầu**. Thứ tự và cách làm cụ thể do model quyết định.

### Ai cập nhật cái gì

| Dữ liệu | Ai cập nhật |
|---|---|
| File ảnh, script | **AI** |
| Câu trả lời | **AI** viết, code thu lại |
| `status` (`running`, `done`, `error`, `aborted`) | **Code** |
| `producedVersion`, `versions` trong `asset.json` | **Code** |
| `sessionId`, `resolvedModel`, `usage`, `durationMs` | **Code** đọc từ output CLI |
| Số phiên bản tiếp theo | **Code** |

AI không báo "tôi làm xong". Code suy ra từ việc tiến trình thoát và có file mới hay không.

### Khi CLI thoát (`onExit`)

1. So danh sách file trước và sau (`reconcileNewVersion`). Có `v<n>` mới thì thêm vào `versions`. Nếu AI đã lỡ tự thêm vào `asset.json` thì code dùng luôn mục đó.
2. Quyết định trạng thái, theo thứ tự:

| Điều kiện | Trạng thái |
|---|---|
| Người dùng bấm Dừng | `aborted` |
| Không chạy được, hoặc (mã thoát khác 0 hay stream báo lỗi) **và** không có ảnh mới | `error` |
| Còn lại | `done` |

Vì vậy có ảnh mới thì lượt vẫn là `done` dù CLI báo lỗi. Ngược lại, AI chỉ trả lời (ví dụ từ chối yêu cầu ngoài phạm vi) cũng là `done`, không có phiên bản.

3. Ghi `conversation.json`, phát `turn_completed`, xóa cache hạn mức của provider.

Preview đổi sang bản mới **khi lượt kết thúc**, không phải ngay lúc AI ghi file, vì `asset.json` lúc đó mới được cập nhật.

Nếu server khởi động lại giữa chừng, lượt còn ghi `running` sẽ được chuyển thành `aborted` ở lần đọc kế tiếp.

## 6. Dừng, Undo, Xóa

- **Dừng**: gửi `SIGTERM` cho CLI, sau 2,5 giây chưa thoát thì `SIGKILL`. Ảnh đã kịp ghi vẫn được giữ.
- **Undo**: cắt các lượt sau mốc; file của các phiên bản đó bị xóa hẳn hoặc chuyển vào `assets/.trash/`. Session không còn lượt nào dùng thì bị xóa. Một asset chỉ Undo được khi không có lượt đang chạy.
- **Xóa asset**: dừng AI, chuyển cả thư mục vào `assets/.trash/`, xóa các session CLI của nó.

Mỗi asset chỉ chạy **một lượt tại một thời điểm** (gửi thêm sẽ nhận `409`); các asset khác nhau chạy song song được.

## 7. Cơ chế lấy usage

Có **hai loại số liệu**.

### 7.1. Token của từng lượt

Lấy từ dòng kết quả mà CLI in ra cuối lượt (Claude `result`, Codex `turn.completed`, Antigravity `result`), chuẩn hóa bằng `normalizeUsage`, lưu vào lượt và hiện dưới câu trả lời (in / out / cache).

### 7.2. Hạn mức gói (popup Usage)

Studio **hỏi thẳng CLI**, không gọi web của hãng và không tự cộng token. `GET /api/usage?provider=...` chạy một tiến trình CLI ngắn, riêng biệt:

| Provider | Cách hỏi |
|---|---|
| Claude | `claude -p --input-format stream-json ... --no-session-persistence`, gửi qua stdin `control_request` `initialize` rồi `get_usage`; song song chạy `claude auth status --json` để biết đã đăng nhập chưa |
| Codex | `codex app-server`, gọi JSON-RPC `initialize` rồi `account/rateLimits/read` |
| Antigravity | `agy usage --json` |

Không prompt nào được gửi cho model. Kết quả được đưa về dạng chung `{ signedIn, plan, limits: [{ label, percent, resetsAt }] }`, với `percent` là phần **đã dùng**.

- Kết quả hợp lệ được cache 60 giây; lỗi hoặc chưa đăng nhập thì không cache.
- Cache bị xóa sau mỗi lượt chạy. Nút "Làm mới" gửi `force=1`.
- Chỉ đọc khi mở popup, hoặc khi một lượt kết thúc lúc popup đang mở.
- Mỗi lần hỏi có giới hạn 15 giây.

Danh sách model và effort cũng lấy theo cách tương tự (`model-catalog.mjs`); CLI không trả lời thì dùng danh sách dự phòng trong file.

## 8. Giới hạn cần biết

- **Phạm vi của AI chủ yếu dựa vào lời nhắc.** `--allowedTools` là danh sách công cụ được tự duyệt, không phải hàng rào theo thư mục. Cả ba CLI chạy trong `assets/`, nên câu "chỉ đọc/ghi thư mục của asset" là quy tắc trong prompt, không được code cưỡng chế.
- **Server không có đăng nhập** và mặc định nghe `0.0.0.0:4173`: ai truy cập được cổng này đều có thể chạy AI bằng gói của bạn. Đặt `HOST=127.0.0.1` nếu chỉ dùng trên máy.
- `image-gen` phụ thuộc CLI có công cụ sinh ảnh hay không, xem [known-issues.md](known-issues.md).
