# Ý tưởng: Quy trình tạo & chỉnh sửa asset 2D tương tác trực tiếp

> **Trạng thái:** Đã triển khai (xem kiến trúc thực tế tại [architecture.md](architecture.md) và [api.md](api.md)).

## 1. Bối cảnh & vấn đề hiện tại

Workflow hiện tại của **2D Asset Studio** vẫn còn rời rạc và khó kiểm soát:

1. Tạo yêu cầu trên giao diện localhost.
2. Copy prompt rồi chuyển sang công cụ AI khác để dán.
3. Chờ AI tạo xong, quay lại trình duyệt để xem kết quả.
4. Nếu chưa ưng ý: lại ghi chú, lại copy prompt, lại dán sang khung chat AI, lặp đi lặp lại.

Việc phải nhảy qua lại giữa nhiều cửa sổ khiến trải nghiệm thiếu liền mạch, khó theo dõi từng lần AI sửa gì, và khó quay lại trạng thái mong muốn khi chỉnh sửa đi lệch hướng.

---

## 2. Mục tiêu & phạm vi sử dụng

- **Mục tiêu chính:** Chuyển trải nghiệm sang một không gian làm việc liền mạch, trực quan — người dùng vừa trao đổi với AI trong khung hội thoại, vừa thấy trực tiếp asset đang được tạo/chỉnh sửa bên cạnh (tương tự trải nghiệm của các extension AI hiện nay trong VS Code như Claude Code, Codex, Antigravity).
- **Phạm vi sử dụng:** Chỉ dùng **cá nhân trên máy local** (một người dùng duy nhất).
- **Nguồn AI (Provider) mong muốn:**
  - **Claude**
  - **Codex**
  - **Antigravity**
  - Ưu tiên dùng được **gói đăng ký (subscription)** có sẵn của từng nền tảng (không chỉ giới hạn ở API Key).
  - Vẫn giữ tinh thần linh hoạt: dùng được bằng gói cá nhân trên máy local và có thể dùng thêm API Key khi cần (ví dụ khi muốn gọi trực tiếp hoặc dùng tạo ảnh raster).
  - Có thể giữ lại tùy chọn copy prompt thủ công làm phương án dự phòng khi hết hạn mức gói hoặc chưa sẵn sàng kết nối.

---

## 3. Ý tưởng trải nghiệm người dùng (Hành vi mong muốn)

### 3.1. Bắt đầu tạo asset mới
- Nút **“Yêu cầu mới”** được đổi tên thành **“Tạo asset”**.
- Khi bấm vào nút này, vẫn mở **hộp thông tin (box)** tương tự hiện tại để nhập tên asset, chọn loại, phong cách, cách tạo, kích thước và mô tả chi tiết.
- Nút **“Tạo & Copy prompt cho AI”** được đổi thành nút **“Tạo”**.

### 3.2. Không gian làm việc mới (tab chia đôi)
- Ngay sau khi bấm **“Tạo”**, giao diện chuyển sang một **tab/màn hình mới** chuyên cho asset đó, chia thành **2 khu vực song song**:
  - **Một bên là khung hội thoại (Conversation) với AI:** nơi người dùng xem quá trình AI phản hồi, thực hiện thay đổi, và tiếp tục nhắn yêu cầu chỉnh sửa theo ý muốn.
  - **Một bên là khu vực hiển thị kết quả (Preview):** hiển thị trực tiếp asset đang được tạo và cập nhật ngay khi AI hoàn thành thay đổi, kèm các tiện ích xem ảnh vốn có (đổi nền Caro/Tối/Sáng, bật chế độ Pixel, phóng to, chuyển qua lại giữa các phiên bản).
- Người dùng không còn phải tự copy-paste prompt hay chuyển qua lại giữa trình duyệt và cửa sổ chat bên ngoài.

### 3.3. Tương tác chỉnh sửa trực quan
- Khi muốn sửa chi tiết (đổi màu, góc nhìn, độ dày viền, bố cục, thêm/bớt chi tiết...), người dùng chỉ cần nhập thẳng yêu cầu vào khung hội thoại.
- Trong lúc AI xử lý, người dùng thấy rõ AI đang phản hồi và sửa đổi như thế nào.
- Ngay khi xong, kết quả mới hiện trực tiếp ở bên Preview để người dùng đánh giá ngay lập tức và tiếp tục tinh chỉnh nếu cần.

### 3.4. Lưu trữ đầy đủ theo phiên bản (`v1`, `v2`, ...)
- Mọi kết quả đều được **lưu tự động theo từng phiên bản**, không làm mất bản cũ:
  - Ấn nút **“Tạo”** lần đầu → tạo ra **v1**.
  - Người dùng nhắn chỉnh sửa lần 1 → tạo ra **v2**.
  - Người dùng nhắn chỉnh sửa lần 2 → tạo ra **v3**.
  - Cứ tiếp tục như vậy cho các lần sau.
- Mục đích chính là **lưu trữ an toàn** để người dùng luôn có thể xem lại, so sánh và giữ lại mọi bước tiến hóa của asset.

### 3.5. Nút Undo trong hội thoại
- Tương tự các công cụ AI trong VS Code hiện tại, khung hội thoại có nút **Undo** để quay về trạng thái cũ khi một yêu cầu chỉnh sửa đi sai hướng hoặc không ưng ý.
- Khi Undo:
  - Trạng thái hội thoại và kết quả đang xem quay về bước trước đó (ví dụ từ `v2` quay về `v1`).
  - Các phiên bản đã tạo trước đó vẫn được giữ lại để lưu trữ (không bị mất hẳn).
  - Lần người dùng nhắn chỉnh sửa tiếp theo sẽ tiếp tục phát triển từ phiên bản đang quay về (tạo phiên bản mới tiếp theo, không ghi đè bản cũ).

---

## 4. So sánh quy trình cũ và mới

| Khía cạnh | Quy trình hiện tại | Quy trình mới mong muốn |
|---|---|---|
| Nút bắt đầu | `+ Yêu cầu mới` | `Tạo asset` |
| Nút xác nhận trong box | `Tạo & Copy prompt cho AI` | `Tạo` |
| Nơi làm việc với AI | Ở cửa sổ AI bên ngoài | Ngay trong tab mới của Studio |
| Bố cục màn hình | Modal xem chi tiết sau khi AI làm xong | Chia đôi: Conversation ↔ Preview trực tiếp |
| Chỉnh sửa nhiều vòng | Ghi chú → Copy prompt → Dán lại → Quay lại xem | Nhắn tiếp ngay trong khung hội thoại |
| Theo dõi tiến trình | Chờ xong mới thấy kết quả cuối | Thấy trực tiếp AI đang làm gì và kết quả thay đổi ra sao |
| Quay lại bản cũ | Phải tự mô tả lại hoặc xóa ghi chú đang chờ | Nút `Undo` ngay trong conversation |
| Lưu trữ phiên bản | Lưu các file `v1`, `v2`... theo quy tắc dự án | Vẫn giữ trọn bộ `v1`, `v2`, `v3`... gắn liền với từng lượt hội thoại |
| Sử dụng gói AI | Tương tác thủ công qua cửa sổ chat của gói | Hỗ trợ dùng trực tiếp **gói đăng ký** (Claude, Codex, Antigravity) và cả API Key nếu cần |

---

## 5. Đối chiếu chi tiết với yêu cầu gốc

| Yêu cầu gốc từ người dùng | Phản ánh trong ý tưởng | Đánh giá khả thi |
|---|---|---|
| Đổi nút tạo yêu cầu sang **“Tạo asset”** | Mục 3.1: Đổi nhãn nút mở box tạo mới thành “Tạo asset”. | Hoàn toàn khả thi |
| Mở box như hiện tại, đổi **“Tạo & Copy prompt cho AI”** thành **“Tạo”** | Mục 3.1: Giữ nguyên trải nghiệm nhập thông tin và chọn cấu hình trong box, chỉ đổi nút xác nhận sang “Tạo”. | Hoàn toàn khả thi |
| Ấn “Tạo” thì vào tab mới: một bên conversation, một bên kết quả đang tạo | Mục 3.2 & 3.3: Chuyển sang không gian chia đôi để vừa chat chỉnh sửa vừa thấy trực quan AI sửa như thế nào. | Hoàn toàn khả thi |
| Có nút **Undo** ở conversation để quay lại cái cũ | Mục 3.5: Có thể lùi về bước hội thoại và bản asset cũ bất kỳ lúc nào mà vẫn giữ an toàn lịch sử. | Hoàn toàn khả thi |
| Lưu từng thay đổi theo version (`v1`, `v2`, ...) không bị mất | Mục 3.4: Mỗi lượt tạo/chỉnh sửa sinh một phiên bản riêng để lưu trữ và xem lại. | Hoàn toàn khả thi (phù hợp sẵn với tinh thần hiện tại của dự án) |
| Trải nghiệm tương tác trực quan như Claude Code, Codex, Antigravity trong VS Code | Mục 2 & 3: Gom hội thoại, tiến trình sửa và kết quả xem trước vào cùng một nơi. | Hoàn toàn khả thi |
| Dùng được cả **gói (subscription)** chứ không chỉ API Key | Mục 2: Ưu tiên dùng gói cá nhân cho **Claude**, **Codex** và **Antigravity** ngay trên máy local (và vẫn dùng được API Key nếu cần). | **Khả thi** cho nhu cầu dùng cá nhân trên máy local (lưu ý: không nên dùng gói cá nhân để dựng dịch vụ cho nhiều người dùng chung) |

### Ghi chú ngắn về giới hạn thực tế
- **Riêng tư & điều khoản sử dụng:** Vì bạn chỉ dùng cá nhân trên máy local nên hướng tận dụng gói đăng ký có sẵn là hợp lý. Nếu sau này có ý định chia sẻ thành web/app cho nhiều người dùng chung tài khoản thì sẽ cần chuyển sang API Key.
- **Loại asset tạo bằng code vs AI sinh ảnh:** Các provider trên phù hợp nhất cho asset tạo bằng code/vector/pixel; riêng nhánh sinh ảnh raster hoàn toàn bằng AI (`image-gen`) có thể cần bổ sung công cụ tạo ảnh chuyên biệt khi cần dùng.

---

## 6. Lợi ích mang lại

1. **Giảm thao tác lặp lại:** Loại bỏ hoàn toàn vòng lặp copy prompt → chuyển cửa sổ → dán → chờ → quay lại tải lại trang.
2. **Kiểm soát sáng tạo trực quan hơn:** Vừa trao đổi ý tưởng, vừa nhìn thấy thay đổi của asset ngay cạnh bên, dễ quyết định nên sửa gì tiếp theo.
3. **Thử nghiệm tự tin, không sợ hỏng bản đẹp:** Mọi phiên bản (`v1`, `v2`, `v3`...) đều được lưu lại đầy đủ; đi sai hướng chỉ cần bấm **Undo** để quay về bản cũ.
4. **Dễ đối chiếu lịch sử chỉnh sửa:** Mỗi phiên bản gắn liền với đoạn hội thoại đã tạo ra nó, về sau mở lại vẫn hiểu vì sao có bản đó.
5. **Tối ưu chi phí:** Tận dụng trực tiếp các gói AI đã đăng ký (Claude, Codex, Antigravity) thay vì bắt buộc trả thêm theo từng lượt API Key.
6. **Không bị bó buộc vào một AI duy nhất:** Có thể linh hoạt chọn giữa Claude, Codex và Antigravity tùy chất lượng kết quả hoặc hạn mức gói còn lại.
