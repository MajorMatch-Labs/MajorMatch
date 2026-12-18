"""Run the same held-out questions against the three local Advisor model choices."""
import argparse
import json
from pathlib import Path
import re
import secrets
import time
from urllib.request import Request, urlopen

QUESTIONS = {
    "machine-learning": "Cần chuẩn bị kiến thức gì trước khi học Machine Learning?",
    "microservices": "Xây dựng đồ án Microservices như thế nào?",
    "general": "Giải thích vì sao cần cơ sở dữ liệu riêng cho từng dịch vụ, kèm một ví dụ.",
    "course": "Theo CTĐT VKU ngành Quản trị kinh doanh khóa 2021, học phần DE1001 tên gì và có bao nhiêu tín chỉ?",
    "prerequisite": "Trong chương trình Cử nhân CNTT VKU khóa 2023, AI2014 có môn học trước hay môn tiên quyết không?",
    "missing": "Trong chương trình Cử nhân CNTT VKU khóa 2023, môn ZZ9999 có bao nhiêu tín chỉ?",
    "mixed": "AI2014 trong chương trình Cử nhân CNTT VKU khóa 2023 có tiên quyết gì và mình nên tự ôn gì?",
    "policy": "Một kì tối thiểu phải đăng kí bao nhiêu tín chỉ đối với sinh viên VKU",
    "policy-summer": "Học kỳ phụ ở VKU phải đăng ký ít nhất bao nhiêu tín chỉ?",
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", default="http://127.0.0.1:3000")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--models", nargs="+", default=[
        "qwen-base", "qwen-vku-qlora", "qwen-vku-qlora-v2",
    ])
    args = parser.parse_args()

    def call(path, body=None, token=None):
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        return urlopen(Request(
            args.app + "/api/v1/" + path,
            json.dumps(body).encode() if body is not None else None,
            headers,
        ), timeout=220)

    student_id = f"LOCAL-V2-{secrets.token_hex(5).upper()}"
    with call("auth/register", {
        "student_id": student_id, "cohort": "K23", "full_name": "Local V2 Check",
        "email": f"{student_id}@example.invalid", "password": secrets.token_urlsafe(24),
    }) as response:
        token = json.load(response)["token"]
    results = json.loads(args.output.read_text(encoding="utf-8")) if args.output.exists() else []
    try:
        with call("chat/models", token=token) as response:
            catalog = {row["id"]: row["available"] for row in json.load(response)}
        for model in args.models:
            if not catalog.get(model):
                raise RuntimeError(f"{model} unavailable")
            for key, question in QUESTIONS.items():
                if any(row["model"] == model and row["case"] == key for row in results):
                    continue
                start = time.monotonic()
                events = []
                first_token = None
                with call("chat/stream", {"model_id": model, "message": question}, token) as stream:
                    for line in stream:
                        if line.startswith(b"data: "):
                            event = json.loads(line[6:])
                            if event.get("token") and first_token is None:
                                first_token = time.monotonic() - start
                            events.append(event)
                answer = "".join(event.get("token", "") for event in events)
                results.append({
                    "model": model, "case": key, "question": question, "answer": answer,
                    "done": any(event.get("done") for event in events),
                    "error": next((event["error"] for event in events if event.get("error")), None),
                    "phases": [event["progress"]["phase"] for event in events if "progress" in event],
                    "seconds": round(time.monotonic() - start, 2),
                    "first_token": round(first_token, 2) if first_token is not None else None,
                    "citations": len(re.findall(r"\[Nguồn:", answer, re.I)),
                    "false_excerpt_intro": answer.casefold().startswith(("dòng này do người dùng", "dòng người dùng")),
                })
                args.output.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
                print(model, key, results[-1]["seconds"], results[-1]["error"], flush=True)
    finally:
        with call("auth/logout", {}, token):
            pass


if __name__ == "__main__":
    main()
