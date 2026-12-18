"""Bind an existing local profile to a student login after operator verification."""

import argparse
from contextlib import closing
from getpass import getpass
import hashlib
from pathlib import Path
import re
import secrets
import sqlite3
import time


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--student", required=True)
    parser.add_argument("--email", required=True)
    args = parser.parse_args()
    student = args.student.strip().upper()
    email = args.email.strip().lower()
    if not re.fullmatch(r"\d{2}[A-Z]{2,5}\d+", student) or not re.fullmatch(r"[^\s@]+@vku\.udn\.vn", email):
        parser.error("Nhập MSSV và email sinh viên VKU đã xác minh.")
    database = Path(__file__).resolve().parents[1] / "majormatch-local-test.db"
    with closing(sqlite3.connect(database.as_uri() + "?mode=rw", uri=True, timeout=15)) as connection:
        profile = connection.execute(
            "SELECT student_id, full_name FROM user_profiles WHERE student_id=? COLLATE NOCASE", (student,),
        ).fetchone()
        if not profile:
            parser.error("Không tìm thấy hồ sơ sinh viên trong Gateway local.")
        if connection.execute(
            "SELECT 1 FROM users WHERE student_id=? COLLATE NOCASE OR email=? COLLATE NOCASE", (student, email),
        ).fetchone():
            parser.error("MSSV hoặc email đã có bản ghi đăng nhập. Dùng quy trình khôi phục tài khoản hiện có.")
        password = getpass("Mật khẩu mới (tối thiểu 6 ký tự): ").strip()
        if not 6 <= len(password) <= 256 or password != getpass("Nhập lại mật khẩu: ").strip():
            parser.error("Mật khẩu không hợp lệ hoặc hai lần nhập không khớp.")
        salt = secrets.token_hex(16)
        digest = hashlib.sha256((salt + password).encode()).hexdigest()
        now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        with connection:
            connection.execute("BEGIN IMMEDIATE")
            if connection.execute(
                "SELECT 1 FROM users WHERE student_id=? COLLATE NOCASE OR email=? COLLATE NOCASE", (student, email),
            ).fetchone():
                parser.error("MSSV hoặc email vừa được gắn với tài khoản khác.")
            connection.execute("""
                INSERT INTO users (student_id, email, password_hash, full_name, university, major, cohort,
                                   role, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, '', ?, 'student', ?, ?)
            """, (profile[0], email, f"{salt}${digest}", profile[1], "VKU", f"K{student[:2]}", now, now))
    print("Đã khôi phục đăng nhập Gateway local. Hãy đăng nhập bằng mật khẩu vừa đặt.")


if __name__ == "__main__":
    main()
