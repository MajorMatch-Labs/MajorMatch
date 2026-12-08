# MajorMatch

MajorMatch giúp sinh viên so sánh các hướng chuyên ngành và tìm ra kỹ năng nên học tiếp. Bạn có thể xem báo cáo mẫu ngay hoặc đăng nhập để bắt đầu với hồ sơ của mình.

https://github.com/user-attachments/assets/0b5d79a0-fc28-488a-9731-8157be64a8d1

Video 51 giây, có lời đọc và phụ đề tiếng Việt. Bật tiếng trong trình phát để nghe.

[**Mở video nếu trình phát không hiện**](https://github.com/user-attachments/assets/0b5d79a0-fc28-488a-9731-8157be64a8d1) · [Ảnh trang chủ](docs/demo/home.png) · [Ảnh khảo sát](docs/demo/survey.png) · [Ảnh báo cáo mẫu](docs/demo/sample-report.png)

## Dùng thử

1. Chọn **Xem báo cáo minh họa** ở trang chủ. Chọn từng ngành để xem biểu đồ radar, bảng số liệu và kỹ năng cần bổ sung.
2. Để nhận gợi ý cá nhân, chọn **Bắt đầu với hồ sơ của tôi** và đăng nhập. Bạn có thể tải PDF bảng điểm hoặc bắt đầu bằng việc chọn lĩnh vực quan tâm và trả lời 10 câu hỏi RIASEC.
3. Từ kết quả cá nhân, chọn ngành để tạo lộ trình học. Trang **Cố vấn AI** hỗ trợ hỏi đáp khi dịch vụ model hoạt động.

Video quay ở chế độ khách và dùng báo cáo mẫu. Luồng hồ sơ, lưu trữ và cố vấn AI cần backend. [Chi tiết demo](docs/demo/README.md)

## Chạy trên máy

Dùng Node.js 24 và npm. Mở terminal ở thư mục gốc của `majormatch-client` hoặc thư mục `client/` nếu dùng monorepo.

```sh
npm ci
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000). Báo cáo mẫu có thể mở trực tiếp tại [http://localhost:3000/result?demo=1](http://localhost:3000/result?demo=1). Để dùng hồ sơ cá nhân, đặt `NEXT_PUBLIC_API_URL` trong `.env.local` thành địa chỉ backend kiểm thử mà máy bạn truy cập được, rồi khởi động lại Next.js. [Backend FastAPI và SQLite](https://github.com/MajorMatch-Labs/MajorMatch/tree/main/backend-hpc) · [Cách kiểm tra lưu trữ](docs/02-architecture/MONOREPO_BACKEND_EVIDENCE.md)

```sh
npm test
npx tsc --noEmit
npx playwright install chromium
npm run test:e2e
npm run build
```

## Hồ sơ bảo vệ CS2028

- [Đối chiếu rubric và quy trình làm việc](tasks/CS2028_DEFENSE.md)
- [Báo cáo kỹ thuật](docs/FINAL_TECHNICAL_REPORT.md) · [Slide](docs/advisor/presentation/majormatch-defense.pptx) · [Kịch bản bảo vệ](docs/advisor/demo-and-defense.md)
- [Nhật ký dùng AI](docs/ai-evidence/README.md) · [Các việc đang theo dõi](https://github.com/MajorMatch-Labs/majormatch-client/issues)

| Phần | Người phụ trách | Mã nguồn |
| --- | --- | --- |
| Tiếp nhận hồ sơ và khảo sát | Văn Hoàng | [Ingestion](src/modules/ingestion) |
| So sánh chuyên ngành và năng lực | Ánh Vy | [Analytics](src/modules/analytics) |
| Lộ trình và cố vấn AI | Long Nhật | [Advisor](src/modules/advisor) |
