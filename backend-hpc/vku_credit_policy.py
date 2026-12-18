"""Verified scope and summary of VKU's undergraduate credit-registration rule."""
import re

SOURCE_URL = (
    "https://daotao.vku.udn.vn/uploads/2023/07/21/"
    "1689930617_Quy%20ch%E1%BA%BF%20%C4%91%C3%A0o%20t%E1%BA%A1o%20VKU.pdf#page=7"
)


def is_credit_registration_question(folded: str) -> bool:
    return all(re.search(pattern, folded) for pattern in (
        r"\btin chi\b",
        r"\b(?:dang ki|dang ky|khoi luong hoc tap)\b",
        r"\b(?:toi thieu|toi da|it nhat|nhieu nhat|bao nhieu|muc san|muc tran)\b",
        r"\b(?:ky|ki|vku|quy che)\b",
    ))


def credit_registration_answer(cohort: int | None, folded: str) -> str:
    if cohort is not None and cohort < 2021:
        return f"Mình chưa có quy chế đã xác minh về giới hạn đăng ký tín chỉ của khóa {cohort}."
    if re.search(r"\b(?:nam hoc|hien tai|moi nhat|ky nay|ki nay)\b", folded):
        intro = "Mình chưa xác minh thông báo riêng cho học kỳ bạn hỏi. Theo quy chế đào tạo chung, "
    else:
        intro = "Theo quy chế đào tạo đại học VKU, áp dụng cho các khóa tuyển sinh từ 2021, "
    return (
        intro + "học kỳ chính đăng ký **tối thiểu 14 tín chỉ** và tối đa 24 tín chỉ. "
        "Mức tối thiểu được miễn nếu số tín chỉ còn phải tích lũy dưới 14. "
        "Học kỳ phụ không quy định số tín chỉ tối thiểu.\n\n"
        f"[Nguồn: Quyết định 225/QĐ-ĐHVH, Điều 7 khoản 5]({SOURCE_URL})"
    )
