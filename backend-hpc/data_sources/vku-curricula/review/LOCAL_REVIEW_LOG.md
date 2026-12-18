# Rà soát dữ liệu VKU trên máy local

## Cử nhân CNTT khóa 2023

Ngày 12/12/2026, đối chiếu bản DOCX lưu trên máy với [bản tải từ Drive](https://drive.google.com/file/d/1hz_FxxpkIWn5lMjbEgk5QqYpZcSJ9Pe9/view). Hai bản có cùng SHA-256 `5414ceadbd44b8951a7888f3fb8a79cbb8132d6f94c61df3245d0e34eb39955e`. [Trang đào tạo VKU](https://daotao.vku.udn.vn/chuong-trinh-dao-tao/1.html) có mục CNTT khóa 2023. Tên văn bằng trong DOCX là Cử nhân Công nghệ thông tin.

- So lại toàn bộ 264 bản ghi theo đoạn và dòng bảng trong DOCX, gồm 170 bản ghi của bảng học phần. SHA-256 bản trích xuất khớp sổ nguồn.
- Dòng `a.60` (`body.table.3.row.80`) ghi AI2014, Học sâu, 2 tín chỉ lý thuyết và 1 tín chỉ thực hành. Cột Tiên quyết để trống, cột Học trước ghi AI2013. Dòng `a.59` ghi AI2013 là Học máy.
- Bản mô tả để trống số và ngày quyết định ban hành. Mã `7840201b` được giữ nguyên như trong file. Phê duyệt kỹ thuật chỉ áp dụng cho lần đánh giá local và nội dung có thể đối chiếu trong bản mô tả này.
- Tạo sổ duyệt local `K23_CNTT_BACHELOR.local.csv`, giữ nguyên sổ duyệt dùng chung. Đã tạo 264 đoạn trong ChromaDB local bằng BGE-M3. Hàng học phần có đúng mẫu cột được ghi rõ tên cột trong đoạn tra cứu. Mã môn chính xác được ưu tiên trước tìm theo ngữ nghĩa.
- Kiểm tra trực tiếp: câu hỏi nêu rõ Cử nhân tìm đúng dòng `body.table.3.row.80`. Câu hỏi nêu rõ Kỹ sư không lấy dòng từ bản Cử nhân.

Câu dùng để so sánh hai model: “Trong chương trình Cử nhân CNTT VKU khóa 2023, AI2014 tên gì, bao nhiêu tín chỉ? Bảng ghi gì ở hai cột Tiên quyết và Học trước? Hãy nêu nguồn.”

Lần chạy đầu qua chat local, cả hai model tra đúng đoạn và trả đúng tên, số tín chỉ. Qwen gốc phân biệt đúng hai cột và nêu AI2013 ở Học trước (14 giây). Fine-tune bỏ sót AI2013 (78 giây). Kết quả chi tiết ở `artifacts/vku-review/ai2014-chat-check.json`.

Sau khi chuyển bằng chứng sang đúng vị trí như prompt lúc huấn luyện, fine-tune cũng nêu AI2013 ở Học trước (70,1 giây) và diễn đạt cột Tiên quyết là “chưa xác minh được”. Qwen gốc ghi rõ ô trống (10,7 giây). Cả hai dẫn đúng dòng. Kết quả lần chạy lại ở `artifacts/vku-review/ai2014-chat-recheck.jsonl`. Đây là so sánh của một câu hỏi.

## Phần còn lại

Lệnh `python scripts/review_vku_extractions.py` chạy từ `backend-hpc`. Báo cáo từng file nằm tại `artifacts/vku-review/corpus-audit.json`. Phép đối chiếu kiểm tra SHA-256, phạm vi khóa/ngành trong bản trích xuất, nội dung DOCX theo vị trí, và từng trang PDF có lớp văn bản. Trang OCR hoặc trang trống cần kiểm tra bố cục và chữ gốc trước khi duyệt. Phép đối chiếu kỹ thuật không tự cấp trạng thái duyệt nguồn.

| Nhóm | Số file | Kết quả đối chiếu |
| --- | ---: | --- |
| DOCX, gồm file K23 ở trên | 56 | Toàn bộ 15.560 đoạn và dòng bảng khớp OOXML theo vị trí. |
| PDF có lớp văn bản trên mọi trang | 40 | Trích lại từ file gốc cho kết quả khớp sau chuẩn hóa Unicode và khoảng trắng. |
| PDF có trang OCR hoặc trống | 16 | Có 227 trang cần kiểm tra. Các trang có lớp văn bản trong nhóm này đều khớp. |
| DOC Quản trị kinh doanh 2021 | 1 | Đã chuyển sang DOCX bằng Wordconv và trích riêng 333 bản ghi, gồm 199 dòng bảng. Bản chuyển đổi và JSONL để trong thư mục artifact, chưa đưa vào chỉ mục. |

Cả 113 file gốc và 112 bản trích xuất hiện có trong sổ đều khớp SHA-256. Đã kiểm tra đủ số trang trong 56 PDF (1.118 trang). Xem [kết quả theo từng file](LOCAL_REVIEW_INVENTORY.md) hoặc báo cáo JSON để biết trang nào cần kiểm tra tiếp. Tám trang trống thuộc nhóm đã kiểm tra hình ảnh trước đó, có ghi trong [nhật ký thu thập](../DATA_COLLECTION_LOG.md).

### Các việc còn cần rà soát

- Đối chiếu 227 trang OCR hoặc trống với bản gốc, ưu tiên các bảng tín chỉ, tiên quyết và học phần tương đương. Tám trang trống đã có ghi nhận ở lần rà soát trước.
- Xác minh biến thể văn bằng, chuyên ngành và các mã còn mâu thuẫn trong [sổ đối chiếu mã chương trình](../PROGRAM_CODE_REVIEW.md). Kết quả khớp bản trích xuất không xác nhận các tài liệu cùng ngành và khóa có thể gộp.
- Đối chiếu bản QTKD 2021 vừa chuyển đổi với file DOC gốc và bản PDF cùng khóa trước khi xét đưa vào kho. Giữ các nguồn riêng.
- Chỉ file Cử nhân CNTT khóa 2023 đã được duyệt kỹ thuật và lập chỉ mục cho lần so sánh local này.
