# Khảo sát và hồ sơ khi lưu thất bại

Issue [#26](https://github.com/MajorMatch-Labs/majormatch-client/issues/26). Văn Hoàng phụ trách module. Codex sửa và kiểm tra trong phiên của Vcoch27.

Yêu cầu dùng AI là kiểm tra luồng nhập hồ sơ khi API lỗi. Codex đối chiếu hai nơi gọi hàm lưu khảo sát với hợp đồng trả boolean của API. Trước khi sửa, phản hồi HTTP lỗi đi qua nhánh promise đã hoàn thành và giao diện có thể báo đã lưu. Nay giao diện đợi kết quả xác nhận, giữ câu trả lời để người dùng bấm lưu lại và bỏ cập nhật trạng thái nếu yêu cầu đã cũ. Các lượt lưu trong cùng trang được xếp tuần tự. Luồng upload cũng xử lý trường hợp API lưu hồ sơ từ chối.

`tests/e2e/ingestion-recovery.spec.ts` dùng Chromium desktop và mobile, kiểm tra tệp có tên .pdf sai nội dung, lần lưu khảo sát bị từ chối, và lần thử lại giữ nguyên đủ 10 câu. Ca này dùng phản hồi mô phỏng để điều khiển lỗi. [Diễn tập gateway](../advisor/defense-rehearsal.md) kiểm tra riêng việc ghi và đọc khảo sát từ SQLite.
