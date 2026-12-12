# Nhật ký triển khai quyền sinh viên và lưu trữ Gateway

Ngày 13/12/2026. Phạm vi gồm quyền sở hữu hồ sơ, ngữ cảnh AI, lưu lộ trình và timeout cho các yêu cầu đồng bộ.

## 1. Xác thực sinh viên

- Gateway cấp Bearer token ngẫu nhiên sau đăng ký hoặc đăng nhập. SQLite giữ băm token và hạn 24 giờ. Đăng xuất xóa phiên phía server khi request đến được Gateway.
- Các API hồ sơ, khảo sát, đánh giá, lộ trình, chat và lịch sử sử dụng danh tính từ phiên. Định danh do client gửi chỉ dùng để đối chiếu. Phiên thiếu hoặc hết hạn trả `401`, còn truy cập hồ sơ của người khác trả `403`. Đăng ký bị từ chối nếu mã đã có dữ liệu cũ chưa được gắn tài khoản.
- Client gửi Bearer token đến Gateway và xác minh lại phiên khi mở app. Token sinh viên của bản cũ cần đăng nhập lại. API admin giữ cơ chế hiện có.
- HPC chỉ nhận các route tính toán nội bộ khi máy gọi có `MAJORMATCH_HPC_TOKEN`. Các route đọc và ghi SQLite người học cũ ở HPC bị chặn. Health trả công khai để phục vụ kiểm tra kết nối.

## 2. Quyền sở hữu dữ liệu ở Gateway

- Gateway lưu kết quả bóc tách, đánh giá, khảo sát, lộ trình, tiến độ và lịch sử. Request thực thi ở HPC không mang mã sinh viên để ghi dữ liệu. Bản SQLite HPC cũ được giữ nguyên trên ổ đĩa.
- Gateway xây ngữ cảnh chat từ hồ sơ, khảo sát, đánh giá và lộ trình thuộc tài khoản đang đăng nhập. Backend ghi đè ngữ cảnh cá nhân do client gửi. HPC chỉ đưa phần liên quan đến câu hỏi vào prompt.
- Gateway truyền kết quả hồ sơ đã lưu vào đánh giá. Khi tạo lộ trình, Gateway lấy khóa, môn đã đạt, kỹ năng cần bù và điểm tham chiếu từ dữ liệu đang lưu. Hoàn thành checklist cập nhật tiến độ riêng của lộ trình, không ghi đè điểm phù hợp nghề.

## 3. Lộ trình theo ngành

- Migration SQLite chạy trong một transaction, đổi khóa chính thành `(student_id, target_major_id)`. Dữ liệu cũ tiếp tục đọc được. Khóa hay nguồn chưa từng được lưu giữ nguyên trạng thái thiếu (`null`, `[]`), không suy diễn. Deploy Gateway hiện có snapshot trước migration.
- `GET /api/v1/roadmaps/{student_id}` lấy danh sách. API lộ trình cũ hỗ trợ `major_id` và mặc định trả bản cập nhật gần nhất. `full-state` trả cả danh sách và bản gần nhất cho client cũ.
- Lộ trình mới lưu khóa, các URL nguồn và điểm khởi tạo. Gateway chỉ nhận kết quả từ HPC khớp ngành, khóa, có ba giai đoạn và danh sách nguồn. Cập nhật tiến độ buộc chỉ định ngành và đầu việc thuộc bản lưu, Gateway tính lại readiness theo số đầu việc đã tích. Tạo lại một ngành đặt lại checklist của ngành đó.

## 4. Timeout và chạy lại

| Đường gọi | HPC, giới hạn toàn tác vụ | Gateway, chờ đọc | Joy 3, chờ socket | Client, giới hạn request |
| --- | ---: | ---: | ---: | ---: |
| Đánh giá | 250s | 275s | 285s | 295s |
| Lộ trình | 105s | 120s | 285s | 140s |

Các giới hạn đọc/socket trên proxy không tương đương giới hạn toàn tác vụ. Nginx AWS hiện chờ đọc 300 giây. Tác vụ đánh giá nhiều hướng vẫn có thể chạm giới hạn 250 giây của HPC, khi đó client nhận lỗi `504` để thử lại. Chat giữ SSE với timeout riêng.

Khi triển khai, cấu hình cùng một `MAJORMATCH_HPC_TOKEN` ngẫu nhiên từ 32 ký tự trở lên trong môi trường của Gateway và HPC. Script `backend-hpc/scripts/start_local_qlora.ps1` sinh khóa riêng cho phiên chạy local. Next.js local mặc định gọi Gateway `127.0.0.1:18087`. Ở AWS, Nginx tiếp tục định tuyến `/api/` tới Gateway trên EC2. Sau khi cấu hình, kiểm tra một lần đăng nhập, catalog model được xác thực và hoạt động tra cứu thực. Trước khi rollback mã Gateway cũ, cần đánh giá schema và dữ liệu mới. Mã cũ dùng khóa chính đơn nên không ghi được vào schema mới bằng câu SQL cũ.

## 5. Kết quả kiểm thử local

- Smoke test Gateway và toàn bộ 42 kiểm thử backend qua. Trong đó 13 ca API Gateway kiểm tra 401/403, hết hạn và thu hồi phiên, migration chạy lặp, lưu hai ngành, tách tiến độ, giữ nguồn/khóa và gửi ngữ cảnh đúng tài khoản sang HPC. Các ca này dùng SQLite tạm và phản hồi HPC có kiểm soát khi cần kiểm tra đường lưu thành công.
- Chạy `backend-hpc/tests/live_gateway_local.py` qua Next.js cổng 3000, Gateway 18087, HPC 8017 và Ollama thật. Hai tài khoản test bị chặn truy cập chéo. Qwen trả lời về kỹ năng từ hồ sơ Gateway qua SSE. Node HPC từ chối kết nối thiếu khóa nội bộ. Kiểm tra thu hồi phiên qua Next.js đạt.
- Một lần đánh giá bằng Qwen thật qua cổng 3000 trả đủ hai hướng Fullstack và Cloud/DevOps trong 10,0 giây. Đây là thời gian của một lượt chạy local.
- ChromaDB local có 264 đoạn cho chat và 0 bản ghi trong collection học phần dành cho lộ trình. API tạo lộ trình thật trả `503` và không ghi bản thay thế. Đường lưu lộ trình thành công đã được kiểm tra bằng API test; cần nạp học phần có nguồn để chạy sinh lộ trình thật.
- TypeScript đạt, 27 kiểm thử client liên quan đạt, 2 kiểm thử transport Joy 3 đạt. Bộ Vitest đầy đủ có 87/88 ca đạt. Ca `radarInvalidEvidence` mong mảng rỗng trong khi bộ chuyển đổi radar giữ một trục ở trạng thái `unknown`. Mã và test radar liên quan khớp bản trước thay đổi này.
- Các kiểm tra trên chạy local. Việc đăng ký mới vẫn dựa trên mã do người dùng khai cho tài khoản chưa có dữ liệu. Quy trình xác minh danh tính chính thức với VKU nằm ngoài phạm vi này.
