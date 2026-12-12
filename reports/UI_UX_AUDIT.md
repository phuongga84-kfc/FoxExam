# UI/UX Audit FoxExam

Điểm là nhận định của lượt audit đối với phần có quan sát trên trình duyệt. Cột hiệu năng chỉ chấm khi có số đo phù hợp cho đúng route. Trang chủ đạt 98 Lighthouse Performance, tương ứng 10/10 theo mục tiêu tham khảo ≥90. Ký hiệu — là chưa chấm. Điểm tạm ghi theo mẫu số đã đánh giá. Không quy đổi thành thang 100 cho phần chưa đo. Axe tự động hỗ trợ đánh giá nhãn và tương phản nhưng không thay cho kiểm tra với trình đọc màn hình.

| Trang | Visual /20 | UX /20 | Chức năng /20 | Responsive /10 | A11y /10 | Hiệu năng /10 | Nhất quán /10 | Điểm đã đo | Nhận xét và ảnh |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Trang chủ | 17 | 17 | 19 | 10 | 9 | 10 | 9 | 91/100, Xuất sắc | Giới thiệu và mã đề dễ thấy. Trang dài trên điện thoại nên thao tác nhập mã cần nổi bật. [Ảnh](screenshots/after/home-390-light.png) |
| Đăng nhập | 16 | 18 | 19 | 10 | 9 | — | 9 | 81/90 | Form ngắn, có đường dẫn khôi phục. Lỗi sai thông tin được hiển thị. Chưa đánh giá trình đọc màn hình. [Ảnh](screenshots/after/login-390-light.png) |
| Đăng ký | 16 | 17 | 19 | 10 | 9 | — | 9 | 80/90 | Nhãn rõ và chọn vai trò trực tiếp. Hướng dẫn yêu cầu mật khẩu hiện khi có lỗi. [Ảnh](screenshots/after/register-390-light.png) |
| Quên mật khẩu | 15 | 17 | 19 | 10 | 9 | — | 9 | 79/90 | Luồng mã xác minh có hướng dẫn. Người dùng phải chuyển giữa hộp thư và form. [Ảnh](screenshots/after/forgot-password-390-light.png) |
| Xác minh email | 15 | 17 | 18 | 10 | 9 | — | 9 | 78/90 | Form mã ngắn, ngữ cảnh rõ khi vào từ tài khoản. Gửi và nhận qua Gmail/Outlook thật chưa đo. [Ảnh](screenshots/after/verify-email-390-light.png) |
| Tổng quan giáo viên | 18 | 18 | 19 | 10 | 9 | — | 10 | 84/90 | Thẻ KPI và thao tác nhanh có thứ tự rõ. Cần giải thích phạm vi và cách hiểu điểm trung bình. [Ảnh](screenshots/after/app-1366-light.png) |
| Quản lý lớp | 17 | 18 | 19 | 10 | 9 | — | 10 | 83/90 | Tạo lớp trong dialog, bộ lọc dễ thấy. Tìm kiếm hiện giới hạn theo trang. [Ảnh](screenshots/after/classes-390-dark.png) |
| Chi tiết lớp | 18 | 18 | 19 | 10 | 9 | — | 10 | 84/90 | Mã lớp và kết quả nổi bật. Các nút lưu trữ và đổi mã nên có nhóm thao tác phụ. [Ảnh](screenshots/after/class-320.png) |
| Thư viện đề | 17 | 16 | 19 | 9 | 9 | — | 10 | 80/90 | Thư mục và thùng rác rõ. Thanh thao tác hàng loạt xuất hiện sau khi chọn đề. [Ảnh](screenshots/after/exams-1366-light.png) |
| Trình tạo đề | 16 | 15 | 19 | 9 | 9 | — | 9 | 77/90 | Trình tự ba bước rõ. Cấu hình dài và một số tùy chọn nâng cao cần giải thích theo ngữ cảnh. [Ảnh](screenshots/after/exams-new-1366-light.png) |
| Trình chỉnh sửa và cấu hình đề | 16 | 15 | 19 | 9 | 9 | — | 9 | 77/90 | Dùng lại trình tạo. Chính sách khách giờ có thể bật và tắt trực tiếp. [Ảnh](screenshots/after/permissions.png) |
| Kết quả thi giáo viên | 17 | 17 | 19 | 8 | 9 | — | 9 | 79/90 | Excel dễ tìm. Bảng rộng cần cuộn trên mobile, lọc và sắp xếp có phạm vi khác nhau. [Ảnh](screenshots/after/results-1366-light.png) |
| Thống kê | 17 | 17 | 19 | 10 | 9 | — | 10 | 82/90 | Có phạm vi lớp hoặc đề, khác với thao tác nhanh của Tổng quan. Biểu đồ lượt thi vẫn lặp lại để giữ ngữ cảnh. [Ảnh](screenshots/after/statistics-1366-light.png) |
| Tài khoản | 17 | 17 | 19 | 10 | 9 | — | 9 | 81/90 | Cài đặt giao diện và xác minh tách rõ. Các khối form xếp dài trên mobile. [Ảnh](screenshots/after/account-390-dark.png) |
| Chấm tự luận | 16 | 16 | 18 | — | — | — | 9 | 59/70 | Danh sách phù hợp khi chưa có bài. Bộ E2E thao tác duyệt, chưa đo riêng phần chi tiết trên mỗi trình duyệt. [Ảnh](screenshots/after/essays-1366-light.png) |
| Trang vào đề bằng mã | 16 | 16 | 18 | 10 | 9 | — | 9 | 78/90 | Mã đề có hướng dẫn. Khách vào từ link được thấy giờ mở hoặc đóng trước khi nhập tên. [Ảnh](screenshots/after/join-390-light.png) |
| Hướng dẫn đề đã lên lịch | 16 | 18 | 19 | 9 | — | — | 9 | 71/80 | Trạng thái và lịch thi hiển thị ngay, tránh thử bắt đầu khi đề chưa mở. [Ảnh](screenshots/after/guest-upcoming.png) |
| Kết quả thí sinh | 17 | 17 | 19 | 9 | — | — | 9 | 71/80 | Điểm và số đúng, sai, bỏ trống nằm đầu trang. Đề ẩn điểm có trạng thái riêng. [Ảnh](screenshots/after/student-result-mobile.png) |
| Trang 404 | 13 | 15 | 18 | 10 | 9 | — | 8 | 73/90 | Có đường dẫn quay về. Màn hình ngắn và thiếu giải thích khi người dùng theo liên kết cũ. [Ảnh](screenshots/after/not-found-390-light.png) |
| Không gian học sinh, tham gia lớp, lịch sử | — | 17 | 19 | — | — | — | 9 | 45/50 | Đã vào lớp bằng mã và mở đề được giao. Học sinh quay lại lịch sử sau khi nộp. Chưa có bộ ảnh theo từng route. |
| Phòng thi và luyện tập | — | 17 | 19 | 9 | — | — | 9 | 54/60 | Có đồng hồ, đánh dấu và đồng bộ. Khôi phục khi tải lại đã được kiểm tra. Thông báo mất mạng còn phụ thuộc thao tác lưu. |
| Phân tích học tập, sổ tay và lỗi 403 | — | — | — | — | — | — | — | — | Đã nhận diện route và kiểm tra từ chối truy cập trong luồng vai trò. Chưa audit độc lập mọi biến thể màn hình. |

## Hành trình

- Giáo viên đi qua 8 mốc từ đăng ký, tạo lớp, tạo đề, chọn đối tượng, lưu, xuất bản, xem báo cáo đến xuất Excel. Ba bước của trình tạo phù hợp với khối lượng thông tin, nhưng cấu hình và xác nhận xuất bản làm chậm lần đầu. Ưu tiên P2 cho hướng dẫn theo ngữ cảnh và ghi rõ dữ liệu lọc theo trang.
- Học sinh đi qua 7 mốc từ đăng ký, nhập mã lớp, mở đề, làm bài, xác nhận nộp, xem điểm đến lịch sử. Cần chỉ rõ khi đang ngoại tuyến và phân biệt dữ liệu lưu trên thiết bị với dữ liệu đã đồng bộ. Ưu tiên P2.
- Khách đi qua 5 mốc từ mở link, đọc hướng dẫn, nhập tên, làm và nộp bài đến xem kết quả. Trước đây khách có thể nhập tên rồi mới nhận lý do đề chưa mở hoặc đã đóng. Giờ thời điểm được hiển thị trên trang tham gia. Ưu tiên P2 cho phần đã sửa.

## So sánh

- Axe phát hiện cảnh báo accessible name của nút tìm kiếm trên 16 tổ hợp route và kích thước trước khi sửa. Sau sửa, bộ axe của 8 route quản trị đạt trên desktop và mobile ở hai chế độ. Điểm A11y Tổng quan tăng từ 8/10 lên 9/10 trong phạm vi quan sát. [Trước](metrics/qa-first-accessibility.json) · [Sau](metrics/qa-second-accessibility.json)
- Quyền khách trong trình cấu hình cải thiện từ chức năng 16/20 lên 19/20 sau khi bật và tắt được bằng cùng một checkbox. [Trước](screenshots/issues/permissions.png) · [Sau](screenshots/after/permissions.png)
- Ảnh trước và sau của bố cục Tổng quan. [Trước](screenshots/before/app-1366-light.png) · [Sau](screenshots/after/app-1366-light.png)
