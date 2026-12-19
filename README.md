# FoxExam · FoxLabs

FoxExam giúp học sinh luyện theo bộ câu hỏi, nhận giải thích sau từng câu và ôn lại lỗi sai. Giáo viên soạn hoặc nhập nội dung, giao cho lớp, chia sẻ qua mã hoặc liên kết và theo dõi tiến độ.

## Phát triển cục bộ

Dùng Node.js 24 LTS và npm. Chạy `npm ci` và `npm run setup`. Trên PowerShell có thể dùng `npm.cmd`. Setup giữ các file đã có và có thể lấy giá trị từ `backend/.env`. **Kiểm tra đích kết nối trước khi chạy API**. Chỉ dùng cơ sở dữ liệu development riêng. Ví dụ trong `backend/.env.development`

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DATABASE=foxexam_dev
MONGODB_USERNAME=
MONGODB_PASSWORD=
WEB_ORIGIN=http://localhost:5173
```

Chạy `npm run mongo:local` nếu cần MongoDB cục bộ rồi `npm run dev` trong terminal khác. Mở http://localhost:5173. Vite dùng DEV_API_PROXY trong frontend/.env.development. Khởi động lại sau khi đổi env.

Setup tạo khóa JWT ngẫu nhiên và giữ cấu hình hiện có. API mặc định tại cổng 4000. Vite proxy /api đến API. Chỉ đặt VITE_API_URL khi thay đổi địa chỉ API. WEB_ORIGIN phải trùng chính xác origin trình duyệt. SMTP_URL và MAIL_FROM dùng để gửi mã 6 chữ số và liên kết xác minh khi đăng ký, đổi email hoặc quên mật khẩu. Mã và liên kết có hiệu lực 30 phút, chỉ dùng một lần, và gửi lại sau ít nhất 60 giây. Tài khoản chưa xác minh vẫn đăng nhập và làm việc bình thường. Việc sửa hồ sơ và đổi mật khẩu trong phần Tài khoản yêu cầu email đã xác minh. Khôi phục mật khẩu xác minh quyền sở hữu email và thu hồi các phiên đăng nhập cũ.

## Luyện tập

Học sinh vào Tổng quan tại `/app` để tiếp tục phiên dở, xem tiến độ, độ chính xác, xu hướng, chủ đề, sổ tay và hoạt động gần đây. Liên kết cũ `/app/smart` chuyển về Tổng quan. Khách dùng mã hoặc liên kết khi chủ bộ cho phép, chỉ cần nhập tên hiển thị và giữ cookie để tiếp tục. Không có bước xác nhận tuổi, điều khoản hay quyền riêng tư khi làm bài với tư cách khách. Quy trình chấp thuận của tài khoản không thay đổi.

Mỗi phiên có bản chụp nội dung và thứ tự riêng. Chọn hoặc nhập câu trả lời rồi bấm kiểm tra để nhận phản hồi từ máy chủ. Mất mạng thì kết nối lại trước khi kiểm tra. Lần kiểm tra đầu quyết định điểm. Có thể bỏ qua và ôn lại sau khi hoàn thành nếu được bật. Thời gian chỉ là chỉ số học tập. Giáo viên có thể bật bảng xếp hạng theo bộ.

## Soạn nội dung

Hỗ trợ một đáp án, nhiều đáp án, đúng/sai và trả lời ngắn có đáp án xác định. Dùng thẻ câu hỏi hoặc nhập văn bản, ảnh và công thức. Khi nhập Word, ưu tiên DOCX tối đa 10 MB. Xem trước cảnh báo, kiểm tra tư liệu, thứ tự, đáp án và công thức trước khi lưu. Câu tự luận bị loại khỏi luồng nhập. DOC cũ cần bộ chuyển đổi cô lập.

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

Có thể chia phần, đặt trọng số, cấu hình xáo trộn, lưu bản nháp và giao nội dung cho lớp. Thùng rác cho phép khôi phục về bản nháp. Việc sửa nội dung không ghi lại các bản chụp đã tạo.

## Kiểm thử

```sh
npm run typecheck
npm run build
npm test
npm run test:e2e
npm run test:qa
```

Test API và Playwright dùng MongoDB tạm. Cần binary MongoDB, trình duyệt và FFmpeg của Playwright. Windows mặc định dùng Chrome. Có thể đặt FOX_BROWSER=chromium nếu dùng Chromium của Playwright. FOX_E2E_API_PORT và FOX_E2E_WEB_PORT mặc định là 4191 và 5191. Dùng cặp cổng trống.

## Triển khai

`npm run build` dùng `frontend/.env.production`. Đổi `VITE_API_URL` trước khi build nếu API dùng địa chỉ riêng. Backend đọc `backend/.env.production` khi chạy `npm run start -w backend`. Các biến trong file frontend có tiền tố `VITE_` sẽ xuất hiện trong bản web.

Dockerfile có hai target api và web. Nginx phục vụ SPA, xử lý deep link và reverse proxy /api đến Express. Compose kết nối MongoDB Atlas qua backend/.env.production và chỉ bind cổng web vào loopback 8080.

### IP người dùng và giới hạn tần suất

Khi chạy API trực tiếp, để TRUSTED_PROXY chưa đặt. Compose không công khai cổng API và chỉ dùng mạng nội bộ cho web và API. Nginx ghi đè X-Forwarded-For bằng địa chỉ người dùng mà nó xác định. Nếu chạy sau một proxy TLS khác, đặt FOX_TRUSTED_INGRESS trong môi trường Compose thành IP của proxy đó theo góc nhìn của container web. Proxy ngoài phải đặt lại X-Forwarded-For theo IP kết nối thật. Mặc định chỉ tin 127.0.0.1. Không tin toàn Internet hoặc cho phép truy cập trực tiếp vào cổng của proxy nội bộ từ bên ngoài. Nếu thay đổi mạng Compose, giới hạn TRUSTED_PROXY theo IP hoặc CIDR tin cậy thực tế.

Trước phát hành, xác nhận hai máy khác mạng được tính riêng qua toàn bộ chuỗi proxy. Mỗi thao tác xác thực có giới hạn 160 yêu cầu trong 15 phút cho mỗi IP và 40 cho mỗi cặp IP và email hợp lệ. Khi không có email, hạn mức 40 dùng chung theo IP cho thao tác đó. Tên miền và tài khoản người dùng thật không cần thiết cho kiểm thử này.

Web build qua Docker mặc định gọi `/api` trên cùng origin để Nginx chuyển tiếp tới dịch vụ `api` của Compose. Nếu chủ động triển khai API ở tên miền khác, đặt `FOXEXAM_WEB_API_URL` thành URL API trước khi build web. Với frontend build ngoài Docker, dùng `VITE_API_URL`.

Xem [kiến trúc, hợp đồng API và quy trình nâng cấp](FOXEXAM-UPGRADE.md) và [phiên bản chấp thuận](LEGAL_INTEGRATION.md). Các báo cáo QA cũ mô tả phiên bản tại thời điểm đo.
