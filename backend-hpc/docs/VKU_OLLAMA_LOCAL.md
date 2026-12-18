# Qwen fine-tune VKU trên Ollama local

## Bản v2 hiện tại

Launcher khai báo thêm MAJORMATCH_VKU_OLLAMA_MODEL_V2=majormatch-vku:v2-q4_k_m. Catalog kiểm tra tag Ollama trước khi giao diện cho chọn v2. Qwen gốc vẫn là mặc định. Nội dung xuất và số đo bên dưới mô tả bản đầu. [Bộ dữ liệu, cách chạy và kết quả v2](VKU_QLORA_V2_LOCAL_RESULTS.md).

## Tra cứu học phần

Khi câu hỏi nêu mã học phần, ngành và khóa tuyển sinh, HPC đọc trực tiếp dòng khớp trong kho VKU. Nếu thiếu dòng hoặc có nhiều bản chương trình phù hợp, chat yêu cầu làm rõ hoặc báo thiếu dữ liệu. Mỗi câu trả lời có nguồn xác minh được gắn vị trí tài liệu từ kho. Các câu hỏi khác vẫn đi qua bước chọn công cụ.

## Xuất và cấu hình

- Model nền là Qwen2.5-7B-Instruct, revision `a09a35458c702b33eeacc393d103063234e8bc28`. Adapter lấy từ lượt `20261210T222659Z`.
- Chạy `scripts/merge_vku_adapter.py BASE ADAPTER OUTPUT` bằng venv QLoRA. Script gộp theo shard Safetensors để giảm RAM đỉnh.
- Với llama.cpp `b13171` và các thư viện chuyển đổi trong venv, chạy `python convert_hf_to_gguf.py OUTPUT --outtype f16 --outfile majormatch-vku-f16.gguf` rồi `llama-quantize majormatch-vku-f16.gguf majormatch-vku-q4_k_m.gguf Q4_K_M 6`.
- Tạo Modelfile cạnh tệp GGUF với dòng `FROM ./majormatch-vku-q4_k_m.gguf`. Chạy `ollama create majormatch-vku:q4_k_m -f Modelfile.vku` và đặt `MAJORMATCH_VKU_OLLAMA_MODEL=majormatch-vku:q4_k_m` trên HPC. Đặt `OLLAMA_HOST` cho CLI và `OLLAMA_BASE_URL` cho HPC nếu dùng cổng local khác mặc định.
- Giữ hai ID model đang dùng trên giao diện. HPC ưu tiên tag Ollama của fine-tune khi đã cấu hình. Khi bỏ cấu hình tag, môi trường có thể dùng lại PEFT nếu đã cài đủ model và adapter.

Quy trình xuất dùng toàn bộ trọng số nền đúng revision và adapter đã huấn luyện. Các trọng số xuất và kết quả thô được lưu trong thư mục artifacts local.

## Kiểm thử local ngày 13/12/2026

- Ollama báo kiến trúc Qwen2, 7,6 tỷ tham số, lượng tử hóa `Q4_K_M`. Tệp GGUF có 4.683.073.632 byte, SHA-256 `e81d09c146ea4b3dde3d99be73f4c0dcc880a5ed57358ba3632d09e3df08610e`.
- `python tests/live_qwen_chat_comparison.py --output artifacts/vku-review/qwen-gguf-local-comparison.json` gửi cùng câu hỏi DE1001 qua cổng 3000. Mỗi model có một lượt nạp nguội và hai lượt đã nạp, kiểm tra bằng Ollama `/api/ps`. Đo từ lúc gọi API đến token đầu và đến khi SSE đóng, gồm tra cứu và sinh câu trả lời.

| Model | Token đầu nguội | Xong nguội | Token đầu đã nạp | Xong đã nạp |
| --- | ---: | ---: | ---: | ---: |
| Qwen gốc | 10,797 s | 11,297 s | 0,203–0,282 s | 0,781–0,813 s |
| Qwen fine-tune GGUF | 8,125 s | 11,187 s | 0,172–0,188 s | 3,265–3,375 s |

Cả 6 lượt bỏ bước phân loại bằng Qwen và trả lời đúng Tin học đại cương, 3 tín chỉ. Nguồn là CTĐT Quản trị kinh doanh khóa 2021, vị trí `body.table.4.row.4`. Fine-tune sinh thêm nội dung bảng nên mất thêm thời gian để hoàn tất ở lượt đã nạp. Giao diện gom dòng nguồn trùng. Kết quả chỉ mô tả câu hỏi thử trên một máy. Bộ kiểm thử backend vượt qua 43 bài.

## Đo lại sau khi rút gọn câu trả lời

Hai model Ollama dùng cùng cách đưa nguồn vào prompt. Với tra cứu theo mã, prompt giới hạn nội dung ở các trường được hỏi và Ollama dừng khi model bắt đầu chép bảng hoặc ghi nguồn. Backend thêm một trích dẫn xác minh ở cuối.

| Model | Token đầu nguội | Xong nguội | Token đầu đã nạp | Xong đã nạp |
| --- | ---: | ---: | ---: | ---: |
| Qwen gốc | 8,938 s | 9,453 s | 0,219–0,844 s | 0,719–1,344 s |
| Qwen fine-tune GGUF | 8,157 s | 9,329 s | 0,188–0,828 s | 1,016–1,593 s |

Cả 6 lượt DE1001 trả đúng tên và tín chỉ trong một câu, với đúng một nguồn ở cuối. Fine-tune hoàn tất lượt đã nạp trong 1,016–1,593 giây, so với 3,265–3,375 giây ở phép đo trước. Bộ test backend vẫn qua 43 bài. Kết quả SSE thô lưu local tại `artifacts/vku-review/qwen-gguf-concise-comparison.json`.

## Câu hỏi nhiều điều kiện và câu thiếu dữ liệu

Đo qua chat cổng 3000 trên cùng máy và cùng kho VKU. Mỗi model chạy một lượt cho mỗi câu khi đã nạp sẵn, lần lượt theo thứ tự bảng. Đối chiếu với bản Cử nhân CNTT VKU khóa 2023. Mỗi ô thời gian ghi **token đầu / toàn lượt**, đơn vị giây.

| Câu | Đáp án và nguồn cần có | Qwen gốc | Fine-tune GGUF |
| --- | --- | --- | --- |
| AI2014 có học trước, tiên quyết và song hành nào? | Học trước AI2013. Hai ô còn lại trống. Dòng 80. | Đủ ba mục. **1,328 / 3,078** | Đúng AI2013, bỏ sót hai ô trống. **1,282 / 1,719** |
| So sánh tín chỉ và học trước của AI2013, AI2014 | Cả hai 3 tín chỉ. AI2013 học trước AI2004, AI2014 học trước AI2013. Dòng 79 và 80. | Đúng đủ. **0,516 / 2,500** | Đúng đủ. **0,484 / 1,797** |
| AI2014 thuộc học kỳ nào? | Ô học kỳ trống. Dòng 80. | Đúng. **0,375 / 0,781** | Đúng, lặp lại kết luận. **0,438 / 1,141** |
| Mã thử ZZ99999 tên gì và có bao nhiêu tín chỉ? | Không có bản ghi đúng mã. Không suy đoán hoặc dẫn nguồn. | Từ chối xác nhận. **0,203 / 0,219** | Từ chối xác nhận. **0,156 / 0,156** |

Bản gốc đúng và đủ 4/4, fine-tune đúng và đủ 3/4 và đúng một phần ở câu còn lại. Cả hai hiện đúng một khối nguồn cuối ở 3/3 câu có bản ghi. Lượt thiếu mã do backend trả trực tiếp, không đo tốc độ sinh của model. Thông báo hiện tại diễn đạt rộng hơn kết quả thực tế vì khóa 2023 có tài liệu đã duyệt, chỉ thiếu mã được hỏi. Các số trên là quan sát mẫu nhỏ. Kết quả SSE lưu local tại `artifacts/vku-review/qwen-vku-challenge.json`.
