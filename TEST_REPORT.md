# FoxExam · Kiểm thử nền tảng luyện tập ngày 17/12/2026

Trước thay đổi tại 41e484a, typecheck và build thành công, 42/42 test backend qua. Lần Playwright ban đầu gặp lỗi môi trường Chrome/FFmpeg và treo khi kết thúc. Không có số liệu E2E ban đầu đủ tin cậy để so sánh.

| Kiểm tra | Kết quả |
| --- | --- |
| npm run typecheck | Qua cả hai workspace |
| npm run build | Qua cả hai workspace |
| npm test | 40/40 |
| npm run test:e2e | 40/40 trong 6,7 phút |
| npm run test:qa | 5/5 trong 2,8 phút |
| tsx --test backend/test/history.test.ts tests/practice/actions.test.ts | 4/4, bao gồm hai ca cũng thuộc bộ backend |

Dùng Chrome trên Windows, API loopback và MongoDB tạm. Suite E2E chạy một worker trên cổng 4595/5595, QA dùng 4696/5696. Giới hạn yêu cầu xác thực riêng cho browser-server là 160 thay vì 40 do mọi tài khoản dùng chung IP. Cấu hình bình thường không đổi. SMTP trong QA dùng hộp thư giả lập. Các ca liên quan XP được kiểm tra tại API sau khi bỏ hàm dự đoán thưởng trên web.

Đã kiểm tra giao bộ cho lớp, chia sẻ, khách và tài khoản, đóng mở phiên, mất mạng, gửi lặp, xung đột revision, đồng bộ nhiều học sinh, câu bỏ qua, lần trả lời đầu, ôn sai, tiến độ, chủ đề, sổ tay, xếp hạng, Word có ảnh và công thức, thùng rác, lịch sử và quyền. Kiểm tra trên nhiều kích thước màn hình cùng giao diện sáng/tối. Dữ liệu lịch sử do test tạo. Không thử trên Atlas, SMTP thật, Firefox, WebKit hay hạ tầng production.

## Báo cáo các phiên bản trước

# FoxExam · Kiểm thử đảo đề ngày 16/12/2026

## Luyện tập trên điện thoại · 16/12/2026

[Triển khai và kiểm tra production](DEPLOY_REPORT.md) · [Dữ liệu trước](reports/practice/before/results.json) · [Dữ liệu sau](reports/practice/after/results.json)

### Kết quả kiểm thử trước khi phát hành

Đơn vị đếm là test của runner hoặc một chuỗi thao tác đầy đủ ở một khổ màn hình. Không cộng các lần chạy chẩn đoán vào tổng. Bảng này tách riêng khỏi lần kiểm thử đảo đề 68 ca ở phần sau.

| Nhóm | PASS | FAIL | SKIPPED |
|---|---:|---:|---:|
| [Vitest](reports/practice/ux-vit.log) gồm 4 ca thao tác và 8 ca thuật toán | 12 | 0 | 0 |
| [Backend, Supertest và MongoDB tạm](reports/practice/ux-api.log) | 39 | 0 | 0 |
| [Playwright, 6 khổ màn hình](reports/practice/ux-after.log) | 6 | 0 | 0 |
| [Playwright, đề 30 câu của học sinh và khách](reports/practice/ux-shuffle.log) | 1 | 0 | 0 |
| [Playwright, nhập Word và luyện lại](reports/practice/ux-word.log) | 1 | 0 | 0 |
| **Tổng** | **59** | **0** | **0** |

TypeScript của hai workspace và git diff --check đạt. Dự án không khai báo lệnh lint. Đã dùng Prettier cho mã TypeScript và script QA. Vite cảnh báo cấu hình Tailwind khi chạy máy chủ test cục bộ. Trình duyệt đã hiển thị đúng các kiểu nút. [Log typecheck](reports/practice/ux-types.log) · [Log build](reports/practice/ux-build.log).

### Vị trí và vùng bấm

Tọa độ CSS tính từ góc trên bên trái của viewport. Sau sửa, nút Kiểm tra và Thử lại có cùng x, y, chiều rộng và chiều cao. Khi trả lời đúng, Câu tiếp theo dùng cùng ô phải. Câu cuối dùng Hoàn thành. Bên trái là Bỏ qua khi chưa kiểm tra và Câu tiếp theo khi sai. Chiều cao 48 px, khoảng trống hai cột 10 px, màu chính #2563eb. Hiệu ứng đổi nút 170 ms, phản hồi 180 ms, hỗ trợ giảm chuyển động.

| Viewport | x | y | Rộng × cao | Ảnh |
|---|---:|---:|---|---|
| 320 × 568 | 165 | 495 | 128 × 48 | [Trước](reports/practice/before/320-wrong.png) · [Chọn](reports/practice/after/320-check.png) · [Sai](reports/practice/after/320-wrong.png) · [Thử lại](reports/practice/after/320-retry.png) · [Đúng](reports/practice/after/320-correct.png) |
| 360 × 800 | 185 | 727 | 148 × 48 | [Trước](reports/practice/before/360-wrong.png) · [Chọn](reports/practice/after/360-check.png) · [Sai](reports/practice/after/360-wrong.png) · [Thử lại](reports/practice/after/360-retry.png) · [Đúng](reports/practice/after/360-correct.png) |
| 390 × 844 | 200 | 771 | 163 × 48 | [Trước](reports/practice/before/390-wrong.png) · [Chọn](reports/practice/after/390-check.png) · [Sai](reports/practice/after/390-wrong.png) · [Thử lại](reports/practice/after/390-retry.png) · [Đúng](reports/practice/after/390-correct.png) |
| 430 × 932 | 220 | 859 | 183 × 48 | [Trước](reports/practice/before/430-wrong.png) · [Chọn](reports/practice/after/430-check.png) · [Sai](reports/practice/after/430-wrong.png) · [Thử lại](reports/practice/after/430-retry.png) · [Đúng](reports/practice/after/430-correct.png) |
| 768 × 1024 | 389 | 945 | 348 × 48 | [Trước](reports/practice/before/768-wrong.png) · [Chọn](reports/practice/after/768-check.png) · [Sai](reports/practice/after/768-wrong.png) · [Thử lại](reports/practice/after/768-retry.png) · [Đúng](reports/practice/after/768-correct.png) |
| 1366 × 768 | 688 | 689 | 380 × 48 | [Trước](reports/practice/before/1366-wrong.png) · [Chọn](reports/practice/after/1366-check.png) · [Sai](reports/practice/after/1366-wrong.png) · [Thử lại](reports/practice/after/1366-retry.png) · [Đúng](reports/practice/after/1366-correct.png) |

Ở 390 px trước sửa, Kiểm tra nằm tại (211,81 · 649) và Thử lại tại (27 · 746,91). Khi có phản hồi, thanh nút chuyển từ sticky sang static và trang gọi scrollIntoView. Phiên bản mới tách khung cuộn câu hỏi khỏi thanh thao tác. Không đổi vị trí cuộn khi kiểm tra ở các ca đã đo. Chỉ đặt lại đầu khung câu hỏi khi chuyển câu. Trên màn hình 320 × 568 phải cuộn vùng câu hỏi để xem hết các lựa chọn.

### Luồng đã kiểm tra

- Đăng nhập bằng học sinh QA trong lớp riêng. Chọn sai, kiểm tra, tải lại, thử lại, chọn sai thêm ba lần, sửa đúng và chuyển câu. Ở câu sau chọn sai rồi đi tiếp. Ba câu cuối trả lời đúng ngay lần đầu. Xác nhận tiến độ, đồng hồ thay đổi, đánh dấu và trạng thái sau reload ở các bước chưa kiểm tra, sai, thử lại, đúng.
- Bấm nhanh bằng 10–12 sự kiện click liên tiếp trên nút kiểm tra. So sánh nội dung và thứ tự đáp án khi thử lại, Combo, kỷ lục, XP và số lần ghi điểm. Sai rồi sửa đúng giữ Combo 0 và XP ban đầu. Ba câu đúng tiếp theo đạt Combo 3. Kết quả 6/10, đúng 3/5 lần trả lời đầu.
- Kiểm tra sự kiện Web Audio trên trình duyệt, cặp tần số sai 392 và 330 Hz, đúng 660 và 988 Hz. Chưa kiểm tra âm lượng thực tế qua loa điện thoại. Các kích thước là viewport Chrome mô phỏng.
- Lưu riêng đáp án đang hiển thị và trạng thái đã kiểm tra trong sessionStorage. Không thay đổi khóa đáp án, thuật toán đảo, điểm lần đầu hay logic thưởng trên máy chủ. Kiểm tra lưu và phục hồi trong cùng tab, không bảo đảm giữ nháp khi xóa dữ liệu trình duyệt.
- Các lần chạy ban đầu phát hiện script giả định dấu sao luôn tắt và phiên QA luôn mới. Đã đổi sang kiểm tra trạng thái đảo của dấu sao và đọc lại sau khi lưu. Một lần chạy lại chạm giới hạn đăng nhập trên máy chủ thử nghiệm dùng chung. Đã chạy đủ sáu khổ trên DB tạm mới, không đổi rate limit.

### Chạy lại trên máy

Từ thư mục FoxExam, chạy `node --import tsx tests/practice/local.mts`. Máy chủ thử nghiệm dùng cổng 4368 và 5368. Chạy Vitest bằng `npm exec --offline --yes --package=vitest@5.1.2 -- vitest run tests/practice/actions.test.ts tests/shuffle/order.test.ts`. Chế độ production của script thực hiện ghi dữ liệu QA thật, chỉ dùng trong phạm vi đã được cho phép.

---

## Kết quả đợt kiểm thử đảo đề trước đó

**Kết quả trên môi trường thử nghiệm** — 5 học sinh hoàn thành 20 lượt mỗi người trên cùng đề 30 câu. Cả 100 lượt khớp điểm kỳ vọng, không lặp thứ tự câu trong 95 cặp lượt liên tiếp. Học sinh và khách đều hoàn thành hai lượt luyện tập, giữ đúng điểm theo lần trả lời đầu tiên.

| Bộ kiểm thử cuối | Tổng | PASS | FAIL | SKIPPED |
|---|---:|---:|---:|---:|
| [Vitest thuật toán](reports/shuffle/vit-final.log) | 8 | 8 | 0 | 0 |
| [Backend toàn dự án, gồm Supertest](reports/shuffle/backend-retest.log) | 39 | 39 | 0 | 0 |
| [Playwright đề 30 câu](reports/shuffle/retest.log) | 5 | 5 | 0 | 0 |
| [Playwright điều hướng và phiên](reports/shuffle/nav-final.log) | 16 | 16 | 0 | 0 |
| **Tổng** | **68** | **68** | **0** | **0** |

[Typecheck hai workspace](reports/shuffle/types-final.log) thành công, tính riêng. Thống kê chỉ gồm bộ hồi quy đảo đề và backend. Các kịch bản trình duyệt khác của dự án ngoài phạm vi này không nằm trong tổng.

## Số lượt và thứ tự trên giao diện

**112 lượt đề 30 câu đã nộp** gồm 100 lượt học sinh và 2 lượt khách trên đề chính, 6 lượt khách thử ba cấu hình còn lại và 4 lượt luyện tập. Bộ điều hướng độc lập còn nộp 16 lượt đề 3 câu và mở 16 lượt kế tiếp để kiểm tra làm lại. Các lần chạy trước khi sửa và lượt thử bằng DevTools không cộng vào kết quả cuối.

| Đảo câu | Đảo đáp án | Lượt thi | Đối chiếu |
|---|---|---:|---|
| Tắt | Tắt | 2 | Cả hai khớp đề gốc. [Lượt 1](reports/shuffle/config-00-0.json) · [Lượt 2](reports/shuffle/config-00-1.json) |
| Bật | Tắt | 2 | Câu đổi, phương án giữ nguyên. [Lượt 1](reports/shuffle/config-10-0.json) · [Lượt 2](reports/shuffle/config-10-1.json) |
| Tắt | Bật | 2 | Câu giữ nguyên, phương án trắc nghiệm đổi. [Lượt 1](reports/shuffle/config-01-0.json) · [Lượt 2](reports/shuffle/config-01-1.json) |
| Bật | Bật | 102 | So khớp từng câu và phương án theo ID, giữ nguyên các ý đúng/sai. [Đề nguồn](reports/shuffle/source.json) · [Dữ liệu từng lượt](reports/shuffle/orders.jsonl) |

**Tỷ lệ trùng trong 100 lượt học sinh** — 0/100 lượt có thứ tự câu đã xuất hiện, 0/100 lượt trùng cả câu và phương án, 0/95 cặp liên tiếp trùng thứ tự câu. Với 20 câu trắc nghiệm mỗi lượt, 1.900 phép so sánh phương án của cùng câu giữa hai lượt liên tiếp đều cho thứ tự khác. Việc lặp lại một hoán vị ở lượt không liền kề vẫn hợp lệ. [Bảng thứ tự chi tiết](reports/shuffle/orders.md) dùng số câu gốc và chữ cái gốc, mỗi hàng là một lượt.

Ví dụ, lượt 2 của HS1 bắt đầu bằng `17 CBAD · 8 CBAD · 4 CADB`. Lượt 3 bắt đầu bằng `10 ABDC · 8 BCDA · 14 ACDB`. Câu gốc số 8 vẫn đứng thứ hai nhưng các phương án đổi từ CBAD sang BCDA.

## Chấm điểm và giới hạn lượt

| Kịch bản của học sinh | Số lượt | Điểm thực tế trên 10 | Sai lệch so với dự kiến |
|---|---:|---|---:|
| Đúng hết | 20 | 10 | 0 |
| Sai hết | 20 | 0 | 0 |
| Chọn ngẫu nhiên | 20 | 1,25 đến 4,13, trung bình 2,617 | 0 |
| Bỏ trống | 20 | 0 | 0 |
| Đổi lựa chọn trắc nghiệm từ sai sang đúng trước khi nộp | 20 | 10 | 0 |

Điểm dự kiến tính từ đề giáo viên và lựa chọn đã tạo. Các câu đúng/sai đạt 0, 0,1, 0,25, 0,5 hoặc 1 lần trọng số ứng với 0–4 ý đúng. Cộng điểm thô rồi quy đổi và làm tròn hai chữ số. Hai lượt khách đạt 10 và 0. Giới hạn 0 cho phép làm tiếp sau lượt 20 của từng học sinh và sau lượt 100 của một tài khoản trong bài API riêng. Bộ backend cũng xác nhận các giới hạn 1, 5, 10 và giới hạn tần suất yêu cầu vẫn có hiệu lực.

## Luyện tập

Cùng mẫu 30 câu, bật cả hai tùy chọn đảo, mỗi lượt hiển thị từng câu. Đã đọc nội dung và thứ tự các lựa chọn trên 120 màn hình câu hỏi, so với [đề luyện tập](reports/shuffle/practice-source.json). Khi tải lại ở câu thứ hai của lượt đầu, API trả cùng danh sách và giao diện khôi phục câu hiện tại cùng phản hồi đúng. Lượt mới có thứ tự khác.

| Người làm | Sai câu đầu rồi thử lại đúng | Lượt mới đúng toàn bộ |
|---|---:|---:|
| Học sinh | [9,64](reports/shuffle/practice-1-0.json) | [10](reports/shuffle/practice-1-1.json) |
| Khách | [9,64](reports/shuffle/practice-0-0.json) | [10](reports/shuffle/practice-0-1.json) |

Lần trả lời đầu tiên quyết định điểm. Sau khi sửa đúng, giao diện chuyển từ “Chưa chính xác” sang “Chính xác!” nhưng không cộng lại 1 điểm thô đã mất. [Ảnh học sinh](reports/shuffle/practice-1.png) · [Ảnh khách](reports/shuffle/practice-0.png).

## Phiên và giao diện

- Trên đề 30 câu, đã kiểm tra tiến/lùi, đồng hồ thay đổi, ngắt mạng, sửa lựa chọn, nối lại, đợi đồng bộ, thay đổi khổ màn hình, tải lại, đóng tiến trình Chrome riêng và mở URL cũ trong Chrome khác với trạng thái đăng nhập đã lưu. So sánh toàn bộ thứ tự hiển thị và lựa chọn đã đồng bộ. Không kiểm tra việc khôi phục dữ liệu chưa đồng bộ sau khi xóa bộ nhớ trình duyệt.
- Ảnh cùng một lượt ở [1366 px](reports/shuffle/1366.png), [768 px](reports/shuffle/768.png), [360 px](reports/shuffle/360.png), [390 px](reports/shuffle/390.png), [430 px](reports/shuffle/430.png). Không phát hiện tràn ngang. Nút được kiểm tra đầu tiên dịch dưới 3 px theo chiều dọc khi bấm.
- Bộ điều hướng chạy cho học sinh và khách ở 320, 360, 390, 412, 430, 768, 1366, 1920 px. Kiểm tra đếm câu, đánh dấu, lọc câu chưa trả lời, chuyển tiêu điểm, tự chuyển câu, hủy rồi xác nhận nộp, làm lại, vùng bấm chọn lọc từ 44 px và axe-core trên trạng thái đã kiểm tra. [Danh sách câu](reports/attempt-ui/after-guest-430-index.png) · [Hộp nộp](reports/attempt-ui/after-guest-430-confirm.png) · [Dữ liệu 430 px](reports/attempt-ui/after-student-430.json).
- Chrome DevTools mở một lượt khách và đọc được 30 câu, đồng hồ và nhãn A–D. Chrome thực tế trả chiều rộng 500 px khi yêu cầu 390 px, nên bằng chứng ở 390 px lấy từ Playwright. Chưa kiểm tra thiết bị vật lý, trình duyệt khác hoặc đo tốc độ khung hình. Không đủ dữ liệu để kết luận mọi thao tác đều không giật.

## Cách đọc kết quả

Mỗi test do runner báo cáo được tính một lần. Một test có thể chứa nhiều lượt làm bài và hàng nghìn phép đối chiếu. Các lần chạy thử, lượt chưa nộp, test API và lượt bổ sung của bộ điều hướng được tách khỏi mẫu chính. Kết quả chỉ áp dụng cho phiên bản mã nguồn trong workspace ngày 16/12/2026, trên Windows và Chrome cục bộ.

## Thiết lập và luồng dữ liệu

- Máy chủ Express và Vite chỉ lắng nghe trên 127.0.0.1. MongoDB Memory Server khởi tạo cơ sở dữ liệu tạm, khóa JWT riêng, không gửi thư hay gọi dịch vụ chấm AI. Không dùng tài khoản thật. Tài khoản tạo qua API đăng ký rồi đăng nhập bằng giao diện. Giáo viên nhập văn bản, đặt quyền công khai và tùy chọn đảo, lưu nháp, xuất bản và lấy liên kết tham gia trên trình duyệt.
- Đề chính dùng 1 giáo viên, 5 học sinh và 1 khách. Đề có 20 câu một đáp án, 5 câu đúng/sai mỗi câu 4 ý, 5 câu ngắn. Thời gian 45 phút, 27,5 điểm thô quy đổi về 10, giới hạn 0. Các cấu hình khác và luyện tập dùng bản đề độc lập cùng nội dung. Các test tải bổ sung tài khoản riêng trong DB tạm.
- Editor gửi cấu hình và nội dung. Khi bắt đầu, backend tìm lượt cuối theo đề, người làm và số lượt. Nếu còn hiệu lực, máy chủ trả lại ID hiện tại. Nếu cần tạo lượt mới, backend tạo bản sao, đảo theo phần và loại bằng Fisher–Yates với crypto.randomInt, ghi thứ tự các câu, phương án và khóa chấm vào Attempt. Chỉ mục duy nhất theo examId, actor, ordinal xử lý yêu cầu bắt đầu trùng.
- QuestionSheet, AnswerInput và PracticeRoom hiển thị mảng theo thứ tự máy chủ. Bài thi lưu lựa chọn theo vị trí hiển thị cùng revision. Khi chấm, máy chủ ánh xạ vị trí về cặp questionId và optionId trên bản sao rồi so với correctIds. Đề cũ chưa có ID dùng cơ chế tương thích. Test có cả lựa chọn trùng văn bản và khóa vị trí cũ bị sai.
- Test lấy ID qua API, đọc số câu, tiêu đề, nhãn A–D và nội dung lựa chọn từ DOM rồi đối chiếu ngược với bản giáo viên. Trang không gắn ID nghiệp vụ vào từng nút. 100 lượt dùng Playwright bấm bắt đầu, nộp và làm lại, cùng sự kiện click/input trên DOM để điền hàng loạt. Các bài kiểm tra tương tác riêng dùng locator và thao tác trình duyệt.
- Sau 100 lượt Supertest trên đề 7 câu, test tải lại đề từ tài khoản giáo viên và so sánh questions, sections, settings cùng kết quả lượt đầu. Kiểm tra này đọc qua API truy vấn MongoDB. Không thực hiện so sánh nhị phân trực tiếp giữa các tệp DB.

## Những lỗi đã sửa

| Hiện tượng | Nguyên nhân và cách sửa | Minh chứng |
|---|---|---|
| Câu được tham chiếu có thể di chuyển sang vị trí khác | Mã cũ tính chỉ số trong từng phần. Xác định tham chiếu trên toàn đề trước khi chia phần, cộng độ lệch khi đánh số lại, giữ vị trí cả hai câu. | [Vitest trước sửa](reports/shuffle/vit-before.log) |
| Cụm “câu trước” ở đầu phần có thể mất liên kết | Phần trước nằm ngoài mảng đang xét. Giữ cặp liền kề và thứ tự phần khi có tham chiếu xuyên phần. | [Test hồi quy](tests/shuffle/order.test.ts) |
| “Dựa vào câu 1” và “Xem câu 1” chưa được bảo vệ | Mẫu nhận diện thiếu cách diễn đạt. Bổ sung các từ dẫn và xử lý khoảng trắng. | [Hai ca tái hiện](reports/shuffle/vit-references.log) |
| Đảo lựa chọn làm thay đổi nghĩa của “phương án B” trong đề bài | Trước đây chỉ kiểm tra chuỗi lựa chọn. Bổ sung kiểm tra nhãn trong thân câu hỏi. | [Kết quả sau sửa](reports/shuffle/vit-final.log) |
| Có thiên lệch khi trùng hoán vị liền trước | Cách cũ đổi phần tử đầu với một vị trí khác khiến một số hoán vị được ưu tiên. Giờ lấy mẫu Fisher–Yates lại khi trùng trong nhóm có từ hai phần tử. | Test 200 vòng kiểm tra bất biến và chống lặp. Chưa đo phân phối thống kê. |

Các ý đúng/sai mặc định giữ nguyên. Với đề cho phép đảo ý rõ ràng, backend còn kiểm tra phụ thuộc nội dung. Mẫu tham chiếu dựa trên văn bản, có thể bỏ sót cách viết khác hoặc giữ cố định nhiều phần hơn cần thiết. Khi có tham chiếu theo số toàn đề, giải pháp ưu tiên giữ nguyên thứ tự các phần. Các câu độc lập bên trong vẫn có thể đổi chỗ.

## Tải đồng thời và API

Supertest chạy các tác vụ đồng thời bằng Promise.all trên đề 7 câu, mỗi người có phiên đăng nhập riêng. Kiểm tra ID lượt khác nhau, thứ tự không trùng toàn bộ, cùng tập ID, đọc lại đúng câu trả lời của từng người, truy cập chéo trả 404 và điểm theo số câu đúng. Một test riêng gửi 4 yêu cầu bắt đầu cùng lúc cho mỗi người, 2 bản ghi cùng revision và 4 yêu cầu nộp. Máy chủ chọn một lượt, một bản lưu thành công, một phản hồi 409 và một kết quả trong lịch sử.

| Người | Bắt đầu | Đọc | Lưu | Nộp |
|---:|---:|---:|---:|---:|
| [5](reports/shuffle/load-5.json) | 68 / 68 | 45 / 45 | 51 / 51 | 45 / 45 |
| [10](reports/shuffle/load-10.json) | 734 / 734 | 387 / 387 | 256 / 256 | 238 / 238 |
| [20](reports/shuffle/load-20.json) | 829 / 969 | 804 / 842 | 905 / 945 | 591 / 593 |

Đơn vị ms, mỗi ô là p95 / lớn nhất theo thứ hạng gần nhất, một mẫu mỗi người cho từng thao tác. Nhóm 20 có lần lưu mất 945 ms. Máy chạy đồng thời nhiều bộ Chrome, số mẫu nhỏ, chưa có ngưỡng hiệu năng để đánh giá. Đây là tải API trong cùng máy, chưa đo 20 thiết bị thực hay môi trường triển khai.

Ở chế độ thi, API xem đề của học sinh và khách không trả danh sách câu trước khi bắt đầu. Bản làm bài đang mở không chứa correct, correctIds, accepted, check, grading, khóa băm, lời giải hay đáp án mẫu trong các ca đã kiểm tra. Truy cập kết quả sớm trả 409, gửi kiểm tra luyện tập vào lượt thi trả 403. Luyện tập có phản hồi tức thì và cơ chế kiểm tra cục bộ riêng.

## Công cụ và tệp

Đã kiểm kê công cụ phiên làm việc. Dùng Playwright MCP để mở trang, Playwright Test chạy Chrome headless, Chrome DevTools MCP và skill chrome-devtools để kiểm tra trang tham gia và phòng thi khách. Context7 tra cách lưu trace Playwright. Agent review rà soát độc lập mã và cách diễn giải. Dùng Vitest 5.1.2 tạm qua cache npm, node:test, Supertest, Mongoose, MongoDB Memory Server, axe-core, TypeScript, Prettier và PowerShell. Không có MongoDB MCP. Không thêm dependency vào dự án. Các plugin thiết kế, tài liệu, Google và lên lịch không tham gia kiểm thử.

| Tệp | Thay đổi |
|---|---|
| [attempt-order.ts](backend/src/services/attempt-order.ts) | Nhận diện phụ thuộc và lấy mẫu lại khi trùng |
| [attempt-order.test.ts](backend/test/attempt-order.test.ts) | Thêm tải 5, 10, 20 |
| [attempt-ui.spec.ts](e2e/attempt-ui.spec.ts) | Bổ sung khổ 430 × 932 |
| [order.test.ts](tests/shuffle/order.test.ts) | Hồi quy Vitest |
| [mixed.spec.ts](tests/shuffle/mixed.spec.ts) | Đề 30 câu, 4 cấu hình, thi, luyện tập, lưu và khôi phục |
| [run.mts](tests/shuffle/run.mts), [playwright.config.ts](tests/shuffle/playwright.config.ts) | Máy chủ tạm và cấu hình test |
| [summary.mjs](tests/shuffle/summary.mjs) | Kiểm tra nhật ký và xuất bảng đối chiếu |
| TEST_REPORT.md | Báo cáo này |

Ba tệp đầu đã có sẵn dưới dạng chưa được Git theo dõi khi bắt đầu. Các thay đổi khác có sẵn trong workspace không được tính là phần sửa của đợt này. Script thử cổng ban đầu ở .local/shuffle.mts. Ảnh, log, dữ liệu và trace nằm trong reports, thư mục bị Git bỏ qua. Giữ trace cục bộ vì có thể chứa cookie thử nghiệm.

### Chạy lại từ thư mục FoxExam

```powershell
npm.cmd exec --yes --package=vitest@5.1.2 -- vitest run tests/shuffle/order.test.ts
npm.cmd run typecheck
npm.cmd test
node --import tsx tests/shuffle/run.mts
node tests/shuffle/summary.mjs
node --import tsx e2e/attempt-server.mts --trace retain-on-failure
```

### Nhật ký chẩn đoán ban đầu

- [Trace thi](reports/shuffle/first-trace/mixed-mixed-5-x-20-guest/trace.zip) và [log](reports/shuffle/first.log). Script bấm các ý đúng/sai cùng một lượt xử lý khiến giao diện chỉ ghi nhận 25/30 câu. Đã tách sự kiện trước khi bấm ý kế tiếp.
- [Trace luyện tập](reports/shuffle/practice-trace/mixed-practice-student-and-guest-twice/trace.zip) và [log](reports/shuffle/practice.log). Khách đã có tên lưu cục bộ nên lần hai không hiện ô nhập tên. Script chỉ điền tên lần đầu.
- [Log API trình duyệt](reports/shuffle/api-errors.jsonl) ghi các phản hồi lỗi của nhóm thi chính, gồm 401 khi kiểm tra phiên trước đăng nhập hoặc ở chế độ khách. Thông tin luyện tập lỗi nằm trong trace. [Log cổng](reports/shuffle/port-in-use.log) ghi một lần máy chủ còn bận khi chạy lại. Đã chuyển cổng riêng.

