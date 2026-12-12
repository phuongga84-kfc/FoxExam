# Báo cáo QA FoxExam

Ngày 12/12/2026. Môi trường Windows, Vite, Express và MongoDB tạm trên localhost. Tài khoản và dữ liệu có tiền tố FOXTEST. Giáo viên, học sinh và mỗi khách có browser context riêng. Email xác minh và đặt lại mật khẩu đi qua hộp thư nội bộ trong bộ nhớ, giữ nguyên quy trình xác thực của ứng dụng.

## Kết quả

| Bộ kiểm thử | Tổng | PASS | FAIL | SKIPPED | BLOCKED |
|---|---:|---:|---:|---:|---:|
| Backend Node test | 12 | 12 | 0 | 0 | 0 |
| Playwright hồi quy Chromium | 11 | 11 | 0 | 0 | 0 |
| Playwright QA Chromium | 5 | 5 | 0 | 0 | 0 |
| Playwright QA Firefox, smoke UI | 2 | 2 | 0 | 0 | 0 |
| Playwright QA WebKit, smoke UI | 2 | 2 | 0 | 0 | 0 |
| Tổng lượt chạy theo bộ | 32 | 32 | 0 | 0 | 0 |

Tỷ lệ đạt 100% trên các ca đã chạy trong bảng. Một lượt chạy lại 2 ca Chromium đạt ở 6 độ rộng 1920, 1440, 1366, 768, 390 và 360 px, không cộng vào tổng để tránh đếm lặp. Firefox và WebKit sử dụng 4 độ rộng chính. Các ca Firefox và WebKit lặp lại 2 kịch bản UI. Các ca có nhiều assertion chỉ được tính một lần trên mỗi engine. [HTML hồi quy](../.local/audit-core-final-html/index.html) · [HTML QA](../.local/audit-final-html/index.html) · [Kiểm tra 6 độ rộng](../.local/audit-widths-html/index.html) · [Firefox](../.local/audit-firefox-final-html/index.html) · [WebKit](../.local/audit-webkit-final-html/index.html) · [Trace khách](metrics/anonymous-trace.zip)

## Vai trò và dữ liệu

- Giáo viên tạo và chỉnh sửa lớp, mở danh sách thành viên, soạn 6 đề, cấu hình điểm, quyền và thời gian, lưu nháp và xuất bản. Kịch bản thư viện kiểm tra thêm tạo thư mục, nhân bản, di chuyển, thùng rác và khôi phục. Giáo viên A đối chiếu trang kết quả, tổng quan và Excel. Giáo viên B bị từ chối khi mở đề riêng của A.
- Học sinh tạo tài khoản độc lập, vào lớp bằng mã, mở đề được giao, thay đổi đáp án, nộp, xem lịch sử và thi lại theo giới hạn. Kiểm tra ngắt mạng tạm khi làm, đồng bộ sau khi nối lại, tải lại và nộp nhấp đúp. Kiểm tra chặn đọc bài riêng của bạn cùng lớp và điều hướng khi vào khu vực giáo viên.
- Khách tạo 5 phiên, làm đề cho phép khách, nộp và xem kết quả khi được công bố. Kiểm tra đề yêu cầu đăng nhập, đề riêng, đề chưa mở, đề đã đóng, đề ẩn điểm và tự nộp khi hết giờ. Ca bị từ chối không tính là bài thi thành công.
- Xác thực kiểm tra cả hai vai trò, tài khoản trùng, email và mật khẩu không hợp lệ, mật khẩu sai, đăng xuất, bảo toàn phiên khi tải lại, xác minh, đổi và phục hồi mật khẩu. Backend kiểm tra hết hạn phiên và từ chối trường thay đổi vai trò.
- Ca chính `FOXTEST-d9dbf1ae` dùng 2 giáo viên, 5 học sinh, 5 khách, 3 lớp, 6 đề và **20 bài đã nộp**. Ba ca phụ độc lập cần một tài khoản riêng mỗi ca để kiểm tra đăng ký, thư viện và giao diện. Một tài khoản riêng được tạo khi thao tác bằng MCP. Đợt kiểm tra trước đó theo yêu cầu cũ đã đạt 30 bài và còn lưu bằng chứng, không tính vào 20 bài.

## Chấm điểm và đối soát

Đề chính dùng hai câu với trọng số 2 và 1, quy về thang 10. Giá trị kỳ vọng gồm 0, 3,33, 6,67 và 10. Bài toàn đúng, toàn sai, đúng một phần và bỏ trắng đều được so sánh theo điểm và số câu đúng, sai, bỏ trống. Backend và E2E gốc bổ sung câu nhiều đáp án, đúng/sai 4 ý, phân số tương đương, điểm từng phần, điểm trực tiếp và chấm tự luận. Luồng Gemini dùng bộ chấm giả lập của môi trường test, dịch vụ thật chưa được kiểm tra.

API, 20 dòng MongoDB và 20 dòng Excel khớp theo người làm, đề và điểm. Dashboard có 3 lớp, 5 học sinh, 6 đề, 20 lượt làm, 20 bài đã nộp, tỷ lệ 100% và điểm trung bình 3,8335 trên dữ liệu kiểm thử. Phân bố điểm, lịch lượt thi và lọc theo tên, lớp, đề đều có assertion. [Đối soát máy đọc được](metrics/final-journey-reconciliation.json) [Dashboard](screenshots/after/dashboard.png) · [Kết quả mobile](screenshots/after/student-result-mobile.png)

## Lỗi đã sửa

| Mức độ | Tái hiện | Nguyên nhân | Xác minh |
|---|---|---|---|
| P1 | Mở cấu hình đề tự do, muốn tắt quyền khách | Checkbox chỉ hiện khi quyền khách đang tắt, đổi loại đề còn tự bật quyền | Checkbox hai chiều giữ cấu hình xuyên qua thao tác lưu. Khách thấy yêu cầu đăng nhập. |
| P2 | Xóa bản sao vào thùng rác rồi mở Tổng quan | Truy vấn Tổng quan tính cả đề đã vào thùng rác | Dùng cùng phạm vi với danh mục. Cả KPI và danh sách gần đây đúng. |
| P2 | Bấm Đăng xuất trong menu | Lệnh điều hướng và route guard cùng phản ứng khi reset phiên | Đăng xuất về trang chủ. Mở lại trang riêng tư chuyển đến đăng nhập. |
| P2 | Kiểm tra nút tìm kiếm bằng axe | Tên truy cập khác nhãn và phím tắt hiển thị | Không còn cảnh báo trong 16 tổ hợp được kiểm tra lại. |
| P2 | Khách mở liên kết đề hẹn giờ hoặc đã đóng | Giao diện vẫn yêu cầu tên và chỉ báo lỗi sau khi gửi yêu cầu bắt đầu | Lịch xuất hiện ngay, nút bắt đầu không hiện khi đề ngoài thời gian. |
| P2 | Chạy Playwright sau khi dùng bộ khởi tạo mặc định | Cấu hình trỏ vào ví dụ và thiếu máy chủ FoxExam | Khôi phục bộ gốc, thêm bộ QA và HTML reporter. Ví dụ do công cụ khởi tạo được giữ riêng. |

[Quyền khách trước](screenshots/issues/permissions.png) · [Quyền khách sau](screenshots/after/permissions.png) · [Thùng rác trước](screenshots/issues/dashboard-trash.png) · [Sau](screenshots/after/dashboard-trash.png) · [Đề chưa mở](screenshots/after/guest-upcoming.png)

## Phạm vi và chạy lại

Backend kiểm tra quyền với tài khoản thử hợp lệ, xác nhận từ chối đọc dữ liệu riêng, trường điểm gửi kèm đáp án, thay đổi vai trò, hết lượt và đáp án đúng không xuất hiện trong JSON phòng kiểm tra. Phân quyền trên trình duyệt và logic backend đã có regression. Không đánh giá bảo mật chủ động ngoài các kiểm tra phòng vệ của ứng dụng.

Các mục chưa hoàn tất gồm SMTP thực, Gemini thật, screen reader thủ công, kiểm tra tải quy mô lớn, tất cả trạng thái động ở Firefox/WebKit và INP từ người dùng thực. Việc thu thập bằng chứng bảo mật theo phiên được giới hạn ở tóm tắt đã lọc. Các trace lưu trong báo cáo chỉ từ luồng khách chưa đăng nhập.

MongoDB tạm của các worker được đóng sau run. Máy chủ QA độc lập cũng được dừng sau khi lấy số liệu. Các ảnh và log giữ dữ liệu tổng hợp hoặc dữ liệu FOXTEST.

```powershell
npm ci
npx playwright install chromium firefox webkit
npm run typecheck
npm run test:all
$env:FOX_BROWSER_NAME = "firefox"
npm run test:qa -- layout.spec.ts public.spec.ts
$env:FOX_BROWSER_NAME = "webkit"
npm run test:qa -- layout.spec.ts public.spec.ts
Remove-Item Env:FOX_BROWSER_NAME
```
