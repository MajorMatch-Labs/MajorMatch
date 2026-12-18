# Luồng hoạt động của hệ thống MajorMatch

Đối chiếu mã nguồn ngày 13/12/2026 trên nhánh `fix/longnhat-w9-cv-evidence-extraction`, gồm commit `65e26cc` và các thay đổi thử nghiệm Qwen/RAG trong workspace. Các mục ghi **local** mô tả cấu hình thử trên máy phát triển. Kiến trúc AWS bên dưới lấy từ cấu hình triển khai trong repo, chưa xác nhận các dịch vụ AWS đang chạy tại thời điểm viết.

## 1. Hệ thống giải quyết bài toán gì?

Người học đăng nhập, tùy chọn tải CV hoặc bảng điểm PDF, rồi trả lời 10 câu RIASEC và chọn các hướng nghề quan tâm. MajorMatch gợi ý và so sánh những hướng đã chọn. Từ kết quả, người học có thể yêu cầu lộ trình ba giai đoạn, theo dõi tiến độ, hoặc dùng trợ lý AI để hỏi về kiến thức chung, hồ sơ cá nhân và chương trình đào tạo VKU.

Ba nguồn dữ liệu phục vụ ba mục đích khác nhau.

| Dữ liệu | Vai trò | Ví dụ |
| --- | --- | --- |
| Hồ sơ người học | Làm căn cứ cá nhân hóa | Môn và điểm ghi trong bảng điểm, kỹ năng trích từ CV, câu trả lời RIASEC, tiến độ lộ trình |
| Tham chiếu định hướng nghề | Xác định tập hướng nghề ứng viên và kỹ năng đối chiếu | `career_tag_id`, `CAREER_TAG_TO_MAJOR_MAP`, `MAJOR_BENCHMARKS` |
| Tài liệu chương trình VKU | Kiểm chứng thông tin chính thức cho lộ trình và chat | Khóa tuyển sinh, loại văn bằng, học phần, số tín chỉ, cột Tiên quyết/Học trước/Song hành |

Định hướng nghề dùng khảo sát dự án theo nhóm RIASEC và benchmark nội bộ. O*NET và ESCO đã được ghi trong hồ sơ nguồn cho hướng phát triển, còn dữ liệu nghề có phiên bản và bảng ánh xạ đã rà soát chưa được nạp vào pipeline đang chạy. Điểm phần trăm trên thẻ là ước lượng tương đối của hệ thống. [Hồ sơ nguồn nghề nghiệp](../../backend-hpc/data_sources/international-career/README.md), [mã gợi ý](../../backend-hpc/recommendation_service.py).

## 2. Ba node vật lý và ba repo con

Monorepo `MajorMatch` chứa ba thư mục tương ứng với ba repo con. Repo là nơi quản lý mã. Node là máy hoặc môi trường chạy dịch vụ. Ví dụ, `cloud_gateway.py` nằm trong repo backend nhưng trong cấu hình AWS lại chạy trên EC2.

| Node triển khai | Thành phần chạy | Trách nhiệm | Mã nguồn liên quan |
| --- | --- | --- | --- |
| **AWS EC2** | Nginx HTTPS, Next.js standalone/Docker, FastAPI Cloud Gateway, SQLite WAL | Nhận yêu cầu trình duyệt, phục vụ web, xử lý dữ liệu tài khoản và tiến trình, chuyển các tác vụ tính toán về HPC | [`client/`](../../client/README.md), [`cloud_gateway.py`](../../backend-hpc/cloud_gateway.py), [cấu hình HTTPS](../../gateway-infra/nginx/conf.d/majormatch_ssl.conf) |
| **Joy 3 Edge** | Ubuntu trong Termux/proot, SSH tunnel, Python HTTP dispatcher | Nối EC2 với máy HPC trong mạng riêng, chuyển tiếp yêu cầu và luồng SSE, ghi log định tuyến | [`joy3_edge_node.py`](../../gateway-infra/scripts/joy3_edge_node.py), [hướng dẫn Joy 3](../../gateway-infra/docs/JOY3_SETUP.md) |
| **Private HPC** | FastAPI/Uvicorn, bộ đọc PDF/OCR, logic định hướng, ChromaDB, Ollama, Qwen và tiến trình PEFT khi bật | Bóc tách minh chứng, tạo gợi ý và lộ trình, tra cứu nguồn VKU, suy luận AI, phát sự kiện SSE | [`main.py`](../../backend-hpc/main.py), [`rag_service.py`](../../backend-hpc/rag_service.py), [`database.py`](../../backend-hpc/database.py) |

| Thư mục trong monorepo | Repo độc lập | Phạm vi |
| --- | --- | --- |
| `client/` | `majormatch-client` | Trang Next.js, thành phần giao diện, Zustand, API adapter, các bài kiểm thử web |
| `backend-hpc/` | `majormatch-backend-hpc` | API HPC, Cloud Gateway, SQLite, logic AI, script nguồn VKU, huấn luyện và đánh giá |
| `gateway-infra/` | `MajorMatch-Cloud-Infra` | Cấu hình Nginx/Cloudflare, Docker hạ tầng, dispatcher và hướng dẫn mạng |

### Đường đi trong cấu hình AWS và Joy 3

```mermaid
flowchart LR
    B[Trình duyệt]
    subgraph EC2[AWS EC2]
        N[Nginx HTTPS 443]
        W[Next.js 3000]
        G[Cloud Gateway 8001]
        D[(SQLite Cloud)]
        E[Đầu tunnel 8000]
    end
    J[Joy 3 dispatcher 18080]
    subgraph H[Private HPC]
        A[FastAPI 8000]
        C[(ChromaDB)]
        Q[Ollama hoặc PEFT]
        L[(SQLite HPC)]
    end
    B -->|HTTPS| N
    N -->|Trang web| W
    N -->|/api/*| G
    G <-->|Tài khoản, khảo sát, lịch sử và tiến độ| D
    G -->|Yêu cầu tính toán| E
    E <-->|SSH reverse tunnel| J
    J <-->|Tailscale hoặc LAN| A
    A <--> C
    A <--> Q
    A <--> L
```

1. Trình duyệt gọi một origin. Nginx gửi trang và tài sản web tới Next.js cổng `3000`, gửi `/api/*` tới Cloud Gateway cổng `8001` trên EC2. Location `/api/` của cấu hình HTTPS tắt buffering và đặt read timeout `300s`.
2. Gateway tự phục vụ các thao tác lưu/đọc SQLite như tài khoản, khảo sát, lịch sử chat và tiến độ đã lưu. Với upload PDF, đánh giá, sinh lộ trình và chat, Gateway gọi `HPC_BASE_URL`. Giá trị mặc định trên gateway là loopback cổng `8000`, phù hợp với đầu SSH tunnel phía EC2.
3. Joy 3 chủ động mở SSH tới EC2. Forward ngược nối EC2 `8000` tới dispatcher Joy 3 `18080`. Script cũng thiết lập forward cục bộ Joy 3 `8001` tới gateway EC2 `8001`. Handler Python hiện tại chuyển tiếp các request đi qua nó về HPC, dù log và chú thích cũ có nhắc tới nhánh cơ sở dữ liệu riêng. Dispatcher kiểm tra `/docs` khi khởi động để chọn địa chỉ HPC qua Tailscale hoặc Wi-Fi.
4. HPC xử lý yêu cầu. JSON đi ngược về Gateway và trình duyệt. Đối với SSE, Joy 3 đọc và flush từng chunk, Gateway chuyển tiếp bytes và Nginx chuyển tiếp tới trình duyệt. Một chunk mạng có thể chứa nhiều token hoặc chỉ một phần sự kiện.

Một cấu hình Edge khác trong repo dùng Nginx và Cloudflare Tunnel bằng Docker Compose. Cấu hình đó có các location và timeout khác, trong đó location SSE riêng còn dùng `/api/v1/roadmap/chat` đời trước. Khi chẩn đoán, cần đối chiếu đúng cấu hình đang chạy với endpoint hiện tại `/api/v1/chat/stream`. [Cấu hình Edge](../../gateway-infra/nginx/conf.d/majormatch_gateway.conf), [Compose](../../gateway-infra/docker/docker-compose.infra.yml).

### Đường đi khi thử trên một máy

```text
Trình duyệt :3000 → Next.js → Cloud Gateway :18080 → FastAPI HPC :8017
                                                      ├─ Ollama :11435
                                                      ├─ worker PEFT/QLoRA trên GPU
                                                      └─ ChromaDB và SQLite HPC
```

Các cổng trên là tham số của lần thử local ngày 13/12. Launcher có giá trị mặc định khác cho Gateway và Ollama. Next.js dùng NEXT_PUBLIC_API_URL để chuyển request về Gateway và có route riêng để chuyển SSE. HPC truy xuất ChromaDB và có thể dùng kho local khi không kết nối được server Chroma. [Lệnh chạy](../README.md#chạy-nhanh-trên-windows), [Next.js](../../client/next.config.mjs), [route SSE](../../client/src/app/api/v1/chat/stream/route.ts).

## 3. Node Client và trạng thái người học

| Trang | Người học làm gì | Trạng thái hoặc dữ liệu cần |
| --- | --- | --- |
| `/` | Vào hệ thống, mở đăng nhập hoặc đăng ký | Thông tin phiên trong `useAuthStore` |
| `/upload` | Tải PDF, xem kỹ năng phát hiện, chọn hướng và trả lời khảo sát | Hồ sơ trích xuất, 10 câu trả lời, 1–5 thẻ quan tâm |
| `/result` | So sánh các hướng, xem radar và minh chứng, bấm tạo lộ trình | Kết quả đánh giá khớp hồ sơ và lựa chọn hiện tại |
| `/roadmap` | Chuyển hướng, tạo lại lộ trình, tích đầu việc đã hoàn thành | Lộ trình theo `major_id`, `completed_items`, điểm tiến độ |
| `/chat` | Chọn model nếu có, mở phiên chat, xem tiến trình và nguồn | Model khả dụng, phiên, hướng đang xét, hồ sơ liên quan |
| `/profile` | Xem hoặc chỉnh thông tin và nạp lại trạng thái học tập | `full-state` và danh sách phiên chat từ API |
| `/admin` | Xem thống kê, trạng thái, bản ghi, nhật ký, backup và export | API quản trị của Gateway yêu cầu Bearer token và quyền admin |

`ApiService` chuẩn hóa request/response HTTP. `useProfileStore` giữ hồ sơ đã trích xuất, lựa chọn, kết quả, lộ trình và tiến độ. Một phần state được persist vào local storage cho phiên trình duyệt. Khi minh chứng hoặc lựa chọn thay đổi, store xóa kết quả phụ thuộc. Khi một request phân tích quay về, store so snapshot của tài khoản, khảo sát, môn và kỹ năng với thời điểm gửi để tránh hiển thị kết quả đã lỗi thời. Chat kiểm tra định danh request và ngữ cảnh trước khi nhận token, hoàn tất hoặc xử lý dữ liệu đến trễ. [Client API](../../client/src/services/api.ts), [profile store](../../client/src/stores/useProfileStore.ts), [auth store](../../client/src/stores/useAuthStore.ts), [chat component](../../client/src/components/chat/StreamingChatBox.tsx).

## 4. Luồng hồ sơ và khảo sát

### Tài khoản và nạp lại dữ liệu

Đăng ký và đăng nhập gọi `/api/v1/auth/register` và `/api/v1/auth/login`. Ở đường AWS, Gateway kiểm tra tài khoản bằng bảng `users` trên EC2 rồi trả thông tin người dùng và token. UI dùng `student_id` để tải hồ sơ hoặc gửi yêu cầu nghiệp vụ. Trang hồ sơ gọi `/api/v1/user/{student_id}/full-state` và `/api/v1/chat/sessions/{student_id}`. HPC có bộ route và SQLite riêng phục vụ đường chạy trực tiếp. [Gateway](../../backend-hpc/cloud_gateway.py), [HPC](../../backend-hpc/main.py), [trang hồ sơ](../../client/src/app/profile/page.tsx).

### Tải CV hoặc bảng điểm

1. UI gửi `multipart/form-data` tới `POST /api/v1/profile/upload-transcript`. Có thể gửi `student_id` để liên kết bản trích xuất với hồ sơ. File ở tính năng này vẫn là PDF, bao gồm CV nhiều bố cục hoặc ngôn ngữ khác nhau.
2. Gateway và HPC kiểm tra giới hạn **10 MiB**, hậu tố `.pdf` và chữ ký `%PDF` trong phần đầu file. Bộ đọc HPC giới hạn 1–20 trang, từ chối PDF hỏng hoặc có mật khẩu cần mở khóa.
3. HPC chuyển việc đọc tài liệu sang thread pool. `pypdf` và `pdfplumber` lấy lớp chữ từng trang. Trang thiếu chữ đọc được dùng OCR qua Tesseract. Parser chuẩn hóa văn bản và loại một số thông tin định danh trước khi nhận dạng dữ kiện.
4. Parser nhận diện dòng học phần, điểm, tín chỉ, GPA thang 4 và kỹ năng theo từ điển/ánh xạ. Nếu thấy các dòng môn hợp lệ nhưng thiếu GPA ghi rõ, parser có thể tính trung bình có trọng số theo tín chỉ của các dòng đó. CV đọc được vẫn có thể trả hồ sơ hợp lệ khi thiếu các trường học tập. Khi thiếu căn cứ, GPA là `null`, danh sách môn và kỹ năng có thể rỗng, tổng tín chỉ để `0` trong cấu trúc kèm `missing_fields` và cảnh báo để UI hiển thị “Chưa có dữ liệu”. `0` ở trường tín chỉ trong tình huống đó là giá trị biểu diễn thiếu dữ liệu.
5. HPC trả `profile_data`, `extraction_method`, `missing_fields` và `warnings`. Gateway ghi các trường có cấu trúc nếu có mã người học. UI cập nhật hồ sơ sau phản hồi hợp lệ và cho bấm mở danh sách kỹ năng đã phát hiện. Lỗi mạng, OCR hoặc file không đọc được hiện thông báo thay vì tạo nội dung mẫu để thay hồ sơ.

Trong đường AWS, PDF gốc đi qua Gateway và Joy 3 trước khi được bóc tách ở HPC. Dữ liệu trích xuất có thể được lưu ở cả Gateway và HPC do hai lớp có thao tác ghi riêng. [API upload](../../backend-hpc/main.py), [parser](../../backend-hpc/parser.py), [Gateway upload](../../backend-hpc/cloud_gateway.py), [dropzone](../../client/src/components/upload/FileDropzone.tsx).

### Khảo sát RIASEC

UI thu 10 lựa chọn thang 1–5, tính sáu nhóm Realistic, Investigative, Artistic, Social, Enterprising, Conventional theo cấu hình câu hỏi và lấy mã nhóm nổi trội để trình bày. Tiến trình có thể ghi riêng bằng `POST /api/v1/survey/riasec` và tải lại bằng `GET /api/v1/survey/riasec/{student_id}`. Khi phân tích, store kiểm tra đủ 10 câu, 1–5 hướng hợp lệ và giá trị số hợp lệ. PDF là đầu vào tùy chọn. [Tính điểm RIASEC](../../client/src/modules/ingestion/utils/riasecScoring.ts), [thành phần khảo sát](../../client/src/components/upload/RiasecSurvey.tsx).

## 5. Luồng định hướng và kết quả

1. Client gửi `POST /api/v1/assessment/calculate-match` với sáu điểm RIASEC, các `target_career_tags`, mã môn/điểm hữu dụng và `detected_skills`. Gateway chuyển tiếp sang HPC. Endpoint hiện gọi `generate_ai_assessment`.
2. Backend lấy tập `major_id` ứng viên của từng tag từ bảng ánh xạ nội bộ. Sáu hướng giao diện gồm AI/Data, Web Fullstack, Cloud/DevOps, An toàn thông tin, Mobile và IoT/Nhúng. HPC gửi Qwen yêu cầu JSON cho từng lĩnh vực. Mỗi mục phải giữ đúng `career_tag_id`, `major_id` thuộc tập cho phép, giải thích dựa vào minh chứng và điểm trong khoảng 0–100. Nếu kết quả sai cấu trúc hoặc phạm vi, backend thử sửa một lần rồi trả lỗi nếu vẫn sai.
3. Backend kết hợp điểm được Qwen đề xuất với radar và đối chiếu kỹ năng tính từ minh chứng. `MLEngine` vector hóa dữ liệu môn/điểm và kỹ năng để tạo dữ liệu radar. Hàm cosine/trọng số `process_skill_assessment` và các script huấn luyện ML dưới `backend-hpc/ml` nằm trong repo, nhưng endpoint này hiện gọi luồng Qwen. Không nên mô tả điểm xếp hạng hiện tại là kết quả của công thức cosine cũ hoặc model ensemble đã triển khai.
4. Khi chưa tải hồ sơ hoặc chưa có môn/kỹ năng, hệ thống vẫn có thể phân tích sở thích và RIASEC. Điểm radar cá nhân ở trạng thái thiếu minh chứng có giá trị `null`. Một kỹ năng không xuất hiện trong CV chỉ cho biết hồ sơ chưa cung cấp minh chứng.
5. Mỗi `career_tag_id` có một thẻ kết quả riêng. Hai hướng có thể cùng `major_id` khi dùng chung chương trình tham chiếu. Ví dụ, Mobile và Web Fullstack có thể dùng chung hồ sơ kỹ thuật phần mềm, nhưng UI vẫn giữ hai thẻ, phần giải thích và thứ hạng theo tag. Lộ trình đang được đánh khóa theo `major_id`, vì vậy hai thẻ cùng chương trình có thể mở cùng lộ trình. Kết quả trả về và bản lưu có nhãn nguồn, model và căn cứ phân tích.

[Luồng gợi ý](../../backend-hpc/recommendation_service.py), [ánh xạ và vector hóa](../../backend-hpc/ml_engine.py), [trang kết quả](../../client/src/app/result/page.tsx).

## 6. Luồng tạo và theo dõi lộ trình

1. Khi bấm **Tạo lộ trình** hoặc **Tạo lại lộ trình**, frontend gửi `target_major_id`, `curriculum_cohort_year`, kỹ năng còn cần bổ sung, mã môn trong hồ sơ và điểm khởi điểm nếu có. Store hiện suy năm khóa từ hai chữ số đầu mã sinh viên. Giao diện lộ trình trình bày ba giai đoạn, không yêu cầu chọn học kỳ hiện tại.
2. HPC tra kho `vku_official_curricula_v1` theo chương trình và khóa. Khi thiếu học phần đã xác minh hoặc kết quả gắn CTĐT không qua kiểm tra, HPC thử sinh lộ trình nghề nghiệp tổng quát từ mô hình và thông tin kỹ năng. Bản tổng quát có `roadmap_basis=general_career`, không chứa học phần hay nguồn VKU được gán giả.
3. HPC đưa các bản ghi truy xuất và hồ sơ liên quan vào prompt rồi gọi Ollama `/api/generate` dưới semaphore GPU. Lộ trình hiện dùng model `OLLAMA_MODEL_NAME` của Ollama. Nút so sánh Qwen gốc/fine-tune thuộc chat.
4. Backend chỉ chấp nhận kết quả đúng ba giai đoạn. Mã môn phải có trong tập truy xuất và không được lặp giữa các giai đoạn. Tên, số tín chỉ và kỹ năng gắn với môn phải khớp dữ liệu đã nạp. Cờ tiên quyết được tính bằng các mã đã truyền và điều kiện ghi trong nguồn. Client hiện truyền mã các môn có trong hồ sơ, nên cờ này phụ thuộc chất lượng danh sách đầu vào. Đồ án và chứng chỉ là phần gợi ý học tập. API trả các học phần, mốc kỹ năng, nguồn, thông tin khóa và điểm khởi tạo. `phases` và `semesters` duy trì tương thích DTO.
5. UI lưu lộ trình theo ngành trong Zustand. Tích một đầu việc khiến UI tính điểm tiến độ theo `điểm khởi đầu + tỷ lệ đầu việc đã tích × (100 − điểm khởi đầu)`, cập nhật biểu đồ và gửi `POST /api/v1/roadmap/{student_id}/progress`. Đây là thước đo tiến độ của sản phẩm. Tích checklist không tạo minh chứng điểm số hoặc tín chỉ chính thức.

**Phạm vi lưu hiện tại.** Gateway lưu theo khóa `(student_id, target_major_id)`, cùng khóa tuyển sinh, nguồn, loại căn cứ và tiến độ. Client đồng bộ các bản theo ngành từ Gateway. Chỉ số checklist đo tiến độ trong sản phẩm.

[Roadmap API và kiểm tra nguồn](../../backend-hpc/rag_service.py), [trang lộ trình](../../client/src/app/roadmap/page.tsx), [store](../../client/src/stores/useProfileStore.ts), [Cloud Gateway](../../backend-hpc/cloud_gateway.py).

## 7. Luồng trợ lý AI

### Model, ngữ cảnh và công cụ

- **Qwen 2.5 7B gốc** dùng Ollama qua `/api/chat`. Tag mặc định là `qwen2.5:7b-instruct-q4_k_m` và có thể cấu hình. Endpoint thử nghiệm `GET /api/v1/chat/models` kiểm tra tag Ollama qua `/api/tags`.
- **Fine-tune VKU v1 và v2.** Hai bản thử local dùng GGUF Q4_K_M trên Ollama với tag riêng. V1 có phương án chạy PEFT khi cấu hình đủ file và không đặt tag Ollama. V2 được đào tạo từ Qwen gốc bằng tập pilot hỗn hợp. Catalog kiểm tra tag trước khi cho chọn. [Kết quả v2](../../backend-hpc/docs/VKU_QLORA_V2_LOCAL_RESULTS.md).
- Với luồng thông thường, model đã chọn trả A, B hoặc C và backend thực thi công cụ. Câu có đủ mã học phần, ngành và khóa có thể tra trực tiếp. Câu về giới hạn đăng ký tín chỉ đi qua nguồn quy chế đã xác minh. Câu đếm học phần năm nhất cần bảng đầy đủ đúng phạm vi.

| Lựa chọn Qwen | Backend làm gì | Ví dụ |
| --- | --- | --- |
| `A` | Chuẩn bị câu trả lời trực tiếp, có thể lấy phần hồ sơ liên quan | “Nên chuẩn bị gì trước khi học Machine Learning?” hoặc “CV của tôi có kỹ năng nào?” |
| `B` | Tra chương trình VKU rồi trả dữ kiện theo nguồn, hoặc báo chưa xác minh nếu thiếu | “AI2014 có bao nhiêu tín chỉ trong Cử nhân CNTT khóa 2023?” |
| `C` | Tra VKU cho phần chính thức, kèm tư vấn chung hoặc cá nhân | “AI2014 có môn học trước nào và tôi nên tự ôn gì?” |

Trình duyệt gửi câu hỏi, model và phạm vi cần tra. Gateway kiểm phiên sinh viên, xây ngữ cảnh từ hồ sơ, khảo sát và lộ trình của tài khoản, rồi chuyển phần cần thiết sang HPC. HPC lọc ngữ cảnh theo câu hỏi. Lịch sử hiển thị theo phiên, còn prompt không tự đính kèm toàn bộ hội thoại.

### Tra cứu và streaming

```mermaid
sequenceDiagram
    participant U as Client chat
    participant G as Gateway và Joy 3
    participant H as FastAPI HPC
    participant Q as Qwen đã chọn
    participant C as ChromaDB
    U->>G: POST /api/v1/chat/stream
    G->>H: Chuyển tiếp yêu cầu
    H-->>U: SSE tiến trình chờ GPU
    opt Câu hỏi cần model chọn cách xử lý
        H->>Q: Chọn A, B hoặc C
    end
    alt B hoặc C và có đủ phạm vi
        H->>C: Lọc khóa, chương trình, văn bằng và nguồn duyệt
        C-->>H: Đoạn nguồn có tên tài liệu và vị trí
    else Thiếu chương trình hoặc khóa cho tra cứu
        H-->>U: Câu hỏi bổ sung phạm vi
    else A
        Note over H: Lấy phần hồ sơ liên quan nếu cần
    end
    opt Có đủ ngữ cảnh để sinh tiếp
        H->>Q: Câu hỏi và ngữ cảnh phù hợp
        Q-->>H: Token phản hồi
        H-->>G: SSE progress, message, done hoặc error
        G-->>U: Chuyển từng chunk SSE
    end
```

1. Với `B` hoặc `C`, backend xác định chương trình/khóa. Nếu câu chỉ rõ văn bằng, truy vấn dùng bộ lọc Cử nhân hoặc Kỹ sư. Với một mã học phần nhận dạng được, backend ưu tiên khớp mã trong phạm vi trước. Khi cần tìm theo nội dung, backend tạo embedding BGE-M3 qua Ollama và truy vấn vector cùng bộ lọc. Luồng chat lấy tối đa bốn đoạn vào lần tra cứu, mỗi đoạn gửi vào prompt giới hạn 1.200 ký tự.
2. Prompt phân biệt tài liệu đã rà soát, đoạn do người dùng dán và lời khuyên. Khi nguồn thiếu, `B` trả thông báo chưa xác minh, còn `C` có thể tiếp tục phần tư vấn chung. Với câu hỏi đếm môn năm nhất, công cụ đọc một bảng đã duyệt đủ dòng và đếm theo cột học kỳ, tách học phần bắt buộc và tự chọn. Nếu không tìm được một bảng đầy đủ, hệ thống thông báo chưa xác minh. Vài đoạn tương đồng trả về từ tìm kiếm ngữ nghĩa không đủ để kết luận tổng.
3. Ollama giữ model đang dùng khi đủ VRAM. Đổi model hoặc chạy embedding có thể cần giải phóng và nạp lại model. Với câu hỏi trực tiếp, prompt yêu cầu trả lời thẳng và backend lọc câu mở đầu thừa đã ghi nhận ở fine-tune.
4. HPC phát các sự kiện nghiệp vụ `progress`, token `message` và dấu kết thúc hoặc lỗi. UI dùng `SseLineBufferParser` để đọc khung SSE dù một sự kiện bị cắt ở ranh giới chunk. Nút **Dừng** abort request phía client, giữ đoạn đã nhận và ngăn callback cũ cập nhật phiên khác. Client chỉ coi lượt hoàn tất khi có tín hiệu `done`. Kết thúc kết nối đơn thuần được báo là gián đoạn.
5. Bubble hiển thị hoạt động hiện tại, còn **Chi tiết các bước** liệt kê các mốc thực tế như chờ GPU, chọn công cụ, tìm nguồn và sinh phản hồi. Sau khi nhận đủ, client hiện thời gian từ lúc gửi tới lúc hoàn tất. Bộ hiển thị gom trích dẫn dạng chuẩn vào cuối. Thời gian và các mốc này thuộc state của lượt trên client. API lịch sử hiện chủ yếu lưu vai trò, nội dung, phiên và thời điểm tạo.

[Điều phối model](../../backend-hpc/chat_models.py), [RAG và SSE](../../backend-hpc/rag_service.py), [controller SSE](../../client/src/modules/advisor/services/sseStreamController.ts), [đọc khung SSE](../../client/src/modules/advisor/utils/sseParser.ts).

## 8. Nguồn VKU, lập chỉ mục và fine-tune

### Từ tài liệu đến hai kho truy xuất

1. Các script `collect_vku_sources.py` và `collect_vku_drive_sources.py` thu nguồn từ danh mục đào tạo VKU/PDF và thư mục Drive. Chương trình, khóa, tên tài liệu, URL và SHA-256 được ghi trong manifest.
2. `extract_vku_pages.py` và `extract_vku_drive_documents.py` tách PDF theo trang hoặc DOCX theo đoạn/dòng bảng. Bản ghi giữ vị trí như `body.table.3.row.80`. Kết quả OCR, bản thiếu văn bằng rõ ràng hoặc mã chương trình mâu thuẫn cần đối chiếu trước khi duyệt. Việc file khớp checksum mới xác nhận tính toàn vẹn của bản lưu.
3. `build_vku_review_manifest.py` tổng hợp sổ nguồn. `index_vku_documents.py` kiểm tra trạng thái `approved`, băm tài liệu gốc và bản trích xuất, bổ sung metadata rồi tạo embedding để nạp kho tài liệu chat. Với mẫu bảng học phần nhận diện được, script gắn nhãn riêng Tiên quyết, Học trước, Song hành và giữ dấu hiệu ô trống.
4. `import_vku_curriculum.py` là luồng nhập riêng cho lộ trình. Nó nhận CSV học phần chuẩn hóa có năm khóa, mã chương trình, mã môn, tín chỉ, liên kết nguồn và vị trí. Dữ liệu này được upsert vào kho lộ trình.

| Collection | Dữ liệu | Luồng sử dụng |
| --- | --- | --- |
| `vku_curriculum_documents_v1` | Đoạn văn và dòng bảng đã duyệt, nguồn, locator, chương trình, khóa, văn bằng và mã môn nếu xác định được. Embedding BGE-M3. | Trợ lý chat |
| `vku_official_curricula_v1` | Học phần đã chuẩn hóa, tín chỉ, kỹ năng, tiên quyết và nguồn theo mã chương trình/khóa | Tạo lộ trình và API curriculum trực tiếp ở HPC |

Ở lần kiểm tra local đã ghi log, bản **Cử nhân CNTT VKU khóa 2023** có 264 đoạn được lập chỉ mục, trong đó 170 dòng thuộc bảng học phần. Mã `AI2014` ở dòng `a.60`, vị trí `body.table.3.row.80`, tên **Học sâu**, tổng 3 tín chỉ. Ô Tiên quyết để trống và ô Học trước ghi `AI2013`. Có 113 tài liệu gốc trong đợt thu thập, còn nhiều tài liệu đã trích xuất cần xác minh trang OCR, loại văn bằng và mã chương trình. Độ phủ của kho chat phải đọc từ manifest duyệt và collection thực tế, không suy từ số file tải được. Dữ liệu đã nạp local cần được triển khai lại đúng kho khi đổi host. [Nhật ký rà soát local](../../backend-hpc/data_sources/vku-curricula/review/LOCAL_REVIEW_LOG.md), [hồ sơ nguồn](../../backend-hpc/data_sources/vku-curricula/README.md). Đợt mở rộng ngày 13/12 đã nạp 4.703 bản ghi học phần và 14.895 đoạn chat, sau đó bổ sung 113 học phần và 349 đoạn. Phụ lục tương đương đã nạp riêng, hiện chưa được chat theo ngành và khóa tự truy vấn. [Đợt nạp và hậu kiểm](../../backend-hpc/docs/VKU_ROADMAP_DRIVE_INGESTION_LOG.md).

Đối chiếu toàn bộ bảng ở `body.table.3.row.1–170` cho thấy 15 học phần bắt buộc được ghi ở hai học kỳ đầu, gồm 7 học phần ở kỳ 1 và 8 ở kỳ 2. Bảng liệt kê thêm một học phần tự chọn được gán kỳ 2. Các dòng thiếu học kỳ nằm ngoài phép đếm này. `body.table.2.row.1` chỉ ghi tên chương trình. [Bản mô tả Cử nhân CNTT khóa 2023](https://drive.google.com/file/d/1hz_FxxpkIWn5lMjbEgk5QqYpZcSJ9Pe9/view).

### Fine-tune phục vụ phần nào?

Quy trình huấn luyện chạy ngoại tuyến. Script tạo và kiểm tra ví dụ hỏi đáp từ dòng nguồn, rồi chia tập theo mã học phần để giảm trùng lặp giữa train/validation/test. `train_vku_qlora.py` học adapter LoRA trên Qwen2.5-7B-Instruct lượng tử 4 bit NF4. Lần ghi log dùng 955 train, 120 validation và 125 test, LoRA rank 8 qua 3 epoch, 360 bước cập nhật trên RTX 4060 Laptop 8 GB. Kết quả là adapter và manifest chạy, không cần cập nhật toàn bộ trọng số model nền.

| Đánh giá khi cung cấp sẵn cùng đoạn nguồn (125 câu) | Qwen gốc | Qwen + QLoRA |
| --- | ---: | ---: |
| Khớp mã và tên học phần | 116/125 | 121/125 |
| Khớp tên tài liệu và vị trí trích dẫn | 2/125 | 125/125 |
| Nhắc mã học phần ngoài đoạn nguồn | 2/125 | 0/125 |

Bộ điểm đo trích xuất và trích dẫn **khi đoạn bằng chứng đã có sẵn**. Độ chính xác chọn công cụ, tìm đúng tài liệu, đếm toàn chương trình và tư vấn nói chung chưa được đánh giá bằng bộ điểm này. Hai bản dùng chung cơ chế tra cứu khi chạy trong chat. Adapter giúp model sử dụng và trình bày bằng chứng theo kiểu đã học, còn RAG cung cấp dữ kiện từng khóa khi người dùng hỏi. [Quy trình SFT](../../backend-hpc/data_sources/vku-curricula/training/README.md), [báo cáo QLoRA](../../backend-hpc/docs/VKU_QLORA_RESULTS.md). Pilot v2 dùng 43 mẫu train, 8 mẫu validation và một epoch. Thử 27 lượt SSE trên ba model cho thấy v2 trả đúng câu AI2014 trực tiếp, nhưng bỏ sót lời khuyên ở câu kết hợp. Hai câu về quy chế đo luồng chung của backend. [So sánh v2](../../backend-hpc/docs/VKU_QLORA_V2_LOCAL_RESULTS.md).

## 9. Dữ liệu nằm ở đâu và đồng bộ thế nào?

| Nơi lưu | Nội dung | Cách được sử dụng |
| --- | --- | --- |
| Zustand/local storage | Phiên giao diện, hồ sơ đã trích xuất, lựa chọn RIASEC, kết quả và lộ trình cục bộ | Duy trì trải nghiệm giữa các trang và hỗ trợ khởi tạo UI |
| SQLite Gateway (EC2, WAL) | `users`, `user_profiles`, `riasec_surveys`, `assessments`, `roadmaps`, `chat_history`, `admin_audit` | Đường API Cloud, hồ sơ và quản trị |
| SQLite HPC | Bảng phục vụ chạy trực tiếp và thử nghiệm cục bộ | Đường web qua Gateway truyền ngữ cảnh đã xác thực thay vì lấy hồ sơ từ bản SQLite HPC |
| ChromaDB HPC | Tài liệu VKU đã lập chỉ mục và bản ghi học phần chuẩn hóa | Truy xuất kiến thức, không lưu lịch sử chat hay PDF của người học vào các collection VKU |
| Thư mục nguồn và artifact | Manifest, trích xuất nguồn, log kiểm tra, adapter/trọng số, báo cáo | Chuẩn bị dữ liệu, tái lập huấn luyện và demo. Nhiều dữ liệu thô/artifact là local ngoài Git |

SQLite Gateway là nguồn trạng thái nghiệp vụ của web. Các phép xử lý qua Gateway gửi ngữ cảnh cần thiết sang HPC để tính toán và ghi kết quả về Gateway. API trực tiếp tại HPC còn phục vụ phát triển và kiểm thử. Hai kho SQLite không có cơ chế đồng bộ tổng quát. Gateway lưu nội dung có cấu trúc như courses, radar và phases dưới dạng JSON trong SQLite.

Các API sinh viên tại Gateway lấy định danh từ Bearer session rồi kiểm quyền sở hữu. API quản trị kiểm phiên và có audit. Gateway gửi ngữ cảnh qua đường nội bộ có token dùng chung với HPC. [Kiểm thử phân quyền](../04-operations/STUDENT_ACCESS_GATEWAY_LOG.md).

## 10. Các API chính theo chức năng

| Chức năng | API tiêu biểu | Kết quả hoặc nơi xử lý |
| --- | --- | --- |
| Tài khoản | `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me/{student_id}` | Gateway/SQLite ở đường AWS |
| Hồ sơ | `POST /api/v1/profile/upload-transcript`, `POST /api/v1/profile/{student_id}` | HPC đọc PDF, Gateway lưu minh chứng cho tài khoản |
| Khảo sát | `POST /api/v1/survey/riasec`, `GET /api/v1/survey/riasec/{student_id}` | Điểm, câu trả lời và mã nhóm |
| Đánh giá | `POST /api/v1/assessment/calculate-match`, `GET /api/v1/assessment/{student_id}` | Xếp hạng, căn cứ đánh giá, radar, kỹ năng |
| Lộ trình | `POST /api/v1/roadmap/generate`, `GET /api/v1/roadmap/{student_id}`, `POST /api/v1/roadmap/{student_id}/progress` | Ba giai đoạn, nguồn từ khi sinh và tiến độ checklist |
| Chat | `GET /api/v1/chat/models`, `POST /api/v1/chat/stream`, `GET/POST /api/v1/chat/history/{student_id}`, `GET /api/v1/chat/sessions/{student_id}` | Catalog thử nghiệm, SSE, lưu/đọc phiên |
| Hồ sơ tổng hợp | `GET /api/v1/user/{student_id}/full-state` | Hồ sơ, khảo sát, kết quả, lộ trình và các phần trạng thái |
| Giám sát và quản trị | `GET /api/v1/health`, `/api/v1/admin/*` | Health Cloud/HPC, danh sách dữ liệu và thao tác quản trị |

## 11. Triển khai, kiểm tra và giới hạn quan sát

- **Client AWS.** Workflow client của monorepo build Next.js standalone, đóng gói, chuyển lên EC2 và dựng lại container trên `3000`. Push vào `main` với thay đổi đúng đường dẫn hoặc chạy workflow thủ công mới kích hoạt quy trình theo cấu hình. [Workflow Client](../../.github/workflows/deploy-client-ec2.yml).
- **Cloud Gateway AWS.** Workflow Gateway kiểm tra code và smoke test, chuyển release lên EC2, restart systemd, đọc health, và khôi phục bản trước nếu kiểm tra thất bại. Workflow Gateway có kiểm tra trên PR và deploy theo điều kiện cụ thể. Nó triển khai Gateway, không chuyển adapter hay index sang HPC. [Workflow Gateway](../../.github/workflows/deploy-gateway-ec2.yml), [runbook Gateway](../../backend-hpc/docs/DEPLOY_GATEWAY_CICD.md).
- **Joy 3 và HPC.** Dispatcher và reverse SSH tunnel cần hoạt động để đường AWS đến HPC thông. FastAPI cần mở được ChromaDB và Ollama, còn model fine-tune cần runtime GPU và bộ file riêng. Tình trạng các mắt xích này phải kiểm tra ở đúng host đang chạy.
- **Kiểm tra web và API.** Mở /chat, kiểm tra /api/v1/health trên Gateway và HPC, rồi đọc /api/v1/chat/models và gửi một câu thực tế. HPC lấy GPU qua nvidia-smi và trạng thái model qua Ollama. Health Gateway có thể vẫn trả HTTP 200 khi HPC không truy cập được, nên kiểm tra cả nội dung phản hồi.
- **Chẩn đoán timeout.** Gateway cấu hình 275 giây cho đánh giá, 120 giây cho sinh lộ trình và 210 giây đọc SSE. Client SSE có ngưỡng idle riêng. Khi bật SQS, API trả 202 và client poll trạng thái, còn worker có giới hạn riêng. Xem log từng proxy vì ngưỡng ngắn nhất trên đường gọi có thể kết thúc yêu cầu trước. [Gateway](../../backend-hpc/cloud_gateway.py), [SQS](../04-operations/SQS_CLOUDWATCH_LOG.md).
- **Kiểm tra dữ kiện VKU.** Chọn đúng chương trình, khóa và văn bằng. Với học phần cụ thể, xem tên tài liệu, vị trí và các cột gốc. Với câu hỏi đếm, cần kiểm tra đủ các dòng theo kỳ, cách tính học phần tự chọn và các mã bị lặp trước khi kết luận.
- **Kiểm thử trong repo.** Client có Vitest cho parser SSE, vòng đời stream, store và component, cùng Playwright cho hành trình người học. Backend có kiểm thử parser CV, transport Edge, Gateway, gợi ý và ngữ cảnh chat. Kiểm thử mô phỏng xác nhận hành vi phần mềm. Kết quả một lần chạy Qwen thực cần ghi model, nguồn, đường triển khai và thời gian của lần đó. [Bộ test client](../../client/tests), [bộ test backend](../../backend-hpc/tests).

## 12. Cách trình bày ngắn khi bảo vệ đồ án

> MajorMatch nối giao diện Next.js trên EC2 với máy tính toán riêng qua Gateway và thiết bị Joy 3. EC2 giữ dữ liệu ứng dụng trong SQLite. HPC đọc CV/bảng điểm, chạy Qwen và tra ChromaDB. Định hướng nghề dựa trên lựa chọn RIASEC, minh chứng và benchmark hiện tại của dự án. Lộ trình ba giai đoạn và câu trả lời về quy định VKU dùng nguồn gắn với chương trình và khóa tuyển sinh. Khi chat, Qwen chọn trả lời trực tiếp hoặc yêu cầu tra tài liệu. Backend giới hạn phạm vi truy vấn rồi phát tiến trình và token qua SSE. Bản fine-tune được đánh giá riêng trên tập có cung cấp sẵn trích đoạn, giúp đo khả năng đọc đúng học phần và ghi nguồn.
