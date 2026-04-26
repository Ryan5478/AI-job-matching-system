from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd

from backend.db import SessionLocal, init_db
from backend.engine.candidate_store import upsert_candidate


def clean_text(value) -> str:
    if value is None:
        return ""
    text = str(value)
    if text.lower() == "nan":
        return ""
    text = text.replace("\x00", "")
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = "".join(ch for ch in text if ch == "\n" or ord(ch) >= 32)
    return text.strip()


def get_value(row: pd.Series, possible_columns: list[str]) -> str:
    row_map = {str(col).strip().lower(): row[col] for col in row.index}

    for col in possible_columns:
        key = col.strip().lower()
        if key in row_map:
            value = clean_text(row_map[key])
            if value:
                return value
    return ""


def build_resume_text(row: pd.Series) -> str:
    name = get_value(row, ["Name", "Full Name", "Candidate Name"])
    degree = get_value(row, ["Degree"])
    university = get_value(row, ["University"])
    graduation_year = get_value(row, ["Graduation Year"])
    skills = get_value(row, ["Skills", "Technical Skills", "Key Skills"])
    experience = get_value(row, ["Experience", "Work Experience"])
    certifications = get_value(row, ["Certifications", "Certificates"])

    parts = []

    if name:
        parts.append(f"Name: {name}")
    if degree:
        parts.append(f"Degree: {degree}")
    if university:
        parts.append(f"University: {university}")
    if graduation_year:
        parts.append(f"Graduation Year: {graduation_year}")
    if skills:
        parts.append(f"Skills: {skills}")
    if experience:
        parts.append(f"Experience: {experience}")
    if certifications:
        parts.append(f"Certifications: {certifications}")

    return "\n\n".join(parts).strip()


def build_summary(row: pd.Series) -> str:
    degree = get_value(row, ["Degree"])
    skills = get_value(row, ["Skills", "Technical Skills", "Key Skills"])
    experience = get_value(row, ["Experience", "Work Experience"])

    summary_parts = []
    if degree:
        summary_parts.append(degree)
    if skills:
        summary_parts.append(skills[:150])
    if experience:
        summary_parts.append(experience[:250])

    return " | ".join(summary_parts).strip()


def main():
    csv_path = sys.argv[1] if len(sys.argv) > 1 else "backend/data/resume_dataset.csv"
    file_path = Path(csv_path)

    if not file_path.exists():
        raise FileNotFoundError(f"CSV file not found: {file_path}")

    df = pd.read_csv(file_path)
    print("Columns found:")
    print(df.columns.tolist())

    init_db()
    db = SessionLocal()

    imported = 0
    skipped = 0

    try:
        for i, row in df.iterrows():
            full_name = get_value(row, ["Name", "Full Name", "Candidate Name"]) or f"Candidate {i+1}"
            email = get_value(row, ["Email", "Email Address"]) or f"candidate{i+1}@example.com"
            phone = get_value(row, ["Phone", "Phone Number", "Mobile"]) or None
            summary = build_summary(row) or None
            resume_text = build_resume_text(row)

            if not resume_text.strip():
                skipped += 1
                continue

            upsert_candidate(
                db,
                full_name=full_name,
                email=email,
                phone=phone,
                summary=summary,
                resume_text=resume_text,
                original_filename=None,
            )
            imported += 1

        print(f"Imported/updated: {imported}")
        print(f"Skipped: {skipped}")

    finally:
        db.close()


if __name__ == "__main__":
    main()