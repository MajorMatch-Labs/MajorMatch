# Hàng đợi tác vụ và CloudWatch

## Luồng chạy

Khi cấu hình `MAJORMATCH_JOB_QUEUE_URL`, API OCR PDF, đánh giá ngành và tạo lộ trình trả HTTP 202 với `job_id`. Client kiểm tra kết quả qua `GET /api/v1/jobs/{job_id}` bằng phiên sinh viên hiện tại. Chat đọc SSE qua tuyến đang dùng. Khi Gateway chưa cấu hình queue, ba API vẫn hỗ trợ luồng đồng bộ.

Gateway ghi tác vụ trước khi phát SQS và tiếp tục phát các tác vụ chưa gửi sau khi khởi động lại. SQS chỉ nhận ID ngẫu nhiên. PDF và nội dung yêu cầu nằm trong SQLite Gateway, được xóa khỏi bản ghi job khi xử lý xong hoặc hết hạn. Kết quả tra cứu job được giữ 24 giờ. Worker cùng Gateway kéo SQS rồi gọi HPC qua tuyến Edge. HPC tiếp tục làm compute và Gateway ghi kết quả nghiệp vụ cùng giao dịch SQLite với trạng thái hoàn tất. Một tác vụ có năm lần thử với lỗi tạm thời. Lease và số lần thử ngăn tiến trình cũ ghi đè kết quả khi message được phát lại. PDF/CV vẫn tuân giới hạn 10 MB.

## Đưa lên AWS

1. Triển khai stack từ [mẫu CloudFormation](../../gateway-infra/cloudwatch/sqs-monitoring.yml). Stack cấp SQS mã hóa, dead-letter queue, ba nhóm log giữ 14 ngày, dashboard và alarm theo tuổi message, DLQ và Ollama. Kiểm tra chi phí theo tài khoản trước khi tạo stack.
2. Gắn IAM role cho Gateway với quyền `sqs:SendMessage`, `sqs:ReceiveMessage`, `sqs:DeleteMessage`, `sqs:ChangeMessageVisibility` trên `QueueArn`. Đặt `AWS_DEFAULT_REGION`, `MAJORMATCH_JOB_QUEUE_URL` từ output stack và `MAJORMATCH_METRICS_NAMESPACE` bằng namespace của stack. Giữ số tiến trình Gateway ở một tại quy mô SQLite hiện tại. `MAJORMATCH_SQS_ENDPOINT` dùng cho emulator local.
3. Đặt cùng namespace trên Joy 3 và HPC. Chuyển các dòng JSON EMF từ stdout tới nhóm log của từng node. Với CloudWatch Agent trên Linux, dùng [cấu hình mẫu](../../gateway-infra/cloudwatch/agent-linux.example.json), thay tên stack và hậu tố nhóm log. Tạo `/var/log/majormatch/` cho dịch vụ, cấu hình systemd `StandardOutput=append:/var/log/majormatch/metrics.log` và đặt xoay vòng log. Với HPC Windows, trỏ collector tới tệp stdout tương ứng. Cấp `logs:CreateLogStream` và `logs:PutLogEvents` trên nhóm log đích. Tìm cùng trường `request_id` trong Logs Insights để nối các chặng. Số liệu GPU lấy từ `nvidia-smi`, trạng thái Ollama lấy từ `/api/ps`, Gateway kiểm tra định kỳ mỗi phút.
4. Xác minh bằng một job thực và một lượt SSE, kiểm tra metric xuất hiện và thử ngắt HPC để thấy job retry. Nếu cần cảnh báo ra ngoài console, cấu hình đích thông báo cho alarm trong tài khoản AWS của nhóm.

CloudWatch ghi thời gian tới phản hồi của Gateway/HPC và thời gian của tác vụ trong worker. Với SSE, thời gian tới header ở Gateway/HPC và thời gian proxy Edge chuyển tiếp là hai số khác nhau.

## Kiểm thử local ngày 13/12/2026

Chạy Next.js cổng 3000, Gateway, mã Joy 3 qua proxy loopback, HPC và Ollama thật. SQS chạy bằng Moto. Tải PDF fixture không chứa thông tin sinh viên thật. Ba API đều trả HTTP 202 và kết quả thực, với một lần xử lý mỗi job. Tài khoản thứ hai nhận 404 khi xem job của người khác.

| Tác vụ | Thời gian nhận 202 và kiểm tra quyền | Thời gian đến khi đọc được kết quả |
| --- | ---: | ---: |
| Đọc PDF | 0,06 giây | 2,09 giây |
| Đánh giá | 0,05 giây | 8,19 giây |
| Lộ trình VKU | 0,48 giây | 18,81 giây |

Lộ trình có khóa 2023 và nguồn, đọc lại đúng bản đã lưu. Chat SSE chạy Qwen thật với câu DE1001 và trích dẫn đúng vị trí. Đối chiếu log EMF thấy cùng mã request trên Gateway, Joy 3 và HPC cho cả bốn lượt, đồng thời thấy chỉ số GPU và Ollama. Test emulator kiểm tra giao message trùng, retry HTTP 503, worker mới xử lý tiếp sau lỗi, hết lease, chặn truy cập khác tài khoản và xóa PDF sau khi hoàn thành hoặc lỗi vĩnh viễn. Qua 47 test backend, smoke Gateway, TypeScript và 11 test client liên quan. CloudFormation qua `cfn-lint`.

Mẫu stack và log EMF đã được kiểm tra local. Chưa tạo stack, kiểm tra dashboard hay vận chuyển log trên một tài khoản AWS thật.
