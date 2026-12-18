# Kết quả đánh giá Qwen fine-tune VKU

## So sánh trên 125 câu kiểm tra

Lần đánh giá `20261211T003030Z` dùng cùng mô hình nền Qwen2.5-7B-Instruct và cùng 125 câu hỏi. Mỗi câu được cung cấp sẵn cùng một đoạn từ bảng học phần VKU cho cả hai lượt chạy. Lượt thứ hai gắn adapter QLoRA `20261210T222659Z`.

| Chỉ số | Qwen gốc | Qwen + QLoRA VKU | Thay đổi |
| --- | ---: | ---: | ---: |
| Khớp cả mã và tên học phần | 116/125 (92,8%) | 121/125 (96,8%) | +4,0 điểm phần trăm |
| Khớp tên tài liệu và vị trí trích dẫn | 2/125 (1,6%) | 125/125 (100%) | +98,4 điểm phần trăm |
| Có nhắc mã học phần ngoài đoạn nguồn | 2/125 (1,6%) | 0/125 (0%) | −1,6 điểm phần trăm |

Chỉ số trích dẫn kiểm tra tên tài liệu và vị trí xuất hiện trong câu trả lời. Chỉ số mã ngoài nguồn bỏ qua metadata trích dẫn và chấp nhận các mã có trong đoạn nguồn.

## Dữ liệu và cách huấn luyện

- 1.200 ví dụ sinh từ bảng học phần VKU, gồm 955 train, 120 validation và 125 test. Chia theo mã học phần để một mã không xuất hiện ở nhiều tập. Tập test có 43 nhóm mã.
- QLoRA 4 bit NF4, LoRA rank 8, 3 epoch và 360 bước cập nhật trên RTX 4060 Laptop GPU 8 GB.
- Các ví dụ được kiểm tra tự động theo nội dung, vị trí và mã băm nguồn. Một số tài liệu có các dòng thuộc nhiều tập. Bộ câu hỏi chưa được người rà soát độc lập đánh giá.
- Bài kiểm tra đo khả năng trích xuất và ghi nguồn khi đã cung cấp bằng chứng. Chưa đo độ chính xác khi tự chọn công cụ, tìm đúng tài liệu, từ chối xác nhận khi thiếu nguồn hoặc tư vấn tổng quát.

## Demo riêng trên chat local

Trong lần kiểm tra lại câu AI2014 của Cử nhân CNTT VKU khóa 2023 qua cổng 3000, cả hai model tra đúng dòng nguồn và trả lời **Học sâu, 3 tín chỉ, học trước AI2013**. Qwen gốc ghi rõ ô Tiên quyết để trống và hoàn tất trong 10,7 giây. Fine-tune ghi “chưa xác minh được” và hoàn tất trong 70,1 giây. Đây là thời gian của một lượt chạy ở mỗi model, có tính cả luồng tra cứu và thời gian nạp model. Bản chat dùng hai runtime khác nhau và vị trí đoạn nguồn trong prompt được điều chỉnh cho adapter, nên phép đo này không cô lập ảnh hưởng của fine-tune.

## Hồ sơ để đối chiếu

- [Kết quả gốc theo từng câu (JSON)](../artifacts/vku-qlora-evaluation/20261211T003030Z.json)
- [Cấu hình và phiên bản huấn luyện](../artifacts/vku-qlora/20261210T222659Z/run_manifest.json)
- [Mã chấm tự động](../scripts/evaluate_vku_qlora.py)
- [Log thử AI2014 trên chat](../artifacts/vku-review/ai2014-chat-recheck.jsonl)
- [Nhật ký rà soát nguồn local](../data_sources/vku-curricula/review/LOCAL_REVIEW_LOG.md)

Các báo cáo gốc dưới `artifacts/` lưu trên máy local và nằm ngoài Git. Bảng tổng hợp ở đây nằm trong thư mục tài liệu dự án.
