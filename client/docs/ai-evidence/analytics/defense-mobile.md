# Đọc báo cáo mẫu trên điện thoại

Issue [#27](https://github.com/MajorMatch-Labs/majormatch-client/issues/27). Ánh Vy phụ trách module. Codex thực hiện đợt sửa và kiểm tra trong phiên của Vcoch27.

Yêu cầu dùng AI là kiểm tra báo cáo ở 375 px. Đối chiếu DOM với hợp đồng radar cho thấy trang có hai bảng. Bảng của component đã dùng cùng dữ liệu hợp lệ với biểu đồ và có tên truy cập. Giữ bảng này và bỏ bảng lặp ở cấp trang. Unit/component test hiện hữu tiếp tục bảo vệ điểm 0 và trạng thái thiếu dữ liệu.

Chromium, viewport 375 × 812, reduced motion, route `/result?demo=1`. Chọn ngành bằng Enter, kiểm tra ngành được chọn, tên bảng tương ứng, đúng một bảng và chiều rộng document 375 px. Chụp ảnh sau khi cuộn xuống bảng. [Ảnh kết quả mobile](../../analytics/screenshots/defense-mobile-radar.png)
