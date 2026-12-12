# Lộ trình cải tiến FoxExam

| Thứ tự | Nhóm | Đề xuất | Người hưởng lợi và giá trị | Phụ thuộc | Độ phức tạp và chi phí |
|---|---|---|---|---|---|
| 1 | Must Have, P2 | Hiển thị riêng trạng thái ngoại tuyến, đang lưu, đã lưu trên máy và đã đồng bộ ở phòng thi | Thí sinh biết nên chờ hay có thể nộp. Giảm lo lắng khi mạng chập chờn. | Frontend, kiểm tra chính sách khi hết giờ với backend | Vừa, thấp đến vừa |
| 2 | Should Have, P2 | Lọc và sắp xếp toàn bộ tập dữ liệu phía máy chủ | Giáo viên tìm lớp, đề và điểm xuyên qua phân trang. | API và giao diện, kiểm tra index | Vừa, vừa |
| 3 | Should Have, P2 | Hiển thị lớp trên mỗi dòng kết quả và ngày của lượt thi | Giảm phải đối chiếu thủ công khi một đề giao nhiều lớp. | API, quy tắc trình bày khi một lượt thuộc nhiều lớp | Vừa, vừa |
| 4 | Should Have, P2 | Hướng dẫn ngắn trong trình tạo đề và xem trước trải nghiệm thí sinh | Giáo viên mới phân biệt bản nháp, xuất bản, lịch mở và quyền khách. | Frontend cho hướng dẫn, API nếu cần chế độ xem trước riêng | Vừa, vừa |
| 5 | Could Have, P3 | Ưu tiên thông tin chính của bảng điểm trên mobile | Điểm, tên và trạng thái có thể đọc mà ít cuộn ngang. | Frontend | Nhỏ, thấp |
| 6 | Future Development, P2 | Đo lưu lượng thực và kiểm tra tải trên staging có hạn mức riêng | Định lượng LCP, CLS và INP thực, xác định giới hạn lớp thi đồng thời. | Hạ tầng quan sát và staging, quyết định dữ liệu được thu | Lớn, cao |
| 7 | Future Development, P2 | Quy trình mời học sinh theo danh sách | Giáo viên có lựa chọn ngoài chia sẻ mã lớp. | Email, quyền, cơ chế thu hồi và frontend | Lớn, cao |

Các thay đổi lớn trong bảng cần thẩm định sản phẩm trước khi triển khai. Cổng QA hiện tại dùng các công cụ CI sẵn có và cơ sở dữ liệu tạm.
