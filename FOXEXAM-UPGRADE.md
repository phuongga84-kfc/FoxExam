# FoxExam · Nâng cấp nền tảng luyện tập

## Kiến trúc

React và Vite dùng TanStack Query để lấy trạng thái máy chủ. PracticeRoom quản lý thao tác trên từng câu. Express kiểm tra quyền, Zod kiểm tra payload, Mongoose lưu tiến độ và ảnh chụp nội dung. Các tên Exam và Attempt tiếp tục định danh bộ câu hỏi và phiên trên đĩa. Ảnh, tư liệu, công thức, thứ tự phần, câu và lựa chọn thuộc ngữ cảnh của phiên đã bắt đầu.

- Giáo viên tạo nội dung qua `POST /api/exams`. Trình soạn và nhập Word chỉ tạo single, multiple, boolean và short. Cấu hình hiển thị đáp án, lịch mở đóng, giới hạn lượt và lựa chọn chế độ không thuộc hợp đồng ghi mới.
- `POST /api/exams/:id/start` kiểm tra quyền theo danh tính hoặc cookie khách và trả về phiên để tiếp tục. `GET /api/attempts/:id` trả tiến độ và dữ liệu hiển thị. Không dùng khóa chấm hay hàm băm đáp án phía trình duyệt.
- `POST /api/attempts/:id/practice` nhận index và action. check kèm answer, next sau khi kiểm tra, skip khi bỏ qua. Client gửi thêm sync với revision, id gồm 32 ký tự hex và review. Giữ nguyên id khi thử lại cùng thao tác. Khi gặp 409, lấy lại phiên và đối chiếu trạng thái trước khi gửi thao tác mới. Sync tùy chọn để tương thích client luyện tập cũ. MongoDB kiểm tra revision khi ghi và giữ lần trả lời đầu tiên.
- Qua câu cuối, API tổng kết điểm theo trọng số. `GET /api/attempts/:id/result` trả tổng kết. Ôn câu sai dùng cùng endpoint practice trên phiên đã hoàn thành. Không ghi đè điểm hay tính lại XP cho lần đầu. Không còn endpoint ghi hàng loạt answers, submit riêng hay duyệt tự luận.
- `GET /api/smart/profile` cung cấp tiến độ, phân tích, XP, gợi ý và lịch sử gần đây cho Tổng quan. Sổ tay và thử thách dùng chung dữ liệu học tập. Xếp hạng theo bộ qua `GET /api/exams/:id/leaderboard` phụ thuộc cấu hình người tạo. `DELETE /api/exams/:id` chuyển vào thùng rác, `POST /api/exams/:id/restore` khôi phục bản nháp.

## Tương thích

Không chạy migration. Không đổi collection. Chỉ tính phiên có settings.mode bằng practice trong thống kê luyện tập. Bộ cũ thuộc chế độ kiểm tra không nhận phiên mới. Với bộ chỉ gồm câu chấm tự động, giáo viên có thể sao chép thành bản nháp và kiểm tra lại trước khi phát hành. Bộ có tự luận không hỗ trợ sao chép tự động. Phiên kiểm tra chưa hoàn thành nằm nguyên trong dữ liệu, không có worker tự kết thúc hoặc chuyển điểm. Học sinh dùng `GET /api/attempts/history` và giáo viên dùng `GET /api/results?legacy=1` để tra cứu. Bài cũ giữ quyền xem điểm và đáp án theo bản chụp. Giữ nguyên ảnh, lịch sử chấp thuận, bài tự luận và nhận xét đã chốt.

Hai chỉ mục bổ sung cho phiên dùng (userId, settings.mode, status, updatedAt giảm dần) và (examId, settings.mode, status, score giảm dần). Kiểm tra danh sách index và tài nguyên trống trên bản sao trước triển khai. Nếu tắt autoIndex, tạo riêng các chỉ mục còn thiếu theo backend/src/models/index.ts. Không chạy syncIndexes, xóa chỉ mục cũ hay dọn ảnh dựa trên nội dung hiện tại.

## Trước khi phát hành

1. Xác minh đúng môi trường. Lưu phiên bản ứng dụng, cấu hình và bản sao nhất quán của MongoDB gồm dữ liệu ảnh. Thử phục hồi vào database cách ly, đối chiếu số phiên, điểm cũ, tham chiếu ảnh, lịch sử chấp thuận và quyền xem. Đây cũng là bước chạy thử nâng cấp.
2. Dùng checkout sạch với Node 24, `npm ci`, các lệnh kiểm thử trong README và `npm run build`. Tránh dùng lại dist cũ. Kiểm duyệt [văn bản 1.1](LEGAL_INTEGRATION.md). Gỡ cấu hình nhà cung cấp chấm tự luận khỏi kho secret triển khai và thu hồi khóa chuyên dụng khi đã xác minh không còn dịch vụ sử dụng.
3. Chuẩn bị backend/.env.production hoặc FOXEXAM_API_ENV_FILE cho Compose. Thiết lập MONGODB_URI, MONGODB_DATABASE, thông tin xác thực riêng, JWT_SECRET, WEB_ORIGIN HTTPS, SMTP_URL và MAIL_FROM. Không đưa bí mật vào biến VITE_. Giới hạn truy cập database theo máy chủ triển khai.
4. Tạm ngưng ghi, dừng tất cả replica và worker bản cũ. Phát hành đồng bộ API và web bằng `docker compose up -d --build` sau reverse proxy HTTPS. Xóa cache tài nguyên cũ. Kiểm tra `/api/health`, chấp thuận, quyền, nhập Word, ảnh, khách, đồng bộ hai tab, ôn câu sai, Excel và bài cũ trước khi mở lại. Kiểm tra giới hạn request và rate limit chung nếu dùng nhiều replica.
5. Theo dõi lỗi 409, 5xx, độ trễ profile, tài nguyên index và tốc độ ghi. Kiểm tra chỉ số trên dữ liệu thực đã được phép truy cập.

## Quay lui

Chặn ghi và chụp thêm bản sao sau nâng cấp. Giữ các phiên phát sinh và bản ghi chấp thuận mới. Quay lại cặp web/API tương thích đã kiểm thử trong môi trường cách ly. Vô hiệu hóa worker tự chốt và chấm cũ trước khi để phiên bản trước truy cập dữ liệu. Nếu chưa thể bảo đảm điều này, giữ chế độ bảo trì. Không cần đảo schema hay xóa index. Khi cần phục hồi dữ liệu, khôi phục sang database riêng và đối chiếu phần phát sinh trước khi chuyển đích. Không ghi đè database đang dùng.
