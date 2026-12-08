# Diễn tập lộ trình và cố vấn với gateway local

Issue [#28](https://github.com/MajorMatch-Labs/majormatch-client/issues/28). Long Nhật phụ trách module. Codex thực hiện diễn tập trong phiên của Vcoch27.

Yêu cầu dùng AI là kiểm tra từ kết quả cá nhân đến lộ trình và chat. Đối chiếu health API cho thấy gateway có thể trả trạng thái healthy khi HPC tắt. Bản sửa chỉ hiện model sẵn sàng khi health xác nhận Ollama online và node không báo offline. Test browser dùng một node có GPU nhưng Ollama offline để kiểm tra nhãn, sau đó ngắt SSE trước DONE để kiểm tra trạng thái kết nối.

Lần diễn tập dùng mã gateway monorepo `8654dbd`, FastAPI trên loopback, SQLite tạm và client Next.js trên loopback. Tạo tài khoản tổng hợp qua API đăng ký của gateway. Chromium đăng nhập qua UI, chọn lĩnh vực, trả lời đủ 10 câu và lưu khảo sát. Đọc lại đủ 10 câu qua API. Mở kết quả cá nhân, chọn học kỳ 4, tạo lộ trình và đọc lại lộ trình từ gateway. Không dùng bảng điểm cá nhân.

Gateway trả `healthy`, HPC thử nghiệm trả `offline` vì đích kết nối được đặt vào cổng không có dịch vụ. Sau khi gửi câu hỏi, giao diện hiện phản hồi dự phòng của gateway và mở lại ô nhập. Lần gọi kiểm tra giao thức ghép token SSE và xác nhận sự kiện cuối có `done: true`. Phản hồi dự phòng do code gateway tạo, còn việc sinh câu trả lời bằng Qwen trên máy HPC cần một buổi kiểm tra khi model thực sự chạy. Một số giá trị trong phản hồi dự phòng lấy mặc định khi hồ sơ thiếu dữ liệu. Không dùng chúng để chứng minh điểm thật hay khả năng của model.

Dùng [video có lời đọc](../../demo/majormatch-demo.mp4) hoặc mở `/result?demo=1` khi chưa sẵn sàng diễn tập với model. [Kịch bản bảo vệ](../../advisor/demo-and-defense.md)
