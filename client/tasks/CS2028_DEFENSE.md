# MajorMatch Client · Bảo vệ CS2028

Đề cương Chuyên đề 4, mục 6.1 và 10 (trang 4, 7–8), dành 70% điểm học phần cho A4. Rubric dự án chia thành CLO2 30%, CLO3 35%, CLO4 35%. Đề cương đánh giá năng lực, minh chứng và phối hợp nhóm. Issue là cách nhóm tổ chức công việc và truy vết đến kết quả.

| Tiêu chí | Mở khi bảo vệ | Việc cần chứng minh |
| --- | --- | --- |
| CLO2 · Dùng AI và cải tiến prompt | [Lịch sử prompt Ingestion](../docs/ingestion/prompt-evolution.md), [nhật ký AI](../docs/ai-evidence/README.md) | Chọn một prompt đã dùng, trình bày điều kiện bổ sung và kết quả nhóm kiểm chứng. Phần prompt đề xuất có nhãn riêng trong nhật ký. |
| CLO3 · Kiểm chứng và cải tiến đầu ra | [PR refactor #22](https://github.com/MajorMatch-Labs/majormatch-client/pull/22), [PR kiểm chứng #23](https://github.com/MajorMatch-Labs/majormatch-client/pull/23) | Giải thích cách giữ điểm 0 và đánh dấu dữ liệu thiếu trong radar, hoặc cách phát hiện stream chat kết thúc sớm. Chỉ ra test tương ứng và phạm vi mock. |
| CLO4 · Sản phẩm, báo cáo và làm việc nhóm | [Bộ bàn giao #24](https://github.com/MajorMatch-Labs/majormatch-client/pull/24), [video](../docs/demo/majormatch-demo.mp4), [slide](../docs/advisor/presentation/majormatch-defense.pptx) | Mỗi người trình bày việc mình thực sự làm hoặc review. Demo tài khoản thử và model nếu môi trường live sẵn sàng. |

Long Nhật có PR đã merge về [kiến trúc client và API](https://github.com/MajorMatch-Labs/majormatch-client/pull/14). Ánh Vy có PR đã merge về [đặc tả Analytics và bằng chứng thiết kế](https://github.com/MajorMatch-Labs/majormatch-client/pull/8). Ghi nhận tác giả và người review theo dữ liệu trên từng PR. Những việc cũ được dẫn lại từ lịch sử thực. Issue mở trong đợt bảo vệ có ngày tạo thực tế.

## Việc đang theo dõi

| Issue | Phụ trách | Kết quả cần có |
| --- | --- | --- |
| [#25 · Bàn giao](https://github.com/MajorMatch-Labs/majormatch-client/issues/25) | Văn Hoàng | README, video, rubric và CI |
| [#26 · Hồ sơ và lỗi lưu](https://github.com/MajorMatch-Labs/majormatch-client/issues/26) | Văn Hoàng | Kết quả lưu/lỗi đúng và có thể thử lại |
| [#27 · Đọc báo cáo trên điện thoại](https://github.com/MajorMatch-Labs/majormatch-client/issues/27) | Ánh Vy | Kiểm tra radar/bảng, 375 px, bàn phím và nhãn báo cáo mẫu |
| [#28 · Lộ trình và cố vấn](https://github.com/MajorMatch-Labs/majormatch-client/issues/28) | Long Nhật | Diễn tập backend test và trạng thái model tạm ngừng |

Nhật ký thực hiện đợt bảo vệ nằm ở [Ingestion](../docs/ai-evidence/ingestion/defense-recovery.md), [Analytics](../docs/ai-evidence/analytics/defense-mobile.md) và [Advisor](../docs/ai-evidence/advisor/defense-rehearsal.md). Lịch sử các PR đã merge được dẫn từ [bản ghi tổng hợp](https://github.com/MajorMatch-Labs/majormatch-client/issues?q=is%3Aissue+label%3Aretrospective).

## Làm việc theo issue

1. Tìm issue trước khi tạo mới. Ghi mục tiêu, phạm vi, người phụ trách, CLO và tiêu chí chấp nhận. Nếu tổng hợp việc cũ, ghi ngày tổng hợp và liên kết PR/commit đã có.
2. Bắt đầu từ `main` mới nhất trên nhánh riêng. Giao Codex một phần công việc có điểm kết thúc, chẳng hạn sửa trạng thái báo lưu và chạy test cho trường hợp API từ chối. Giữ prompt, đề xuất AI, phần đã sửa và kết quả test thực trong issue hoặc PR.
3. Mở PR vào `main`, gắn `Closes #N` nếu PR đáp ứng toàn bộ tiêu chí issue. Đọc diff và kết quả CI, ghi nhận review từ tài khoản của người review. [Cách GitHub liên kết issue](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue)
4. Cuối mỗi phiên, cập nhật PR nháp hoặc issue với nhánh và SHA hiện tại, phần đã xong, lệnh đã chạy, kết quả và đúng một bước kế tiếp. Ghi việc môi trường còn thiếu nếu đang chờ backend hoặc thông tin. Nhóm có thể tiếp tục bằng Git và chạy test qua GitHub Actions khi Codex hết lượt.

Mẫu giao việc cho phiên tiếp theo:

> Tiếp tục issue #27 trong majormatch-client. Đọc issue, bản ghi bàn giao mới nhất và AGENTS.md. Kiểm tra từ nhánh hiện có. Chỉ xử lý tiêu chí tiếp theo, chạy kiểm tra liên quan và cập nhật PR với SHA và bước còn lại.

Hạn mức Codex tùy gói. Xem **Settings → Usage** để biết thời gian reset thực tế. GitHub Actions chạy các lệnh kiểm tra trong workflow theo hạn mức GitHub, còn phiên dùng AI tiếp tục theo hạn mức Codex. [Hướng dẫn về hạn mức](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan)

## Ghi nhận phiên chuẩn bị bảo vệ

Yêu cầu của nhóm là đối chiếu đề cương với repo, làm README dễ dùng, quay demo và tổ chức công việc còn lại. Codex đối chiếu bản mô tả cũ với các route và test. Bản README mới bỏ tuyên bố tự thay kết quả live bằng mock và bảo đảm khử định danh. Trình duyệt chạy luồng khách và kiểm tra nhãn mẫu. Các việc cần người phụ trách kiểm tra tiếp nằm ở issue #26–#28. Tác giả PR và kết quả CI được ghi theo GitHub.
