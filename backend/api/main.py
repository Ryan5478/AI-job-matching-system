from __future__ import annotations

import io
import math
from typing import Dict, List

from docx import Document
from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordRequestForm
from PyPDF2 import PdfReader
from sqlalchemy.orm import Session

from backend.auth import create_access_token, get_current_user_payload, require_roles
from backend.db import get_db, init_db
from backend.engine.ai_advisor import (
    build_candidate_advice,
    build_candidate_job_summary,
    build_employer_candidate_summary,
    build_job_advice,
)
from backend.engine.ai_employer_advisor import (
    build_employer_candidate_review,
    build_employer_hiring_summary,
)
from backend.engine.ai_resume_advisor import build_resume_advice
from backend.engine.candidate_store import (
    get_candidate_count,
    list_candidates,
    search_best_candidates,
    upsert_candidate,
)
from backend.engine.data_loader import load_jobs
from backend.engine.faiss_index import JobFaissIndex
from backend.engine.nlp_processor import extract_skills
from backend.engine.ranker import rank_jobs_from_candidates, siamese_ready
from backend.engine.reranker_service import (
    rerank_candidates_for_job,
    rerank_jobs_for_resume,
)
from backend.engine.user_store import authenticate_user, create_user
from backend.schemas_auth import RegisterRequest, TokenResponse
from backend.schemas_db import CandidateCreate, JobRequest

USE_SIAMESE = False
FAISS_SHORTLIST_K = 50
RECOMMENDATION_TOP_K = 15
EMPLOYER_SHORTLIST_K = 50
EMPLOYER_TOP_K = 20

app = FastAPI(title="Global Job Recommendation API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

JOBS_DB: List[Dict] = []
JOB_INDEX: JobFaissIndex | None = None

FAIRNESS_LOGS: List[Dict] = [
    {"group": "female", "selected": 42, "total": 100, "true_positive": 30, "actual_positive": 60},
    {"group": "male", "selected": 55, "total": 100, "true_positive": 40, "actual_positive": 62},
    {"group": "non_binary", "selected": 18, "total": 40, "true_positive": 11, "actual_positive": 20},
]


def initialize_system() -> None:
    global JOBS_DB, JOB_INDEX
    JOBS_DB = load_jobs()
    JOB_INDEX = JobFaissIndex()
    JOB_INDEX.load_or_build(JOBS_DB)


def safe_div(a: float, b: float) -> float:
    return round(a / b, 4) if b else 0.0


def compute_fairness_metrics() -> Dict:
    group_metrics = []

    for row in FAIRNESS_LOGS:
        selection_rate = safe_div(row["selected"], row["total"])
        true_positive_rate = safe_div(row["true_positive"], row["actual_positive"])

        group_metrics.append(
            {
                "group": row["group"],
                "selected": row["selected"],
                "total": row["total"],
                "actual_positive": row["actual_positive"],
                "selection_rate": selection_rate,
                "true_positive_rate": true_positive_rate,
            }
        )

    selection_rates = [g["selection_rate"] for g in group_metrics]
    tprs = [g["true_positive_rate"] for g in group_metrics]

    demographic_parity_difference = (
        round(max(selection_rates) - min(selection_rates), 4) if selection_rates else 0.0
    )
    equal_opportunity_difference = (
        round(max(tprs) - min(tprs), 4) if tprs else 0.0
    )

    fairness_alert = (
        demographic_parity_difference > 0.1 or equal_opportunity_difference > 0.1
    )

    return {
        "group_metrics": group_metrics,
        "summary": {
            "demographic_parity_difference": demographic_parity_difference,
            "equal_opportunity_difference": equal_opportunity_difference,
            "fairness_alert": fairness_alert,
            "threshold": 0.1,
        },
    }


def clean_json_value(value):
    if isinstance(value, float):
        if math.isnan(value) or math.isinf(value):
            return 0.0
        return round(value, 6)

    if isinstance(value, dict):
        return {k: clean_json_value(v) for k, v in value.items()}

    if isinstance(value, list):
        return [clean_json_value(v) for v in value]

    return value


@app.on_event("startup")
def startup_event() -> None:
    init_db()
    initialize_system()


def sanitize_resume_text(text: str | None) -> str:
    if not text:
        return ""

    text = text.replace("\x00", "")
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = "".join(ch for ch in text if ch == "\n" or ord(ch) >= 32)

    return text.strip()


def extract_text_from_pdf(file_bytes: bytes) -> str:
    reader = PdfReader(io.BytesIO(file_bytes))
    text = []

    for page in reader.pages:
        page_text = page.extract_text()
        if page_text:
            text.append(page_text)

    return "\n".join(text)


def extract_text_from_docx(file_bytes: bytes) -> str:
    doc = Document(io.BytesIO(file_bytes))
    return "\n".join([p.text for p in doc.paragraphs if p.text.strip()])


def extract_resume_text(filename: str, file_bytes: bytes) -> str:
    filename = filename.lower()

    if filename.endswith(".pdf"):
        return sanitize_resume_text(extract_text_from_pdf(file_bytes))
    if filename.endswith(".docx"):
        return sanitize_resume_text(extract_text_from_docx(file_bytes))
    if filename.endswith(".txt"):
        return sanitize_resume_text(file_bytes.decode("utf-8", errors="ignore"))

    raise HTTPException(
        status_code=400,
        detail="Unsupported file type. Use PDF, DOCX, or TXT.",
    )


@app.post("/auth/register", response_model=TokenResponse)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    try:
        user = create_user(
            db,
            full_name=payload.full_name,
            email=payload.email,
            password=payload.password,
            role=payload.role,
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        )

    token = create_access_token(
        {
            "sub": user.email,
            "role": user.role,
            "full_name": user.full_name,
        }
    )

    return {
        "access_token": token,
        "token_type": "bearer",
        "role": user.role,
        "email": user.email,
        "full_name": user.full_name,
    }


@app.post("/auth/login", response_model=TokenResponse)
def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    user = authenticate_user(db, form_data.username, form_data.password)

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    token = create_access_token(
        {
            "sub": user.email,
            "role": user.role,
            "full_name": user.full_name,
        }
    )

    return {
        "access_token": token,
        "token_type": "bearer",
        "role": user.role,
        "email": user.email,
        "full_name": user.full_name,
    }


@app.get("/auth/me")
def auth_me(current_user: dict = Depends(get_current_user_payload)):
    return current_user


@app.get("/")
def root():
    return {
        "message": "Global Job Recommendation API is running",
        "jobs_loaded": len(JOBS_DB),
        "faiss_ready": JOB_INDEX is not None and JOB_INDEX.is_ready(),
        "siamese_requested": USE_SIAMESE,
        "siamese_ready": siamese_ready(),
    }


@app.get("/health")
def health(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_roles("admin")),
):
    return {
        "status": "ok",
        "jobs_loaded": len(JOBS_DB),
        "candidates_loaded": get_candidate_count(db),
        "faiss_ready": JOB_INDEX is not None and JOB_INDEX.is_ready(),
        "siamese_requested": USE_SIAMESE,
        "siamese_ready": siamese_ready(),
    }


@app.get("/admin/status")
def admin_status(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_roles("admin")),
):
    fairness = compute_fairness_metrics()

    return {
        "system_status": "online",
        "jobs_loaded": len(JOBS_DB),
        "candidates_loaded": get_candidate_count(db),
        "faiss_ready": JOB_INDEX is not None and JOB_INDEX.is_ready(),
        "faiss_shortlist_k": FAISS_SHORTLIST_K,
        "recommendation_top_k": RECOMMENDATION_TOP_K,
        "siamese_requested": USE_SIAMESE,
        "siamese_ready": siamese_ready(),
        "fairness_monitoring": "active_demo",
        "retraining": "manual",
        "fairness_summary": fairness["summary"],
    }


@app.get("/admin/fairness")
def admin_fairness(
    current_user: dict = Depends(require_roles("admin")),
):
    return compute_fairness_metrics()


@app.post("/admin/reload-jobs")
def admin_reload_jobs(
    current_user: dict = Depends(require_roles("admin")),
):
    global JOBS_DB, JOB_INDEX

    JOBS_DB = load_jobs()
    JOB_INDEX = JobFaissIndex()
    JOB_INDEX.load_or_build(JOBS_DB)

    return {
        "message": "Jobs reloaded successfully",
        "jobs_loaded": len(JOBS_DB),
        "faiss_ready": JOB_INDEX.is_ready(),
    }


@app.post("/admin/rebuild-index")
def admin_rebuild_index(
    current_user: dict = Depends(require_roles("admin")),
):
    global JOB_INDEX

    if not JOBS_DB:
        raise HTTPException(status_code=500, detail="Jobs database is empty.")

    JOB_INDEX = JobFaissIndex()
    JOB_INDEX.build(JOBS_DB, save=True)

    return {
        "message": "FAISS index rebuilt successfully",
        "jobs_indexed": len(JOBS_DB),
        "faiss_ready": JOB_INDEX.is_ready(),
    }


@app.get("/candidates")
def get_candidates(
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_roles("admin", "employer")),
):
    return {
        "count": min(limit, get_candidate_count(db)),
        "candidates": list_candidates(db, limit=limit),
    }


@app.post("/candidates")
def add_candidate(
    candidate: CandidateCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_roles("candidate")),
):
    cleaned_resume_text = sanitize_resume_text(candidate.resume_text)

    if not cleaned_resume_text.strip():
        raise HTTPException(status_code=400, detail="Resume text is required.")

    saved = upsert_candidate(
        db,
        full_name=sanitize_resume_text(candidate.full_name),
        email=sanitize_resume_text(candidate.email),
        phone=sanitize_resume_text(candidate.phone) if candidate.phone else None,
        summary=sanitize_resume_text(candidate.summary) if candidate.summary else None,
        resume_text=cleaned_resume_text,
        original_filename=None,
    )

    return {
        "message": "Candidate saved successfully",
        "candidate_id": saved.id,
        "full_name": saved.full_name,
        "email": saved.email,
    }


@app.post("/candidates/upload-resume")
async def upload_candidate_resume(
    full_name: str = Form(...),
    email: str = Form(...),
    phone: str | None = Form(None),
    summary: str | None = Form(None),
    resume: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_roles("candidate")),
):
    if not JOBS_DB:
        raise HTTPException(status_code=500, detail="Job database is empty or failed to load.")

    if JOB_INDEX is None or not JOB_INDEX.is_ready():
        raise HTTPException(status_code=500, detail="FAISS job index is not ready.")

    file_bytes = await resume.read()
    resume_text = extract_resume_text(resume.filename, file_bytes)

    if not resume_text.strip():
        raise HTTPException(status_code=400, detail="Resume text could not be extracted.")

    candidate = upsert_candidate(
        db,
        full_name=sanitize_resume_text(full_name),
        email=sanitize_resume_text(email),
        phone=sanitize_resume_text(phone) if phone else None,
        summary=sanitize_resume_text(summary) if summary else None,
        resume_text=resume_text,
        original_filename=sanitize_resume_text(resume.filename) if resume.filename else None,
    )

    skills = extract_skills(resume_text)
    scores, indices = JOB_INDEX.search(resume_text, top_k=FAISS_SHORTLIST_K)

    candidate_jobs = []
    candidate_scores = []

    for pos, job_idx in enumerate(indices):
        if 0 <= job_idx < len(JOBS_DB):
            candidate_jobs.append(JOBS_DB[job_idx])
            candidate_scores.append(scores[pos])

    ranked_jobs = rank_jobs_from_candidates(
        resume_text=resume_text,
        resume_skills=skills,
        candidate_jobs=candidate_jobs,
        semantic_scores=candidate_scores,
        top_k=FAISS_SHORTLIST_K,
        use_siamese=USE_SIAMESE,
    )

    reranked_jobs = rerank_jobs_for_resume(
        resume_text=resume_text,
        jobs=ranked_jobs,
        top_k=RECOMMENDATION_TOP_K,
    )

    for job in reranked_jobs:
        job["advice"] = build_job_advice(job)

    resume_advice = build_resume_advice(
        resume_text=resume_text,
        extracted_skills=skills,
        recommendations=reranked_jobs,
    )

    return {
        "message": "Candidate saved and matched successfully",
        "candidate_id": candidate.id,
        "filename": resume.filename,
        "extracted_skills": skills,
        "recommendations_count": len(reranked_jobs),
        "advice_summary": build_candidate_job_summary(reranked_jobs),
        "resume_advice": resume_advice,
        "recommendations": reranked_jobs,
    }


@app.post("/match-resume")
async def match_resume(
    resume: UploadFile = File(...),
    current_user: dict = Depends(require_roles("candidate")),
):
    if not JOBS_DB:
        raise HTTPException(
            status_code=500,
            detail="Job database is empty or failed to load.",
        )

    if JOB_INDEX is None or not JOB_INDEX.is_ready():
        raise HTTPException(status_code=500, detail="FAISS job index is not ready.")

    file_bytes = await resume.read()
    resume_text = extract_resume_text(resume.filename, file_bytes)

    if not resume_text.strip():
        raise HTTPException(
            status_code=400,
            detail="Resume text could not be extracted.",
        )

    skills = extract_skills(resume_text)
    scores, indices = JOB_INDEX.search(resume_text, top_k=FAISS_SHORTLIST_K)

    candidate_jobs = []
    candidate_scores = []

    for pos, job_idx in enumerate(indices):
        if 0 <= job_idx < len(JOBS_DB):
            candidate_jobs.append(JOBS_DB[job_idx])
            candidate_scores.append(scores[pos])

    ranked_jobs = rank_jobs_from_candidates(
        resume_text=resume_text,
        resume_skills=skills,
        candidate_jobs=candidate_jobs,
        semantic_scores=candidate_scores,
        top_k=FAISS_SHORTLIST_K,
        use_siamese=USE_SIAMESE,
    )

    reranked_jobs = rerank_jobs_for_resume(
        resume_text=resume_text,
        jobs=ranked_jobs,
        top_k=RECOMMENDATION_TOP_K,
    )

    for job in reranked_jobs:
        job["advice"] = build_job_advice(job)

    resume_advice = build_resume_advice(
        resume_text=resume_text,
        extracted_skills=skills,
        recommendations=reranked_jobs,
    )

    return {
        "filename": resume.filename,
        "extracted_skills": skills,
        "total_jobs_considered": len(JOBS_DB),
        "faiss_shortlist_count": len(candidate_jobs),
        "recommendations_count": len(reranked_jobs),
        "advice_summary": build_candidate_job_summary(reranked_jobs),
        "resume_advice": resume_advice,
        "recommendations": reranked_jobs,
    }


@app.post("/best-candidates")
def best_candidates(
    job: JobRequest,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_roles("employer")),
):
    job_title = sanitize_resume_text(job.job_title)
    job_description = sanitize_resume_text(job.job_description)

    if not job_description.strip():
        raise HTTPException(status_code=400, detail="Job description is required.")

    candidate_shortlist = search_best_candidates(
        db=db,
        job_description=job_description,
        top_k=EMPLOYER_SHORTLIST_K,
    )

    reranked_candidates = rerank_candidates_for_job(
        job_description=job_description,
        candidates=candidate_shortlist,
        top_k=EMPLOYER_TOP_K,
    )

    cleaned_candidates = []
    for candidate in reranked_candidates:
        candidate["advice"] = build_candidate_advice(candidate, job_title)
        candidate["employer_review"] = build_employer_candidate_review(
            candidate=candidate,
            job_title=job_title,
            job_description=job_description,
        )
        candidate.pop("resume_text_internal", None)
        cleaned_candidates.append(clean_json_value(candidate))

    response_payload = {
        "job_title": job_title,
        "candidates_count": len(cleaned_candidates),
        "advice_summary": build_employer_candidate_summary(cleaned_candidates, job_title),
        "hiring_summary": build_employer_hiring_summary(cleaned_candidates, job_title),
        "candidates": cleaned_candidates,
    }

    return clean_json_value(response_payload)