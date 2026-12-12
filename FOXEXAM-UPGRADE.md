# Bàn giao nâng cấp FoxExam

Ba luồng đã tích hợp vào ứng dụng hiện có gồm soạn đề với công thức và ảnh, chấm tự luận có giáo viên xác nhận, và lịch sử học tập cá nhân. Xem [README](README.md#công-thức-ảnh-và-chấm-tự-luận) để cấu hình backend, tra cứu endpoint và triển khai.

## Thay đổi dữ liệu

| Model | Nội dung |
| --- | --- |
| Exam | Thêm kiểu essay, cấu hình chấm, hướng dẫn, rubric, chủ đề và tư liệu phần. |
| ExamAttempt | Lưu cấu hình và câu hỏi theo bản sao lượt thi. Mở rộng đáp án văn bản, điểm khách quan, trạng thái từng câu tự luận, đề xuất AI, lịch sử xác nhận, mã đề, môn học và chỉ số các câu đã lưu hoặc đã ôn. |
| ExamImage | Collection mới lưu ảnh WebP dưới dạng BSON Binary, ID chủ sở hữu và phạm vi lượt thi/câu cho ảnh bài làm. |

Gemini chạy bằng SDK `@google/genai` trong backend. `sharp` kiểm tra và mã hóa lại ảnh. Web dùng `katex` cho công thức. Worker lấy việc trực tiếp từ MongoDB. Các tệp dữ liệu cũ không cần migration.

## Tệp thay đổi

| Tệp | Thao tác |
| --- | --- |
| [README.md](README.md) | Chỉnh sửa |
| [backend/.env.example](backend/.env.example) | Chỉnh sửa |
| [backend/.env.production.example](backend/.env.production.example) | Chỉnh sửa |
| [backend/package.json](backend/package.json) | Chỉnh sửa |
| [backend/src/app.ts](backend/src/app.ts) | Chỉnh sửa |
| [backend/src/controllers/learning.ts](backend/src/controllers/learning.ts) | Tạo mới |
| [backend/src/controllers/library.ts](backend/src/controllers/library.ts) | Chỉnh sửa |
| [backend/src/models/index.ts](backend/src/models/index.ts) | Chỉnh sửa |
| [backend/src/routes/index.ts](backend/src/routes/index.ts) | Chỉnh sửa |
| [backend/src/server.ts](backend/src/server.ts) | Chỉnh sửa |
| [backend/src/services/attempts.ts](backend/src/services/attempts.ts) | Chỉnh sửa |
| [backend/src/services/catalog.ts](backend/src/services/catalog.ts) | Chỉnh sửa |
| [backend/src/services/essays.ts](backend/src/services/essays.ts) | Tạo mới |
| [backend/src/services/gemini.ts](backend/src/services/gemini.ts) | Tạo mới |
| [backend/src/services/grading.ts](backend/src/services/grading.ts) | Chỉnh sửa |
| [backend/src/services/images.ts](backend/src/services/images.ts) | Tạo mới |
| [backend/src/services/statistics.ts](backend/src/services/statistics.ts) | Chỉnh sửa |
| [backend/src/validators/domain.ts](backend/src/validators/domain.ts) | Chỉnh sửa |
| [backend/test/browser-server.ts](backend/test/browser-server.ts) | Chỉnh sửa |
| [backend/test/essays.test.ts](backend/test/essays.test.ts) | Tạo mới |
| [deploy/nginx.conf](deploy/nginx.conf) | Chỉnh sửa |
| [e2e/essay-review.spec.ts](e2e/essay-review.spec.ts) | Tạo mới |
| [e2e/word-import.spec.ts](e2e/word-import.spec.ts) | Chỉnh sửa |
| [e2e/word-practice.spec.ts](e2e/word-practice.spec.ts) | Chỉnh sửa |
| [frontend/package.json](frontend/package.json) | Chỉnh sửa |
| [frontend/src/components/AnswerInput.tsx](frontend/src/components/AnswerInput.tsx) | Chỉnh sửa |
| [frontend/src/components/PaperCards.tsx](frontend/src/components/PaperCards.tsx) | Chỉnh sửa |
| [frontend/src/components/PracticeRoom.tsx](frontend/src/components/PracticeRoom.tsx) | Chỉnh sửa |
| [frontend/src/components/QuestionCards.tsx](frontend/src/components/QuestionCards.tsx) | Chỉnh sửa |
| [frontend/src/components/QuestionSheet.tsx](frontend/src/components/QuestionSheet.tsx) | Chỉnh sửa |
| [frontend/src/components/RichText.tsx](frontend/src/components/RichText.tsx) | Tạo mới |
| [frontend/src/components/questionText.ts](frontend/src/components/questionText.ts) | Chỉnh sửa |
| [frontend/src/components/sections.ts](frontend/src/components/sections.ts) | Chỉnh sửa |
| [frontend/src/layouts/Shell.tsx](frontend/src/layouts/Shell.tsx) | Chỉnh sửa |
| [frontend/src/main.tsx](frontend/src/main.tsx) | Chỉnh sửa |
| [frontend/src/pages/Account.tsx](frontend/src/pages/Account.tsx) | Chỉnh sửa |
| [frontend/src/pages/Attempt.tsx](frontend/src/pages/Attempt.tsx) | Chỉnh sửa |
| [frontend/src/pages/Editor.tsx](frontend/src/pages/Editor.tsx) | Chỉnh sửa |
| [frontend/src/pages/Essays.tsx](frontend/src/pages/Essays.tsx) | Tạo mới |
| [frontend/src/pages/Learning.tsx](frontend/src/pages/Learning.tsx) | Tạo mới |
| [frontend/src/styles.css](frontend/src/styles.css) | Chỉnh sửa |
| [frontend/src/types.ts](frontend/src/types.ts) | Chỉnh sửa |
| [package-lock.json](package-lock.json) | Chỉnh sửa |
| [playwright.config.ts](playwright.config.ts) | Chỉnh sửa |
| [FOXEXAM-UPGRADE.md](FOXEXAM-UPGRADE.md) | Báo cáo bàn giao |

## Phạm vi vận hành

Các đề tự luận dùng chế độ kiểm tra. Trong Cấu hình đề, chọn Giáo viên chấm hoặc Gemini chấm tự động. Đã kiểm thử tự chốt điểm bằng phản hồi Gemini giả lập, hai câu hoàn tất đồng thời và giáo viên chỉnh điểm sau khi Gemini chấm. Học sinh đăng nhập mới gửi được ảnh bài làm. Model Gemini và khóa là cấu hình của từng môi trường. Các ca tích hợp dùng MongoDB tạm và kết quả Gemini kiểm soát được. Tính chính xác của model với chữ viết tay thực tế cần được giáo viên đánh giá trên dữ liệu được phép sử dụng. Hệ thống hiện ghi thời gian cho lượt thi, chưa ghi thời gian từng câu. Ảnh đã bỏ khỏi bản nháp chưa có tác vụ thu hồi dung lượng.

## Kết quả kiểm thử

| Kiểm tra | Kết quả |
| --- | --- |
| Typecheck React và Express | Đạt |
| Build frontend và backend | Đạt |
| Unit và integration trên MongoDB tạm | 11/11 đạt |
| Playwright Chrome | 10/10 đạt |

Ca tích hợp đã kiểm tra quyền của hai giáo viên và hai học sinh, MIME ảnh không hợp lệ, quyền tải ảnh, tình huống thiếu khóa hoặc timeout giả lập, claim đồng thời, kết quả sai rubric, giới hạn điểm và cập nhật bằng revision cũ. Ca E2E mới kiểm tra giáo viên tạo công thức, tải ảnh, học sinh trả lời trên màn hình điện thoại và đính kèm ảnh, phóng to, nộp, duyệt điểm rồi xem lại trong lịch sử. Đã kiểm tra thêm việc tự cập nhật trang kết quả đang mở sau khi giáo viên xác nhận, quyền ẩn điểm và lời giải, chặn xem lại bài qua đường dẫn phòng thi khi đã nộp và loại rubric, đáp án tham khảo khỏi JSON kết quả của học sinh ngay cả khi công bố đáp án khách quan. Các ca nhập Word, thi khách và luyện tập cũ đã qua.

Chưa triển khai lên máy chủ production hoặc gọi Gemini bằng khóa thật. Khi cài dependencies, npm báo 14 cảnh báo (6 moderate, 4 high, 4 critical) trên toàn bộ cây package. Bước xác định riêng các dependency production qua npm audit --omit=dev bị cơ chế phê duyệt tự động từ chối vì gửi metadata dependency tới registry. Mức ảnh hưởng thực tế tới production chưa được xác minh.
