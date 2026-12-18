# Tài liệu MajorMatch

Cập nhật ngày 13/12/2026 theo mã trong workspace và các lần kiểm thử đã ghi lại. Các phép thử local dùng cấu hình riêng. Nhật ký AWS mô tả môi trường triển khai tại thời điểm kiểm tra.

| Nội dung | Tài liệu |
| --- | --- |
| Phạm vi sản phẩm và phân công | [Phân tích dự án](01-overview/PROJECT_ANALYSIS.md), [PRD](01-overview/PRD.md) |
| Kiến trúc, vai trò từng node và luồng nghiệp vụ | [Luồng hệ thống hiện tại](02-architecture/MAJORMATCH_SYSTEM_FLOW.md), [Bảo mật và mạng](02-architecture/SECURITY_AND_NETWORK.md) |
| Hợp đồng API và nơi lưu dữ liệu | [API](03-specifications/API_SPEC.md), [SQLite, ChromaDB và Zustand](03-specifications/DATABASE_SCHEMA.md) |
| Khởi chạy, kết nối và cấu hình | [Chạy local và kết nối các node](04-operations/RUN_AND_CONNECT_GUIDE.md), [Biến môi trường](04-operations/ENV_CONFIG.md), [Triển khai](04-operations/DEPLOYMENT_GUIDE.md) |
| Phiên sinh viên, SQS và CloudWatch | [Phiên và phân quyền](04-operations/STUDENT_ACCESS_GATEWAY_LOG.md), [Hàng đợi và giám sát](04-operations/SQS_CLOUDWATCH_LOG.md) |
| Dữ liệu VKU và Ollama | [Rà soát và nạp nguồn](../backend-hpc/docs/VKU_ROADMAP_DRIVE_INGESTION_LOG.md), [Ollama local](../backend-hpc/docs/VKU_OLLAMA_LOCAL.md) |
| Kiểm thử và kết quả AI | [Kế hoạch kiểm thử](05-testing-and-rules/TESTING_PLAN.md), [QLoRA v1](../backend-hpc/docs/VKU_QLORA_RESULTS.md), [So sánh ba lựa chọn trên local](../backend-hpc/docs/VKU_QLORA_V2_LOCAL_RESULTS.md) |
| Báo cáo nộp | [ĐACN2](06-reports/dacn2/Bao_cao_DACN2_MajorMatch.docx), [Hybrid Cloud](../gateway-infra/docs/reports/majormatch-hybrid-cloud/Bao_cao_MajorMatch_Hybrid_Cloud.docx) |

## Chạy nhanh trên Windows

Từ thư mục gốc, sau khi đã cài phụ thuộc cho client, hai môi trường Python theo launcher và có model Ollama:

```powershell
& .\backend-hpc\scripts\start_local_qlora.ps1 -FrontendPort 3000 -GatewayPort 18080 -HpcPort 8017 -OllamaPort 11435
```

Mở [chat local](http://127.0.0.1:3000/chat). Kiểm tra `/api/v1/health` trên cổng 3000, 18080 và 8017. Kiểm tra tag qua `/api/tags` trên Ollama 11435. Launcher dùng SQLite thử nghiệm và tái sử dụng Ollama nếu cổng đã sẵn sàng. Dữ liệu mô hình và chỉ mục local cần được chuẩn bị riêng theo tài liệu backend.
