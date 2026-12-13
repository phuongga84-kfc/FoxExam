# FoxExam

Nền tảng thi trực tuyến tiếng Việt của FoxLabs. Giáo viên tổ chức thi theo lớp hoặc chia sẻ mã đề tự do. Học sinh và khách đủ điều kiện làm bài trên trình duyệt. Dashboard, biểu đồ và Excel đọc từ MongoDB.

## Chạy trên máy phát triển

Dùng Node.js 24 LTS hoặc mới hơn và npm. Tại thư mục FoxExam, chạy `npm.cmd ci` rồi `npm.cmd run setup`. Điền thông tin Atlas trong `backend/.env.development`. Nếu đã có `backend/.env`, lệnh setup dùng cấu hình đó để khởi tạo file dev và giữ các file môi trường đã tồn tại.

```dotenv
MONGODB_URI=mongodb+srv://<hostname-cluster>/?retryWrites=true&w=majority
MONGODB_USERNAME=
MONGODB_PASSWORD=
MONGODB_DATABASE=foxexam
```

Lấy hostname và các tùy chọn kết nối từ Atlas → Connect → Drivers. Với cấu hình bốn biến, bỏ phần thông tin đăng nhập và dấu @ trước hostname trong URI. Điền tên và mật khẩu của **database user** vào hai biến riêng. Dùng mật khẩu gốc, chưa percent-encode. Với mật khẩu chứa dấu # hoặc $, đặt giá trị trong nháy đơn trong file .env. Cấp quyền readWrite trên foxexam và thêm IP đi ra của máy chạy backend vào danh sách truy cập mạng của Atlas.

Chạy `npm.cmd run dev` và mở **http://localhost:5173**. Vite đọc `frontend/.env.development` để chuyển tiếp `/api` tới `DEV_API_PROXY`. Khởi động lại dev server sau khi đổi cấu hình. Để phát triển offline, có thể đặt MONGODB_URI=mongodb://127.0.0.1:27017, để trống username/password và chạy `npm.cmd run mongo:local` trước. Các bài kiểm thử vẫn dùng MongoDB tạm riêng.

Setup tạo khóa JWT ngẫu nhiên và giữ cấu hình hiện có. API mặc định tại cổng 4000. Vite proxy /api đến API. Chỉ đặt VITE_API_URL khi thay đổi địa chỉ API. WEB_ORIGIN phải trùng chính xác origin trình duyệt. SMTP_URL và MAIL_FROM dùng để gửi mã 6 chữ số và liên kết xác minh khi đăng ký, đổi email hoặc quên mật khẩu. Mã và liên kết có hiệu lực 30 phút, chỉ dùng một lần, và gửi lại sau ít nhất 60 giây. Tài khoản chưa xác minh vẫn đăng nhập và làm việc bình thường. Việc sửa hồ sơ và đổi mật khẩu trong phần Tài khoản yêu cầu email đã xác minh. Khôi phục mật khẩu xác minh quyền sở hữu email và thu hồi các phiên đăng nhập cũ.

## Kiến trúc và dữ liệu

| Collection | Trách nhiệm và chỉ mục |
| --- | --- |
| User | UUID, tên, email unique đã chuẩn hóa, mật khẩu bcrypt, role, trạng thái, phiên bản xác thực và yêu cầu xác minh email. |
| Session | Phiên của từng thiết bị, tokenHash unique, phiên bản người dùng, thời hạn và thời điểm thu hồi. TTL xóa phiên cũ. |
| Class | Giáo viên, danh sách ID học sinh, mã tham gia unique, trạng thái active / locked / archived. |
| Exam | Giáo viên, lớp được giao, mã đề unique, cửa sổ thi, điểm, cài đặt và câu hỏi nhúng. Trạng thái diễn ra và kết thúc tính từ đồng hồ máy chủ. |
| ExamAttempt | ID người dùng hoặc khách, lớp tại thời điểm thi, bản sao câu hỏi, thứ tự đã xáo, đáp án, revision, hạn nộp, điểm và thống kê. Khóa unique gồm đề, định danh và số thứ tự lượt. |

Frontend dùng React Router để điều hướng, Axios để gọi API, TanStack Query để giữ dữ liệu máy chủ và Zustand để quản lý phiên trong bộ nhớ. Form tài khoản dùng React Hook Form và Zod. Backend tách routes, controllers, services, models và validators. MongoDB cập nhật từng document có điều kiện cho thao tác tham gia lớp, giữ lượt thi, xoay token và chốt điểm.

## Các giai đoạn và điểm vào mã nguồn

| Giai đoạn | Chức năng | Tệp chính |
| --- | --- | --- |
| 1. Foundation | Đăng ký hai vai trò, đăng nhập, xoay refresh token, thu hồi phiên, hồ sơ, đổi mật khẩu và email có xác minh. | backend/src/services/auth.ts, controllers/auth.ts, middlewares/auth.ts, models/index.ts, frontend/src/services/api.ts, pages/Public.tsx, pages/Account.tsx |
| 2. Giáo viên | Dashboard, lớp, mã lớp, thành viên, lưu trữ, trình soạn đề nhiều lớp hoặc tự do, sao chép, xuất bản, xáo trộn và cài đặt công bố. | backend/src/services/catalog.ts, controllers/catalog.ts, frontend/src/pages/Catalog.tsx, Editor.tsx, Dashboard.tsx |
| 3. Học sinh | Tham gia lớp, kiểm tra điều kiện thi, định danh khách, đếm giờ, lưu tạm, đánh dấu, nộp bài, xem lại. | backend/src/services/attempts.ts, frontend/src/pages/Attempt.tsx |
| 4. Thống kê | Tổng hợp theo giáo viên, học sinh, lớp và đề. Điểm trung bình, tỷ lệ đạt, phân bố điểm chuẩn hóa, hoạt động theo ngày, lọc kết quả, xuất XLSX. | backend/src/services/statistics.ts, controllers/statistics.ts, frontend/src/pages/Dashboard.tsx, Account.tsx |
| 5. Hoàn thiện | Responsive, giao diện tối, skeleton, trạng thái trống/lỗi, thông báo, xác nhận, cấu hình triển khai và kiểm thử. | frontend/src/components/ui.tsx, layouts/Shell.tsx, styles.css, Dockerfile, compose.yaml, deploy/nginx.conf, backend/test/, e2e/ |

## Luồng nghiệp vụ

1. Giáo viên tạo lớp và gửi mã cho học sinh. Giáo viên soạn câu hỏi, chọn đáp án đúng, trọng số, lớp hoặc chế độ tự do rồi xuất bản.
2. Học sinh nhập mã lớp, mở đề hoặc truy cập /join/MÃ_ĐỀ. Server kiểm tra vai trò, thành viên, cửa sổ thi và số lần làm. Khách dùng cookie được ký. Giới hạn của khách áp dụng theo trình duyệt và có thể bị đặt lại khi xóa cookie. Dùng chế độ đăng nhập cho kỳ thi cần kiểm soát danh tính.
3. Server tạo bản sao đề cho lượt thi. API làm bài chỉ trả nội dung và lựa chọn. Trình duyệt lưu bản nháp tại máy khi chỉnh sửa và đồng bộ lên API. Mỗi lần ghi có revision để phát hiện hai tab sửa đồng thời.
4. Server chấm toàn bộ điểm câu khi tập đáp án khớp chính xác, quy đổi theo maxScore và làm tròn hai chữ số. Thời hạn là mốc sớm hơn giữa thời lượng và giờ đóng đề. Worker quét mỗi 15 giây và API cũng chốt bài quá hạn khi được truy cập. Sau hạn, chỉ đáp án đã tới máy chủ mới được chấm.
5. Học sinh xem kết quả theo quyền công bố của giáo viên tại thời điểm bắt đầu lượt thi. Giáo viên xem kết quả của đề mình sở hữu. Tỷ lệ hoàn thành bằng số lượt đã nộp chia tổng lượt đã bắt đầu. Điểm trung bình tổng thể là trung bình điểm thô; biểu đồ theo đề và phân bố dùng tỷ lệ trên điểm tối đa.

## API

Tiền tố chung /api. Danh sách nhận page và limit (1–100), trả items và total. Lỗi có trường message. Danh mục route đầy đủ nằm ở backend/src/routes/index.ts.

| Nhóm | Endpoint |
| --- | --- |
| Auth | POST /auth/register, /auth/login, /auth/refresh, /auth/logout. GET /auth/me. |
| Tài khoản | GET hoặc PATCH /users/profile. PATCH /users/change-password. POST /users/verify-email, /users/resend-verification và /users/confirm-email-change. Khôi phục mật khẩu qua POST /auth/forgot-password và /auth/reset-password. |
| Lớp | GET hoặc POST /classes. GET, PATCH hoặc DELETE /classes/:id. POST /classes/join, /classes/:id/leave, /classes/:id/rotate-code. GET /classes/:id/members. DELETE /classes/:id/members/:userId. |
| Đề | GET hoặc POST /exams. GET, PATCH hoặc DELETE /exams/:id. GET /exams/code/:code. POST /exams/:id/copy, /publish, /archive, /start (các hậu tố sau cùng đều thuộc /exams/:id). |
| Lượt thi | GET /attempts/:id. PATCH /attempts/:id/answers. POST /attempts/:id/submit. GET /attempts/:id/result. |
| Thống kê | GET /statistics/teacher, /statistics/student, /statistics/classes/:id, /statistics/exams/:id. GET /results và /results/export hỗ trợ examId, classId, studentId và search. |
| Sức khỏe | GET /health. |

DELETE lớp hoặc đề thực hiện lưu trữ để giữ lịch sử bài làm. Access token JWT sống 10 phút. Refresh token ngẫu nhiên 30 ngày nằm trong cookie HttpOnly, bật Secure khi production. Đổi mật khẩu hoặc xác minh email mới vô hiệu hóa phiên cũ.

## Build và kiểm thử

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
npm.cmd run test:e2e
```

Kiểm thử tích hợp khởi động MongoDB thật, tạo tài khoản riêng và dọn database sau mỗi lần chạy. Playwright khởi động frontend và API riêng trên 5191/4191, dùng Chrome cài trên máy. Đặt FOX_BROWSER=msedge để dùng Edge. Luồng trình duyệt kiểm tra tạo lớp, xuất bản đề, tham gia lớp trên viewport di động, đồng bộ, tải lại và xem điểm.

## Triển khai

`npm run build` dùng `frontend/.env.production`. Đổi `VITE_API_URL` trước khi build nếu API dùng địa chỉ riêng. Backend đọc `backend/.env.production` khi chạy `npm run start -w backend`. Các biến trong file frontend có tiền tố `VITE_` sẽ xuất hiện trong bản web.

Dockerfile có hai target api và web. Nginx phục vụ SPA, xử lý deep link và reverse proxy /api đến Express. Compose kết nối MongoDB Atlas qua backend/.env.production và chỉ bind cổng web vào loopback 8080.

Web build qua Docker mặc định gọi `/api` trên cùng origin để Nginx chuyển tiếp tới dịch vụ `api` của Compose. Nếu chủ động triển khai API ở tên miền khác, đặt `FOXEXAM_WEB_API_URL` thành URL API trước khi build web. Với frontend build ngoài Docker, dùng `VITE_API_URL`.

Khi trình soạn báo máy chủ từ chối kiểu `essay` hoặc trường `essayGrading`, kiểm tra `GET /api/health` trên đúng host của request lưu đề. Backend hỗ trợ tự luận trả `capabilities.essayQuestions: true`. Triển khai lại API từ bản có schema tự luận trước khi dùng trình soạn mới.

1. Chạy `npm run setup` để tạo `backend/.env.production` rồi điền cấu hình Atlas. Với cấu hình triển khai cũ, có thể trỏ `FOXEXAM_API_ENV_FILE` tới file env đang dùng cho Compose. Đặt JWT_SECRET ngẫu nhiên riêng, WEB_ORIGIN thành URL HTTPS công khai và cấu hình SMTP thật.
2. Điền bốn biến MongoDB Atlas như phần cấu hình phát triển, sử dụng database user của môi trường triển khai và IP đi ra của máy chủ.
3. Chạy `docker compose up -d --build`. Đặt reverse proxy HTTPS phía trước 127.0.0.1:8080. Cấu hình sao lưu trong Atlas.
4. Kiểm tra /api/health, đăng nhập và gửi email xác minh trên tên miền thực. Mỗi replica hiện có bộ đếm rate limit trong bộ nhớ riêng. Khi triển khai nhiều replica, dùng kho rate limit chung hoặc giới hạn bổ sung ở reverse proxy.

Trình soạn đề gồm ba bước: soạn câu hỏi, nhập thông tin đề và cấu hình giao bài. Trong vùng văn bản, mỗi câu bắt đầu bằng “Câu 1.”, mỗi lựa chọn nằm trên một dòng, ví dụ “*A. 4” và “B. 5”. Thêm dòng “Điểm: 2” để đặt trọng số hoặc “Lời giải: …” để nhập giải thích. Định dạng cũ dùng dòng trống giữa các câu vẫn được hỗ trợ. Quy trình gửi thư tới hộp thư thực và chạy container production cần hạ tầng SMTP, Docker Engine và HTTPS của môi trường triển khai.


## Chia phần, thư viện đề và xếp hạng

Trong trình soạn, thêm phần bằng nút **Thêm phần** hoặc nhập văn bản như sau.

```text
Phần I. Trắc nghiệm
Bộ: A
Câu 1. Chọn số chẵn
*A. Hai
B. Ba

Phần II. Vận dụng
Câu 1. Chọn hai số lẻ
*A. Một
*B. Năm
C. Sáu
```

Trường **Bộ đảo** cho phép hoán đổi các phần cùng bộ trong những vị trí của bộ đó. Máy chủ lưu thứ tự phần, câu và lựa chọn cho từng lượt thi. Cấu hình đánh số lại và ẩn tiêu đề được dùng cả khi làm bài lẫn xem kết quả.

Thư viện giáo viên tại `/app/exams` hỗ trợ thư mục một cấp. Xóa thư mục đưa các đề về gốc. Nhóm API `/api/folders` hỗ trợ tạo, đọc, đổi tên và xóa thư mục. `GET /api/library` nhận folder, search, page và limit. `POST /api/library/move` nhận ids và folderId (null để chuyển về gốc).

Khách gửi guestName khi bắt đầu làm đề tự do. Trình duyệt ghi nhớ tên sau khi bắt đầu thành công. Phiên khách xác định giới hạn lượt làm và phân biệt các khách cùng tên. Giáo viên mở bảng xếp hạng trong chi tiết đề. API `GET /api/exams/:id/leaderboard` phân trang theo điểm tốt nhất của mỗi người, thời gian làm và thời điểm nộp. Người đã nộp bài xem được bảng chia sẻ khi giáo viên bật chia sẻ và công bố điểm; các lượt đã thi với điểm ẩn chỉ hiển thị cho giáo viên.

## Nhập Word và chia điểm

Trong **Tạo đề thi**, chọn **Tạo đề từ Word** rồi kéo thả hoặc mở tài liệu (tối đa 10 MB). Máy chủ tự đọc DOCX, kể cả danh sách tự động, bảng, ảnh và một số công thức. DOC đời cũ cần bộ chuyển đổi cô lập. Xem lại các câu có cảnh báo, điền đáp án còn thiếu rồi nhập các câu đã chọn. Với dấu sao chỉ ý đúng, giáo viên vẫn cần chọn trạng thái cho từng ý chưa đánh dấu. Xem [kiến trúc](WORD_IMPORT_ARCHITECTURE.md) và [giới hạn](WORD_IMPORT_LIMITATIONS.md).

```text
Phần I. Số học
Câu 1. Chọn số chẵn
*A. 2
B. 3

Câu 2. Đánh giá các phát biểu
a) 1 là số lẻ [Đúng]
b) 2 là số lẻ [Sai]
c) 3 là số lẻ [Đúng]
d) 4 là số lẻ [Sai]

Câu 3. Một nửa bằng bao nhiêu?
Đáp án: 1/2 | một nửa
Lời giải: Chia một cho hai.
```

FoxExam cũng nhập được đề chia phần bằng `PHẦN I:` hoặc `PHẦN II.`, các lựa chọn đặt chung hàng có tab, và các ý Đúng/Sai đánh dấu `*a)` cho ý đúng. Hệ thống giữ các đoạn tư liệu và báo nếu số câu thực tế lệch lời hướng dẫn. Tải lên [đề ôn tập Lịch sử mẫu](examples/FoxExam-on-tap-lich-su.docx) để thử.

Trong **Cấu hình đề → Chia điểm**, chọn cộng điểm trực tiếp hoặc áp dụng preset THPT. Preset đặt câu lựa chọn 0,25 điểm, Đúng/Sai 1 điểm và trả lời ngắn 0,5 điểm. Đề có số câu ngắn khác 6 vẫn lưu được. Giáo viên chỉnh điểm theo phần, từng câu và tỷ lệ theo số ý đúng. Đề dùng trọng số tiếp tục quy đổi về thang điểm đã đặt.

**Luyện tập** chấm từng câu trên máy chủ qua `POST /api/attempts/:id/practice`. Điểm lấy từ lần kiểm tra đầu tiên. Khi bật luyện lại, người học mở lại các câu sai hoặc bỏ qua từ trang kết quả. Bảng xếp hạng chỉ tính lượt kiểm tra.

**Xóa đề** chuyển đề vào thùng rác qua `DELETE /api/exams/:id`. Giáo viên mở **Thùng rác** trong thư viện để khôi phục về bản nháp qua `POST /api/exams/:id/restore`. Các lượt đã bắt đầu tiếp tục dùng bản đề đã chốt.

## Công thức, ảnh và chấm tự luận

Trong thẻ câu hỏi, giáo viên có thể viết công thức giữa hai dấu `$` hoặc giữa hai cặp `$$`, dùng **Chèn công thức** để xem trước, rồi sửa hoặc xóa qua mục **Sửa công thức và hình ảnh**. Câu hỏi, lựa chọn, lời giải và tư liệu phần dùng chung cú pháp. Ảnh được tải vào API và mã hóa lại thành WebP, rồi lưu dưới dạng BSON Binary trong collection `examimages`. Đề và lượt thi giữ mã tham chiếu. Sao lưu collection ảnh cùng database FoxExam để giữ được hình trong các lượt thi cũ.

Chọn **Tự luận** trong chế độ kiểm tra. Nhập điểm, hướng dẫn, đáp án tham khảo, giới hạn ký tự và rubric. Tổng điểm tiêu chí phải khớp trọng số câu. Khi bật đính kèm, học sinh đã đăng nhập có thể thêm tối đa bốn ảnh mỗi câu. Khách có thể trả lời bằng văn bản. Đề luyện tập hiện chấm ngay từng câu nên chỉ nhận các dạng khách quan.

Ở bước **Cấu hình đề → Chấm tự luận**, chọn **Giáo viên chấm** (mặc định) hoặc **Gemini chấm tự động**. Lựa chọn áp dụng cho tất cả câu tự luận của những lượt bắt đầu sau khi lưu. Khi chọn Gemini, mỗi câu cần rubric hợp lệ. Sau khi chấm đủ các câu, hệ thống tự chốt tổng điểm và áp dụng quyền **Công bố điểm**. Giáo viên có thể xem lại bài ở bộ lọc **Đã xác nhận** và điều chỉnh điểm. Lịch sử ghi rõ các lần Gemini và giáo viên chấm.

API lưu lựa chọn trong `settings.essayGrading` với giá trị `teacher` hoặc `gemini`. Các đề cũ thiếu trường này dùng thiết lập từng câu và cần giáo viên duyệt đề xuất như trước.

Đặt các biến sau trong môi trường **backend** hoặc secret manager của máy triển khai.

| Biến | Cách dùng |
| --- | --- |
| GEMINI_API_KEY | Khóa Gemini do quản trị viên cấp cho backend. |
| GEMINI_MODEL | Tên model được tài khoản cấp quyền, hỗ trợ văn bản, hình ảnh và đầu ra JSON. |
| IMAGE_MAX_BYTES | Số byte tối đa của mỗi ảnh. Mặc định 5242880, nhận từ 1024 tới 12582912. |

Giữ cả hai biến Gemini trống nếu chỉ chấm thủ công. Với câu đã bật AI, worker ghi trạng thái thất bại do thiếu cấu hình và giáo viên vẫn duyệt được. Không đặt biến Gemini trong môi trường Vite.

**Chấm tự luận** trong sidebar giáo viên mở danh sách bài. Worker của mỗi tiến trình API lấy tối đa một câu tại một thời điểm, dùng MongoDB để giữ quyền xử lý trong 90 giây. Timeout yêu cầu Gemini là 30 giây. Worker thử tối đa ba lần mỗi đợt. Sau khi sửa cấu hình, giáo viên có thể bấm **Chấm AI lại** trên câu thất bại. Bản sao câu hỏi, rubric, bài làm và ảnh liên quan được gửi tới model khi giáo viên bật AI. Giáo viên có thể duyệt thủ công, dùng đề xuất hoặc sửa điểm. Chỉ sau khi tất cả câu tự luận được xác nhận, backend mới tính điểm tổng theo chế độ trực tiếp hoặc trọng số của lượt thi. Mỗi lần xác nhận lưu điểm, nhận xét, ID người chấm và thời gian.

**Lịch sử học tập**, **Phân tích học tập** và **Sổ tay câu sai** dùng dữ liệu tài khoản đang đăng nhập. Sổ tay lưu chỉ số câu trong lượt thi. Tỷ lệ đúng và sổ tay yêu cầu quyền xem lại và xem đáp án. Quyền công bố được lấy từ bản sao cài đặt đã chốt khi bắt đầu lượt. Xu hướng dùng tối đa 100 lượt đã công bố gần nhất. Gợi ý ôn tập dùng tối thiểu ba câu trong cùng chủ đề, ưu tiên ôn dưới 60% đúng và ghi nhận điểm mạnh từ 80%. Dữ liệu cũ thiếu chủ đề vẫn dùng cho lịch sử và thống kê tổng. FoxExam hiện chỉ lưu thời gian cho cả lượt thi.

| API dưới /api | Chức năng |
| --- | --- |
| POST /images, GET /images/:id | Tải lên PNG/JPEG/WebP bằng body nhị phân. Ảnh bài làm cần query attemptId và index. Khi đọc ảnh của người khác cần attemptId hợp lệ. |
| GET /essays, GET /essays/:id | Danh sách phân trang và chi tiết chấm theo quyền sở hữu đề. |
| PATCH /essays/:id | Gửi index, revision và action review, retry hoặc finalize. Khi finalize, gửi thêm score và feedback. |
| GET /attempts/history | Lọc theo search, classId, status, from, to và sort. Thời gian filter nhận ISO UTC, cận phải mở. |
| GET /attempts/:id/result | API chi tiết có sẵn, bổ sung trạng thái tự luận, điểm theo phần và nhận xét đã công bố. |
| GET /statistics/student/topics | Xu hướng, tần suất, số đề hoàn thành và tỷ lệ đúng theo chủ đề/dạng câu. Các chỉ số tổng tiếp tục dùng /statistics/student. |
| GET /bookmarks, POST /bookmarks/:id | Phân trang sổ tay hoặc lưu câu theo ID lượt thi và index trong body. |
| PATCH hoặc DELETE /bookmarks/:id/:index | Đánh dấu đã ôn qua trường reviewed hoặc xóa khỏi sổ tay tài khoản hiện tại. |

Quy trình chạy dev và Docker dùng các lệnh ở đầu README. Khi nâng cấp, chạy lại `npm ci`, build lại cả web và API, rồi khởi động lại API để nhận biến mới. Thay đổi model là bổ sung trường tùy chọn. Không có bước cập nhật hàng loạt dữ liệu. Lệnh production vẫn là `docker compose up -d --build`. Khi dùng proxy ngoài Compose, cấu hình giới hạn request đủ lớn cho đường dẫn tải ảnh và lưu đáp án. Ảnh tải lên chưa gắn hoặc đã bỏ khỏi bản nháp vẫn chiếm dung lượng. Chỉ xóa vật lý sau khi kiểm tra tham chiếu từ cả đề và bản sao lượt thi.

Bộ test backend dùng MongoDB tạm và bộ đánh giá được tiêm vào worker cho các tình huống Gemini thành công hoặc lỗi. Luồng E2E tự luận chạy với Chrome, tài khoản thử riêng và API cục bộ. Có thể đổi cổng API E2E bằng FOX_E2E_API_PORT nếu cổng mặc định đang dùng.
