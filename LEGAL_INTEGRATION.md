# FoxExam · Văn bản pháp lý và chấp thuận

Bản kiểm tra cục bộ ngày 17/12/2026. Chưa triển khai lên production. Kết quả kỹ thuật không phải kết luận về tuân thủ pháp luật.

## Phạm vi đã triển khai

- Hai trang công khai `/privacy` và `/terms` dùng các bản Markdown riêng, chế độ sáng và tối của FoxExam, mục lục theo điều, nút in, tiêu đề và mô tả trang. Có liên kết ở chân trang, đăng nhập, đăng ký, khách dự thi và tài khoản. Mở văn bản từ biểu mẫu ở thẻ riêng để giữ nội dung đang nhập. Trang văn bản không đợi làm mới phiên đăng nhập.
- Đã đối chiếu văn bản nguồn với hai tệp người dùng cung cấp. Chỉ điền 20/12/2026 cho hai bản 1.0 và sửa bốn chỗ tên thành Nguyễn Phạm Quang Phương. Điều khoản có 25 điều, Chính sách có 18 điều. Giao diện chỉ dựng các cấu trúc Markdown dùng trong hai tệp, không chèn HTML thô. Với cú pháp mới cần kiểm tra lại bộ hiển thị.
- Đăng ký, bắt đầu lượt khách mới và xác nhận lại có ba ô độc lập, ban đầu bỏ trống. Người dùng tự xác nhận đủ 18 tuổi, đồng ý Điều khoản, đã đọc Chính sách và đồng ý xử lý dữ liệu cần thiết. Không lấy ngày sinh hay giấy tờ. Tự xác nhận không xác minh được tuổi thực tế.
- Tài khoản cũ có thể tiếp tục lượt đang làm từ màn hình xác nhận, lưu đáp án, dùng ảnh và nộp bài. Sau đó phải xác nhận trước khi xem kết quả và dùng các chức năng tài khoản. Khách tiếp tục lượt cũ bằng phiên đã ký. Không tự xác nhận cho người dùng cũ.
- Mục Quyền riêng tư hiển thị lịch sử và bốn lựa chọn mở ứng dụng email tới admin@foxlabs.id.vn để yêu cầu cung cấp, chỉnh sửa, xóa tài khoản hoặc rút lại đồng ý. Người dùng cần gửi email. Không có hàng đợi hỗ trợ tự động. Không xóa hay rút lại bằng một lần bấm.
- Đã bỏ đường gọi Gemini và gửi ảnh, tiến trình tự chấm, lệnh chạy lại AI và lựa chọn AI trong trình soạn đề. Bài mới cần giáo viên chấm. Trước khi server lắng nghe, các dòng đang xếp hàng, đang xử lý hoặc chấm AI thất bại chuyển về chờ giáo viên. Thao tác có thể chạy lại, cập nhật revision để tránh ghi đè. Điểm đã chốt, lịch sử chấm, đề gốc và đề xuất trước đây vẫn được giữ. Giáo viên vẫn có thể duyệt và sửa điểm theo quyền sẵn có.

## API và MongoDB

| Giao diện | Thay đổi |
|---|---|
| POST /api/auth/register | Bắt buộc có consent. Tạo tài khoản và ghi chấp thuận trong cùng tài liệu |
| POST /api/exams/:id/start | Khách cần guestName và consent cho lượt mới. Lượt đang làm được ưu tiên tiếp tục. Tài khoản thiếu chấp thuận không thể tạo lượt mới |
| GET /api/exams/code/:code và chi tiết đề | Có thêm canResume để hiển thị đúng biểu mẫu |
| Đăng nhập, refresh và GET /api/auth/me | Thêm consentRequired trong thông tin người dùng |
| GET /api/legal/history | Chỉ trả lịch sử của chính người dùng đăng nhập |
| GET /api/legal/ongoing | Chỉ lấy mã, tiêu đề và hạn của bài đang làm thuộc chính tài khoản |
| POST /api/legal/accept | Xác nhận có kiểm tra phía server, chống ghi lặp đồng thời |
| PATCH /api/essays/:id | Bỏ hành động retry AI, giữ duyệt và chốt điểm |

Mẫu trường gửi trong JSON khi đã chọn đủ ba ô

```json
{"consent":{"adult":true,"terms":true,"privacy":true,"termsVersion":"1.0","privacyVersion":"1.0"}}
```

Server từ chối cờ thiếu, sai kiểu hoặc sai phiên bản (400). Tài khoản thiếu chấp thuận nhận 428 với API bị giới hạn. API lịch sử, chấp thuận và lượt đang làm yêu cầu xác thực (401 khi thiếu). Giữ kiểm tra vai trò và chủ sở hữu hiện có.

- User.consents lưu các bản ghi và acceptedAt do máy chủ cấp, định danh bằng _id của User. Trường bị loại khỏi truy vấn mặc định. Cập nhật có điều kiện để không thêm trùng, không ghi đè bản cũ.
- GuestConsent dùng guestId từ cookie ký, chỉ mục duy nhất trên guestId, termsVersion và privacyVersion. Mỗi lượt mới vẫn cần thao tác xác nhận, lưu mốc đầu tiên của mỗi cặp phiên bản trong phiên khách. Không bổ sung IP, User-Agent hoặc dấu vân tay thiết bị.
- Quản lý hai chuỗi phiên bản trong `backend/src/legalVersions.ts`. Mỗi lần xuất bản, thêm tệp `frontend/src/legal/<loại>-<phiên bản>.md` và nối mục tương ứng trong revisions, ghi ngày đã duyệt và material. Không sửa hoặc xóa tệp cũ. Với material=true, bản cũ của văn bản đó không còn đủ để truy cập. Với sửa đổi nhỏ, chấp thuận từ lần thay đổi quan trọng gần nhất vẫn hợp lệ. Đường dẫn lịch sử dùng ?version=... Phát hành frontend và backend cùng lúc.
- Phiên bản cuối của mỗi danh sách được dùng ngay khi triển khai. Không có lịch tự bật theo ngày. Đảm bảo ngày trong Markdown và danh sách khớp nhau. Không chạy bản này trên production trước ngày đã duyệt.

## Đối chiếu hệ thống

| Chủ đề | Kết quả và giới hạn |
|---|---|
| Phiên và cookie | bcrypt, JWT truy cập 10 phút, refresh 30 ngày trong cookie HttpOnly, SameSite=Lax, Secure trên production. Xoay mã refresh, kiểm tra phiên và trạng thái tài khoản. Cookie fox_guest đã ký có hạn 365 ngày. Đổi trình duyệt hoặc xóa cookie có thể mất nhận diện |
| Trình duyệt | Local Storage có tên khách, bản nháp chưa đồng bộ, giao diện, âm lượng và tùy chọn. Session Storage giữ trạng thái luyện tập. Cần lưu ý khi dùng chung máy |
| Hồ sơ và dữ liệu học tập | Tên, email, vai trò, trạng thái xác minh, mật khẩu đã băm, lớp, đề, bài làm, ảnh và kết quả. Không thấy mã theo dõi quảng cáo trong luồng đã kiểm tra. Rate limiter có sử dụng IP tạm thời. Chưa xác minh log hạ tầng |
| Kết quả và bảng xếp hạng | Giáo viên sở hữu đề có quyền xem. Với người khác, kiểm tra cấu hình chia sẻ và hiển thị điểm cùng lượt đã nộp đủ điều kiện. Bảng trả tên, điểm, thời lượng và hạng. Rà soát quy trình thông báo cho người thi khi công bố tên |
| Excel | API dành cho giáo viên, lọc theo chủ sở hữu, gồm tên, đề, trạng thái, điểm và thời gian. Không tự thu hồi tệp ngoài hệ thống |
| Lưu trữ | Không thấy hạn xóa chung cho tài khoản và bài thi. Thùng rác và lưu trữ lớp không xóa toàn bộ lịch sử. Phiên có TTL. Cần quy trình xác minh, xử lý yêu cầu, xem xét thời hạn giữ hồ sơ chấp thuận và bản sao |
| Gemini | Điều 12 Điều khoản và Điều 6–7 Chính sách vẫn mô tả tích hợp Gemini, lựa chọn chấm tự động và bản miễn phí. Bản mã này chỉ chấm tự luận thủ công. Chưa sửa câu chữ đó. Cần chủ sở hữu quyết định nội dung trước khi công bố. Tham chiếu [điều khoản của Google](https://ai.google.dev/gemini-api/terms) khi xem xét thay đổi sau này |
| Hạ tầng | Chưa có bằng chứng vận hành xác nhận AWS, MongoDB Cloud, iNET, OxMail, lưu bản sao 30 ngày, vị trí xử lý dữ liệu, log proxy và quyền truy cập quản trị thực tế. Giữ nguyên nội dung như đã xác nhận |

## Hướng dẫn triển khai

1. Duyệt các khác biệt trên, xác nhận hộp thư tiếp nhận và quy trình xử lý yêu cầu. Kiểm tra thời hạn sao lưu, thử khôi phục, rà lại quyền quản trị, SMTP, HTTPS, CORS, log và nhà cung cấp. Không công bố trước 20/12/2026.
2. Kiểm tra trên staging tách biệt bằng dữ liệu giả. Dùng Node tương thích repo và npm ci ở thư mục gốc. Chạy npm run typecheck, npm test, npm run build -w backend và npm run build -w frontend. Builder frontend phải đọc được backend/src/legalVersions.ts. Giữ nguyên cấu hình API và các biến môi trường đã được duyệt. Cấu hình đường dẫn SPA về index.html cho /terms và /privacy.
3. Sao lưu và kiểm tra khả năng khôi phục trước chuyển đổi. Dừng toàn bộ worker chấm AI cũ, vô hiệu hóa quyền dùng khóa AI cũ. Kiểm tra tốc độ truy vấn chuyển hàng đợi trên staging. Triển khai đồng bộ backend và frontend, xóa cache bản frontend cũ. Không nhập chấp thuận hàng loạt. Server khởi tạo model và xử lý hàng đợi trước khi mở cổng.
4. Kiểm tra health, chỉ mục GuestConsent, số bài chờ và điểm đã chốt, trang pháp lý, phiên cũ, lưu và nộp bài, đăng ký, xem lịch sử. Theo dõi lỗi 400, 401, 428 và độ trễ. Khi cần quay lui, dùng bản đã tắt AI và có kiểm tra chấp thuận, giữ nhật ký mới, không chạy lại worker cũ hoặc khôi phục đè dữ liệu phát sinh.

## Công cụ

Git, Testing Agent cho API và giao diện, Chrome DevTools MCP và skill Chrome DevTools, Context7 cho tài liệu kỹ thuật chung, Playwright với Chrome, axe-core, Node test runner, Supertest, Mongoose, MongoMemoryServer 7.0.24, TypeScript, Vite, Prettier và Oxlint có sẵn. Không có MongoDB MCP hoặc Security Review Skill trong phiên này. Đã dùng schema, kiểm thử MongoDB tạm và rà soát mã thủ công. Không cài thêm dependency, không gửi mã nguồn hay dữ liệu người dùng tới công cụ tra cứu.

## Nghiệm thu

| Nhóm | Đạt | Lỗi | Bỏ qua |
|---|---:|---:|---:|
| Node test, Supertest và MongoDB tạm | 42 | 0 | 0 |
| Playwright, tính từng ca riêng biệt | 26 | 0 | 0 |
| Tổng số ca riêng biệt đã chạy | 68 | 0 | 0 |

- [Backend](.local/legal-retest.log) kiểm tra cả API cũ, đăng ký lỗi, phiên bản sai, quyền khách, tiếp tục lượt thi khi chưa chấp thuận, ghi trùng đồng thời, chấm tay và giữ điểm. Kiểm thử tài khoản cũ ở API dùng tài khoản thật trong database tạm.
- [Playwright lần 1](.local/preview5286.log) đạt 21/21. [Lần 2](.local/qa-summary.log) đạt 17/17, trong đó 12 ca trùng. Có 24 ca dùng trình duyệt và 2 ca xử lý văn bản. Các luồng gồm đăng ký, đăng nhập, hồ sơ, khách làm bài, mất mạng và làm lại, giáo viên tạo đề, menu cảm ứng hai vai trò, bài tự luận, Word, luyện tập và giao diện giáo viên. E2E giả lập riêng cờ refresh của tài khoản cũ, gửi POST thật vào API cục bộ. Không kiểm tra mọi tổ hợp của toàn bộ kho test, không gửi thư thật và không dùng dữ liệu production.
- Đợt phát triển ban đầu có lỗi thứ tự khởi tạo lazy, lần chạy khi nguồn còn đang thay đổi và timeout khởi động Vite. Đã sửa import, tách môi trường thử nghiệm và kiểm tra lại trên bản build kết nối API cục bộ. Các số trên là kết quả kiểm tra lại. Lần 2 sau khi bổ sung hướng xử lý cho đường dẫn lượt đã kết thúc và làm mới trạng thái tiếp tục đã cũ.
- [Kiểm tra TypeScript và build hai workspace](.local/recheck.log) đạt. Frontend xuất ra thư mục riêng .local/legal-production. Không sửa URL production. Bản chạy E2E chỉ ghi đè biến môi trường trong tiến trình thử nghiệm để dùng /api tại localhost. [Oxlint](.local/legal-lint.log) trên JS/TS thay đổi có mã thoát 0, không có lỗi, 4 cảnh báo tham số hoặc mẫu destructuring trong các kiểm thử cũ. Repo không có script lint riêng. Git diff --check đạt.
- So sánh trực tiếp bản build với nội dung Markdown sau khi bỏ cú pháp hiển thị và khoảng trắng, đủ nội dung hai trang. Kiểm tra in bằng nút với lệnh in giả lập, print media và xuất PDF thật trong Chrome. Không thử máy in vật lý. Mở riêng trang công khai không phát sinh yêu cầu API hoặc mạng bên ngoài. Chrome DevTools MCP xác nhận tiêu đề điều cuối qua liên kết sâu.

| Kích thước CSS | Hai trang không cuộn ngang | Nền sáng, tối và axe-core |
|---|---|---|
| 320 × 568 | Đạt | Đạt |
| 360 × 800 | Đạt | Không chạy axe |
| 390 × 844 | Đạt | Không chạy axe |
| 412 × 915 | Đạt | Không chạy axe |
| 768 × 1024 | Đạt | Không chạy axe |
| 1366 × 768 | Đạt | Đạt |
| 1920 × 1080 | Đạt | Không chạy axe |

Không phát hiện vi phạm trong các quy tắc axe-core đã chạy trên 8 tổ hợp trang, kích thước và chế độ màu. Đây là mô phỏng viewport Chrome, chưa thử trên thiết bị vật lý hay với trình đọc màn hình.

[Ảnh và PDF](.local/legal-shots/) · [Đăng ký](.local/legal-shots/register.png) · [Khách](.local/legal-shots/guest.png) · [Tài khoản](.local/legal-shots/account.png) · [Chính sách](.local/legal-shots/privacy.pdf) · [Điều khoản](.local/legal-shots/terms.pdf)

## Tệp thay đổi trong phần pháp lý

Các tệp Shell.tsx, styles.css và mobile-menu.spec.ts đã thay đổi từ phần sửa menu trước đó. Các bằng chứng trong .local chỉ có ở máy chạy thử, không đưa vào Git.

- [LEGAL_INTEGRATION.md](LEGAL_INTEGRATION.md)
- [backend/src/controllers/auth.ts](backend/src/controllers/auth.ts)
- [backend/src/controllers/catalog.ts](backend/src/controllers/catalog.ts)
- [backend/src/legalVersions.ts](backend/src/legalVersions.ts)
- [backend/src/middlewares/auth.ts](backend/src/middlewares/auth.ts)
- [backend/src/middlewares/legal.ts](backend/src/middlewares/legal.ts)
- [backend/src/models/index.ts](backend/src/models/index.ts)
- [backend/src/routes/index.ts](backend/src/routes/index.ts)
- [backend/src/server.ts](backend/src/server.ts)
- [backend/src/services/attempts.ts](backend/src/services/attempts.ts)
- [backend/src/services/auth.ts](backend/src/services/auth.ts)
- [backend/src/services/essays.ts](backend/src/services/essays.ts)
- [backend/src/services/gemini.ts](backend/src/services/gemini.ts)
- [backend/src/services/images.ts](backend/src/services/images.ts)
- [backend/src/utils/http.ts](backend/src/utils/http.ts)
- [backend/src/validators/domain.ts](backend/src/validators/domain.ts)
- [backend/test/attempt-order.test.ts](backend/test/attempt-order.test.ts)
- [backend/test/browser-server.ts](backend/test/browser-server.ts)
- [backend/test/consent.ts](backend/test/consent.ts)
- [backend/test/database.test.ts](backend/test/database.test.ts)
- [backend/test/essays.test.ts](backend/test/essays.test.ts)
- [backend/test/guest.test.ts](backend/test/guest.test.ts)
- [backend/test/legal.test.ts](backend/test/legal.test.ts)
- [backend/test/platform.test.ts](backend/test/platform.test.ts)
- [backend/test/session-expiry.test.ts](backend/test/session-expiry.test.ts)
- [e2e/attempt-ui.spec.ts](e2e/attempt-ui.spec.ts)
- [e2e/consent.ts](e2e/consent.ts)
- [e2e/essay-review.spec.ts](e2e/essay-review.spec.ts)
- [e2e/exam.spec.ts](e2e/exam.spec.ts)
- [e2e/guest-sections.spec.ts](e2e/guest-sections.spec.ts)
- [e2e/legal.spec.ts](e2e/legal.spec.ts)
- [e2e/profile.spec.ts](e2e/profile.spec.ts)
- [e2e/smart-learning.spec.ts](e2e/smart-learning.spec.ts)
- [e2e/smart-word.spec.ts](e2e/smart-word.spec.ts)
- [e2e/word-import.spec.ts](e2e/word-import.spec.ts)
- [e2e/word-practice.spec.ts](e2e/word-practice.spec.ts)
- [e2e/workspace.spec.ts](e2e/workspace.spec.ts)
- [frontend/src/components/ui.tsx](frontend/src/components/ui.tsx)
- [frontend/src/legal/Consent.tsx](frontend/src/legal/Consent.tsx)
- [frontend/src/legal/LegalPage.tsx](frontend/src/legal/LegalPage.tsx)
- [frontend/src/legal/legal.css](frontend/src/legal/legal.css)
- [frontend/src/legal/privacy-1.0.md](frontend/src/legal/privacy-1.0.md)
- [frontend/src/legal/terms-1.0.md](frontend/src/legal/terms-1.0.md)
- [frontend/src/main.tsx](frontend/src/main.tsx)
- [frontend/src/pages/Attempt.tsx](frontend/src/pages/Attempt.tsx)
- [frontend/src/pages/Editor.tsx](frontend/src/pages/Editor.tsx)
- [frontend/src/pages/Essays.tsx](frontend/src/pages/Essays.tsx)
- [frontend/src/pages/Profile.tsx](frontend/src/pages/Profile.tsx)
- [frontend/src/pages/Public.tsx](frontend/src/pages/Public.tsx)
- [frontend/src/services/api.ts](frontend/src/services/api.ts)
- [frontend/src/types.ts](frontend/src/types.ts)
- [tests/foxexam/auth.spec.ts](tests/foxexam/auth.spec.ts)
- [tests/foxexam/fixture.ts](tests/foxexam/fixture.ts)
- [tests/foxexam/journey.spec.ts](tests/foxexam/journey.spec.ts)
- [tests/practice/check.mjs](tests/practice/check.mjs)
- [tests/shuffle/mixed.spec.ts](tests/shuffle/mixed.spec.ts)
