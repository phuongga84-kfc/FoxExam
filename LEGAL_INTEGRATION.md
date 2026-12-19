# FoxExam · Lịch sử chấp thuận

Bản 1.0 trong frontend/src/legal được giữ nguyên làm bằng chứng về văn bản cũ. Bản 1.1 mô tả luồng luyện tập. Cả hai văn bản mới được đánh dấu material trong backend/src/legalVersions.ts nên tài khoản đã chấp thuận 1.0 cần xác nhận lại. Kiểm duyệt nội dung, ngày hiệu lực dự kiến 20/12/2026 và quy trình dành cho người học trước khi phát hành. Máy chủ chọn mục cuối trong danh sách ngay khi triển khai, không đợi đến ngày hiệu lực.

## API và MongoDB

| Giao diện | Thay đổi |
|---|---|
| POST /api/auth/register | Bắt buộc có consent. Tạo tài khoản và ghi chấp thuận trong cùng tài liệu |
| POST /api/exams/:id/start | Khách chỉ cần guestName khi bộ cho phép khách. Không tạo bản ghi chấp thuận cho khách. Giữ nguyên lịch sử cũ. Lượt đang làm được ưu tiên tiếp tục. Tài khoản thiếu chấp thuận không thể tạo lượt mới |
| GET /api/exams/code/:code và chi tiết bộ câu hỏi | Có thêm canResume để hiển thị đúng biểu mẫu |
| Đăng nhập, refresh và GET /api/auth/me | Thêm consentRequired trong thông tin người dùng |
| GET /api/legal/history | Chỉ trả lịch sử của chính người dùng đăng nhập |
| GET /api/legal/ongoing | Chỉ lấy mã, tiêu đề của phiên đang làm thuộc chính tài khoản |
| POST /api/legal/accept | Xác nhận có kiểm tra phía server, chống ghi lặp đồng thời |

Khi phát hành phiên bản mới, bổ sung tệp Markdown riêng và thêm mục vào revisions. Cập nhật fixture đăng ký, khách và đăng nhập. Kiểm tra tài khoản đã chấp thuận, tài khoản cần xác nhận và phiên đang thực hiện. Không sửa ngược các văn bản đã công bố hoặc xóa lịch sử chấp thuận khi quay lui.
