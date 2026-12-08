# Video hướng dẫn MajorMatch

[Xem video MP4](majormatch-demo.mp4) · [Trang chủ](home.png) · [Xem trước khảo sát](survey.png) · [Báo cáo mẫu](sample-report.png)

Video dài khoảng 51 giây, có giọng đọc AI và phụ đề tiếng Việt. Nhạc nền không lời được phối cho clip và hạ âm lượng khi có lời. Trình tự quay là mở trang chủ, xem trước hồ sơ và khảo sát, mở báo cáo mẫu, đổi ngành rồi đọc bảng số liệu. Phần cuối chỉ vị trí bắt đầu tạo lộ trình bằng hồ sơ cá nhân.

Giọng đọc được tổng hợp bằng Piper với model [vais1000 medium](https://huggingface.co/rhasspy/piper-voices/tree/e929968/vi/vi_VN/vais1000/medium). Model card ghi nguồn dữ liệu [VAIS 1000](https://ieee-dataport.org/documents/vais-1000-vietnamese-speech-synthesis-corpus) và giấy phép [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Quay từ client `e3e905b` (monorepo `35faa41`) trên Chromium ở 1440 × 900, ngày 09/12/2026 theo giờ Việt Nam. Dùng trình duyệt mới và chặn toàn bộ API ứng dụng khi quay. Clip ghi luồng khách và số liệu tổng hợp có nhãn. Kịch bản [bảo vệ](../advisor/demo-and-defense.md) mô tả điều kiện để thử upload, tạo lộ trình và chat live.

## Quay lại

Chạy `npm ci`, `npx playwright install chromium`, cài FFmpeg có bộ lọc `subtitles` rồi mở `npm run dev`. Tại thư mục client, chạy:

```sh
node scripts/reporting/capture-demo.mjs http://127.0.0.1:3000
```

Lệnh quay xuất video có phụ đề tại cùng đường dẫn. Sao lưu bản đã phối âm trước khi quay lại, sau đó lồng tiếng theo mốc cảnh mới. Skill [majormatch-demo-video](../../.agents/skills/majormatch-demo-video/SKILL.md) dùng cùng kịch bản này. [Playwright video](https://playwright.dev/docs/videos)
