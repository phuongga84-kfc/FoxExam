# Báo cáo hiệu năng FoxExam

Lighthouse 13.8.0 chạy ở chế độ di động mô phỏng, Chrome headless, trên trang chủ bản production build phục vụ từ localhost. Mỗi bản có một phép đo. Bản trước lấy từ build giao diện Lớp học trước đợt QA, bản sau từ build hoàn tất lúc QA. Các phép đo đơn lẻ trên cùng máy cho phép đối chiếu xu hướng và đầu mục, chưa đủ để quy biến động thời gian cho một thay đổi mã.

| Chỉ số | Trước | Sau | Mục tiêu |
|---|---:|---:|---:|
| Performance | 97 | 98 | ≥90 |
| Accessibility | 100 | 100 | ≥95 |
| Best Practices | 96 | 96 | ≥95 |
| SEO trang chủ | 83 | 92 | ≥90 |
| LCP | 0,8 s | 0,8 s | — |
| FCP | 0,8 s | 0,8 s | — |
| CLS | 0 | 0 | — |
| TBT | 210 ms | 170 ms | — |
| Tổng tài nguyên truyền tải | 222 KiB | 222 KiB | — |
| Phản hồi HTML trang chủ | 30 ms | 20 ms | — |

Meta description tiếng Việt giải quyết cảnh báo mô tả trang chủ. Không áp thang SEO trang chủ cho trang quản trị. [Lighthouse trước](metrics/lighthouse-before.json) · [Lighthouse sau](metrics/lighthouse-final.json)

Chrome DevTools trên Vite dev ghi nhận FCP khoảng 2.180 ms, 40 tài nguyên, một yêu cầu kiểm tra phiên 401 khi chưa đăng nhập. Yêu cầu 401 phù hợp với luồng kiểm tra cookie phiên, nhưng tạo thông báo lỗi mạng mặc định trong console. Con số Vite dev không dùng để so với Lighthouse build production.

Bản build sau có chunk vào ứng dụng khoảng 270,55 kB, gzip 83,39 kB. Cụm UI dùng chung khoảng 203,34 kB, gzip 69,52 kB. RichText và KaTeX nằm ở chunk tải theo route khoảng 265,98 kB, gzip 79,69 kB. Luồng đối soát 20 bài ghi 346 yêu cầu API hoàn tất, p50 khoảng 44 ms, p95 khoảng 429 ms và 0 lỗi JavaScript hoặc console ngoài thông báo HTTP đã phân loại. Độ trễ sẽ thay đổi theo máy, API và tải đồng thời. [Tóm tắt network](metrics/final-journey-network-summary.json)

Bộ trình duyệt chạy song song tối đa hai học sinh trong kịch bản chính, có thêm khách làm bài trong lúc khách khác đợi hết giờ. Chưa đo tải quy mô trường học, memory leak dài hạn hoặc INP từ dữ liệu thực. [Tóm tắt network và lỗi console, luồng 30 bài trước](metrics/qa-flow6-network-summary.json)
