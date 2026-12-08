# Video hướng dẫn MajorMatch

[Xem video MP4](majormatch-demo.mp4) · [Trang chủ](home.png) · [Xem trước khảo sát](survey.png) · [Báo cáo mẫu](sample-report.png)

Video dài khoảng 51 giây và có phụ đề tiếng Việt. Trình tự quay là mở trang chủ, xem trước hồ sơ và khảo sát, mở báo cáo mẫu, đổi ngành rồi đọc bảng số liệu. Phần cuối chỉ vị trí bắt đầu tạo lộ trình bằng hồ sơ cá nhân.

Quay từ client `e3e905b` (monorepo `35faa41`) trên Chromium ở 1440 × 900, ngày 09/12/2026 theo giờ Việt Nam. Dùng trình duyệt mới và chặn toàn bộ API ứng dụng khi quay. Clip ghi luồng khách và số liệu tổng hợp có nhãn. Kịch bản [bảo vệ](../advisor/demo-and-defense.md) mô tả điều kiện để thử upload, tạo lộ trình và chat live.

## Quay lại

Chạy `npm ci`, `npx playwright install chromium`, cài FFmpeg có bộ lọc `subtitles` rồi mở `npm run dev`. Tại thư mục client, chạy:

```sh
node scripts/reporting/capture-demo.mjs http://127.0.0.1:3000
```

Skill [majormatch-demo-video](../../.agents/skills/majormatch-demo-video/SKILL.md) dùng cùng kịch bản này. [Playwright video](https://playwright.dev/docs/videos)
