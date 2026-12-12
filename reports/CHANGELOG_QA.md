# Thay đổi trong đợt QA

| File | Thay đổi |
|---|---|
| frontend/src/layouts/Shell.tsx | Điều hướng đăng xuất qua route guard và sửa tên truy cập của nút tìm kiếm. |
| frontend/src/pages/Editor.tsx | Hiện checkbox khách ở cả hai trạng thái và bỏ thao tác tự bật khi đổi loại đề. |
| frontend/src/pages/Public.tsx | Hiện lịch mở hoặc đóng trước khi khách nhập tên. |
| frontend/src/styles.css | Kiểu hiển thị trạng thái lịch thi. |
| frontend/index.html | Meta description tiếng Việt cho trang chủ. |
| backend/src/services/statistics.ts | Đồng nhất phạm vi danh sách đề với danh mục đang dùng, bỏ đề trong thùng rác. |
| backend/test/browser-server.ts | Hộp thư IPC của test và bản tổng hợp dữ liệu để đối soát. |
| backend/test/platform.test.ts, backend/test/session-expiry.test.ts | Hồi quy nộp lặp, từ chối thay điểm, vai trò và phiên hết hạn. |
| tests/foxexam/*.ts | Fixture, xác thực, đa vai trò, responsive, axe và thư viện. |
| playwright.config.ts, playwright.qa.config.ts | Khôi phục cấu hình FoxExam, chọn engine, HTML report, ảnh và video khi lỗi. Trace bật ở luồng công khai không điền thông tin đăng nhập. |
| package.json, package-lock.json | Thêm axe-core ở devDependencies và script test:qa, test:all. |
| .github/workflows/playwright.yml | Chạy kiểm thử FoxExam trong CI. |
| reports/ | Báo cáo, ảnh, trace khách và số đo tổng hợp. |

Giữ kiểm thử theo Node test runner của dự án. Lighthouse chạy qua npx phiên bản 13.8.0 và không là dependency của ứng dụng. Hộp thư kiểm thử nội bộ thay Mailpit. Dự án hiện không dùng shadcn/ui nên không đưa thêm component hoặc dependency. Công cụ 21st.dev Magic không tham gia lượt audit.

TypeScript, build backend và build frontend đều đạt. Build frontend dùng thư mục đầu ra riêng `.local/audit-final-build`. Dự án chưa khai báo lệnh lint. Kết quả kiểm thử và phần chưa đánh giá nằm trong [báo cáo QA](QA_TEST_REPORT.md).
