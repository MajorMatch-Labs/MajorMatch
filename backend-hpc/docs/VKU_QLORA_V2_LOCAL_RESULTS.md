# Thử nghiệm QLoRA VKU v2 trên local

Ngày 13/12/2026. App tại cổng 3000, HPC tại 8017, Gateway tại 18080 và Ollama tại 11435.

## Huấn luyện và xuất model

- Tạo adapter mới từ Qwen2.5-7B-Instruct revision `a09a35458c702b33eeacc393d103063234e8bc28`, NF4, LoRA rank 8, 1 epoch, 6 bước optimizer trên RTX 4060 Laptop. Có 43 mẫu train gồm 24 mẫu học phần, 14 câu tư vấn chung và 5 mẫu xử lý thiếu bằng chứng, hỏi lại hoặc tách hai phần câu trả lời. Có 8 mẫu validation và 10 mẫu test học phần riêng trong bộ dữ liệu. So sánh live bên dưới dùng bộ 9 câu riêng, không phải lượt chấm 10 mẫu đó. Các mẫu học phần cũ được kiểm tra cơ học và lấy từ các split theo mã môn.
- Lượt đầu dừng trước train vì snapshot cache thiếu shard. Lượt kế tiếp nạp đủ trọng số local nhưng trainer chọn tokenizer sai. Lượt thành công dùng bốn shard gốc đã có sẵn và truyền tokenizer đúng revision trực tiếp vào trainer.
- Nạp trọng số mất khoảng 3 phút trong lượt nạp đủ đầu tiên. Trainer ghi 497,1 giây gồm đánh giá cuối epoch. Loss cuối epoch được in là 0,8606, lần đánh giá lặp ghi `NaN`. Cả 392 tensor adapter lưu ra đều hữu hạn và 196 ma trận LoRA B khác 0. Số loss này chưa đủ ổn định để chọn checkpoint dựa trên loss.
- Gộp theo shard, xuất FP16, lượng tử Q4_K_M và nạp tag `majormatch-vku:v2-q4_k_m`. Bản gốc dùng `qwen2.5:7b-instruct-q4_k_m`, bản cũ dùng `majormatch-vku:q4_k_m`.

## Thay đổi luồng chat

- Câu đăng ký tín chỉ tra quy chế đại học theo phạm vi của văn bản. Điều 7 khoản 5 của Quyết định 225/QĐ-ĐHVH ghi mốc 14–24 tín chỉ cho học kỳ chính, ngoại lệ khi còn dưới 14 tín chỉ và không đặt mức tối thiểu cho học kỳ phụ. Trường hợp hỏi kỳ/năm học cụ thể được ghi rõ mới đối chiếu quy chế chung. [Văn bản VKU](https://daotao.vku.udn.vn/uploads/2023/07/21/1689930617_Quy%20ch%E1%BA%BF%20%C4%91%C3%A0o%20t%E1%BA%A1o%20VKU.pdf#page=7)
- Nếu tra chương trình gặp nhiều văn bằng phù hợp, chat hỏi lại qua SSE. Prompt trả lời trực tiếp yêu cầu vào thẳng nội dung. Với fine-tune, backend cũng lọc đúng câu mở đầu “Dòng này do người dùng cung cấp.” nếu xuất hiện ở đầu câu trả lời trực tiếp và không nhận diện được đoạn dán. Vì cả hai fine-tune dùng cùng prompt và bộ lọc, kết quả dưới đây đo hành vi người dùng thấy qua chat.

## So sánh qua SSE trên cổng 3000

Mỗi model nhận cùng 9 câu qua API chat, tổng cộng 27 lượt hoàn tất. Thời gian theo giây từ lúc gửi yêu cầu đến hết stream, một lượt mỗi câu. Hai model đầu chạy khi ổ đĩa đang xuất bản v2. Lượt đầu có nạp model, các câu tra cứu có thể nạp thêm thành phần phục vụ truy vấn. Các số này không tách riêng tốc độ sinh token.

| Câu kiểm tra | Gốc | Fine-tune cũ | Fine-tune v2 |
| --- | ---: | ---: | ---: |
| Chuẩn bị Machine Learning | 49,09 | 34,81 | 10,73 |
| Đồ án Microservices | 4,66 | 3,23 | 5,38 |
| Cơ sở dữ liệu riêng cho từng dịch vụ | 2,31 | 2,42 | 2,30 |
| DE1001, QTKD K21 | 14,12 | 9,78 | 2,25 |
| AI2014, học trước và tiên quyết | 2,26 | 2,72 | 1,33 |
| Mã thiếu dữ liệu ZZ9999 | 0,14 | 0,19 | 0,14 |
| AI2014, tiên quyết và tự ôn | 1,67 | 1,75 | 1,80 |
| Số tín chỉ tối thiểu mỗi kỳ | 0,11 | 0,11 | 0,06 |
| Tín chỉ tối thiểu kỳ phụ | 0,14 | 0,05 | 0,02 |

- **Câu chung.** Không có câu mở đầu giả về đoạn người dùng gửi trong 9 câu trả lời chung. V2 trả lời câu Machine Learning có cấu trúc rõ hơn bản cũ. Cả ba vẫn có chỗ giải thích chung chung, chẳng hạn lý do chính khi tách dữ liệu theo dịch vụ.
- **DE1001.** Cả ba trả đúng Tin học đại cương, 3 tín chỉ, nguồn cuối câu một lần.
- **AI2014.** Gốc và v2 trả đúng AI2013 là môn học trước, cột tiên quyết không ghi. Bản cũ bỏ sót môn học trước trong câu hỏi trực tiếp. Ở câu hỏi kết hợp, bản gốc và cũ có gợi ý ôn liên quan AI2013. V2 đưa thêm số tín chỉ ngoài câu hỏi và bỏ phần tự ôn.
- **Câu thiếu dữ liệu và quy chế.** Backend trả câu chưa xác minh cho ZZ9999. Hai câu quy chế trả nguồn Điều 7 khoản 5, không yêu cầu chọn Cử nhân/Kỹ sư. Các lượt này kiểm tra logic backend chung.
- **Kết luận cho lượt thử.** V2 có cải thiện so với bản cũ ở câu Machine Learning và câu AI2014 trực tiếp. Kết quả câu kết hợp chưa đạt. Giữ Qwen gốc làm mặc định và v2 là lựa chọn thử nghiệm. Một epoch đủ cho lượt thử đầu tiên. Nên bổ sung ví dụ câu kết hợp và đánh giá lại trên bộ câu độc lập trước khi chọn epoch hay lượt train tiếp theo.

Dữ liệu thô local ở `backend-hpc/artifacts/vku-qlora/v2-comparison.json`. Training và export có log trong thư mục artifacts, run `20261213T023652Z`. Chạy lại bằng `python tests/live_qwen_v2_comparison.py --output artifacts/vku-qlora/v2-comparison-fresh.json` từ backend với ba tag đã nạp. TypeScript và Python compile đã qua.
