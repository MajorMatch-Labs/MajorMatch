"""Build a balanced pilot from the existing held-out splits and authored chat examples."""
import hashlib
import json
import random
from pathlib import Path

from train_vku_qlora import DEFAULT_DATA_DIR, DEFAULT_OUTPUT_ROOT, _read_jsonl

GENERAL = [
    ("Học Python từ đầu nên học theo thứ tự nào?", "Học biến, kiểu dữ liệu và điều kiện trước. Sau đó luyện vòng lặp, hàm, list và dict. Kết thúc bằng một bài nhỏ: đọc tệp chi tiêu và tính tổng theo tháng."),
    ("Cho mình cách tự luyện đại số tuyến tính.", "Bắt đầu với vector, tích vô hướng và ma trận. Tự tính vài phép nhân ma trận nhỏ rồi kiểm tra bằng NumPy. Sau đó tìm hiểu phép chiếu và trị riêng."),
    ("Làm sao để hiểu overfitting?", "So sánh lỗi trên tập huấn luyện và tập kiểm tra. Nếu lỗi huấn luyện thấp nhưng lỗi kiểm tra cao, mô hình có thể đang học thuộc dữ liệu. Thử mô hình đơn giản hơn hoặc regularization."),
    ("Nên tổ chức một ứng dụng bán sách nhỏ ra sao?", "Bắt đầu với danh mục, giỏ hàng và đơn hàng. Tách trách nhiệm thành các mô-đun, viết API cho luồng đặt hàng và thêm kiểm thử cho hết hàng, lỗi thanh toán và thao tác lặp."),
    ("Khi nào nên dùng hàng đợi cho backend?", "Dùng hàng đợi cho việc chạy lâu như đọc PDF hoặc tạo báo cáo. API trả mã công việc ngay, worker xử lý sau. Thiết kế tác vụ để chạy lại an toàn nếu bị ngắt."),
    ("Chỉ có hai tuần để luyện SQL thì học gì?", "Tuần đầu luyện SELECT, lọc, sắp xếp và JOIN. Tuần hai luyện GROUP BY, truy vấn con và đọc kế hoạch truy vấn. Mỗi ngày dùng một bộ dữ liệu nhỏ để viết câu hỏi và tự kiểm kết quả."),
    ("Mình nên học Git thế nào để làm việc nhóm?", "Luyện commit nhỏ, tạo nhánh và mở pull request. Tập xử lý xung đột trên repo thử, rồi thống nhất quy tắc review và đặt tên nhánh với nhóm."),
    ("Phân biệt kiểm thử đơn vị và tích hợp giúp mình.", "Kiểm thử đơn vị kiểm tra một hàm hoặc lớp riêng. Kiểm thử tích hợp kiểm tra nhiều phần phối hợp, ví dụ API ghi rồi đọc dữ liệu thật từ cơ sở dữ liệu kiểm thử."),
    ("Giải thích REST API bằng ví dụ ngắn.", "REST API thường biểu diễn tài nguyên qua URL. Ví dụ, GET /books đọc danh sách sách, còn POST /books tạo mới một cuốn sách và có thể trả mã 201."),
    ("Mình dùng Docker Compose để làm gì?", "Docker Compose giúp chạy nhiều dịch vụ cùng nhau. Ví dụ, cấu hình app và PostgreSQL trong một tệp, khai báo volume cho dữ liệu rồi dùng một lệnh để khởi động cả hai."),
    ("Tại sao cần tách tập validation khỏi tập test?", "Dùng validation để chọn mô hình và chỉnh tham số. Giữ test riêng đến cuối để ước lượng chất lượng trên dữ liệu mà các quyết định huấn luyện chưa dựa vào."),
    ("Gợi ý một dự án xử lý dữ liệu nhỏ.", "Dùng một tệp CSV về thời tiết. Làm sạch giá trị thiếu, tính nhiệt độ trung bình theo tháng và vẽ biểu đồ. Viết README hướng dẫn chạy lại và ghi rõ nguồn dữ liệu."),
    ("Nên làm gì khi API phản hồi chậm?", "Đo thời gian từng bước trước. Kiểm tra truy vấn, số lần gọi dịch vụ và độ lớn payload. Sửa chỗ tốn thời gian nhất rồi đo lại với cùng tải."),
    ("Giải thích xác suất có điều kiện bằng một ví dụ.", "Nếu 20 sinh viên đi xe buýt và 5 trong số đó đến muộn, xác suất đến muộn khi biết một sinh viên đi xe buýt là 5/20, tức 25%, trong nhóm đã quan sát."),
    ("Đọc lỗi Python IndexError thế nào?", "Xem dòng cuối của traceback để tìm phép truy cập gây lỗi. Kiểm tra độ dài list và giá trị chỉ số. Với list có n phần tử, chỉ số không âm hợp lệ từ 0 đến n−1."),
    ("Giải thích khóa ngoại trong cơ sở dữ liệu.", "Khóa ngoại liên kết một bảng với khóa ở bảng khác. Ví dụ, order.customer_id tham chiếu customer.id để đơn hàng luôn gắn với khách hàng tồn tại."),
]

def build() -> None:
    target = DEFAULT_OUTPUT_ROOT / "v2-dataset"
    target.mkdir(parents=True, exist_ok=True)
    rng = random.Random(42)
    splits = {}
    for split, limit, general in (
        ("train", 24, GENERAL[:14]),
        ("validation", 6, GENERAL[14:]),
        ("test", 10, []),
    ):
        rows = _read_jsonl(DEFAULT_DATA_DIR / f"{split}.jsonl")
        rng.shuffle(rows)
        for row in rows[:limit]:
            row["answer"] = "\n\n".join(
                line for line in row["answer"].splitlines()
                if line.strip() and not line.startswith("Dòng nguồn:")
            )
        selected = rows[:limit] + [
            {"question": question, "answer": answer, "example_type": "general_chat"}
            for question, answer in general
        ]
        if split == "train":
            selected += [
                {"question": "Môn này của VKU bao nhiêu tín chỉ?", "answer": "Bạn cho mình mã hoặc tên học phần, ngành và khóa tuyển sinh để mình tra đúng chương trình nhé."},
                {"question": "Nguồn dưới đây chỉ có tên học phần. Có thể xác nhận môn tiên quyết không?", "evidence_text": "XY1020 | Kỹ thuật lập trình", "answer": "Đoạn trích chỉ có mã và tên học phần. Chưa thể xác nhận môn tiên quyết từ thông tin này."},
                {"question": "Bảng sau ghi XY1010 có 3 tín chỉ. Mình nên học thế nào?", "evidence_text": "XY1010 | Lập trình cơ bản | 3 tín chỉ", "answer": "Bảng ghi học phần Lập trình cơ bản có 3 tín chỉ. Để tự học, bạn có thể luyện biến, điều kiện, vòng lặp rồi viết một chương trình quản lý việc cần làm nhỏ."},
                {"question": "Chỉ dựa vào đoạn sau, môn nào được nêu? Đoạn: IT9998 | Đồ án thử nghiệm.", "answer": "Đoạn bạn gửi nêu học phần Đồ án thử nghiệm, mã IT9998."},
                {"question": "Theo chương trình này, môn X có phải học song hành với Y không?", "evidence_text": "Môn X. Học trước: Y. Song hành: không ghi.", "answer": "Tài liệu ghi Y là môn học trước của X. Mục song hành để trống nên chưa thể xác nhận yêu cầu học song hành."},
            ]
        rng.shuffle(selected)
        splits[split] = selected
        (target / f"{split}.jsonl").write_text(
            "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in selected), encoding="utf-8"
        )
    digest = hashlib.sha256()
    for split in splits:
        digest.update((target / f"{split}.jsonl").read_bytes())
    (target / "dataset_manifest.json").write_text(json.dumps({
        "dataset_sha256": digest.hexdigest(),
        "example_counts": {key: len(rows) for key, rows in splits.items()},
        "contains_unapproved_examples": False,
        "contains_auto_verified_examples": True,
        "pilot_authored_examples": "General advice and synthetic behavior examples authored for this pilot; no simulated VKU facts.",
    }, indent=2), encoding="utf-8")


if __name__ == "__main__":
    build()
