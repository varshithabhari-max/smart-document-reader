import os
import sqlite3
from datetime import datetime, timezone
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

from services.ocr_service import extract_text_tesseract
from services.pdf_service import extract_pdf_pymupdf

load_dotenv()

DB_PATH = os.path.join(os.path.dirname(__file__), "visionvoice.db")
MAX_BYTES = 15 * 1024 * 1024

app = FastAPI(title="VisionVoice FastAPI Backend")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["*"],
)


def init_db():
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS accessibility_settings (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                language TEXT NOT NULL DEFAULT 'en',
                voice_name TEXT NOT NULL DEFAULT '',
                speech_rate REAL NOT NULL DEFAULT 1.0,
                font_size INTEGER NOT NULL DEFAULT 18,
                high_contrast INTEGER NOT NULL DEFAULT 0,
                auto_read_on_scan INTEGER NOT NULL DEFAULT 0,
                audio_confirmations INTEGER NOT NULL DEFAULT 1,
                updated_at TEXT NOT NULL
            )
            """
        )


init_db()


class AiRequest(BaseModel):
    mode: str
    documentText: str
    question: str | None = None
    languageLabel: str | None = "English"
    consent: bool = False


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "ocrEngine": "pytesseract + opencv",
        "pdfEngine": "pymupdf",
        "database": "sqlite",
        "aiConfigured": bool(os.getenv("GEMINI_API_KEY")),
    }


@app.post("/api/ocr")
async def ocr_endpoint(
    file: UploadFile = File(...),
    language: str = Form("en"),
    threshold: bool = Form(False),
):
    if file.content_type not in {"image/jpeg", "image/jpg", "image/png", "image/webp"}:
        raise HTTPException(status_code=400, detail="Unsupported image format.")
    raw = await file.read()
    if len(raw) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="Image exceeds 15 MB limit.")
    result = extract_text_tesseract(raw, language=language, apply_threshold=threshold)
    return {"success": True, **result, "warnings": [], "preprocessing": {"appliedSteps": ["OpenCV CLAHE", "Grayscale"]}}


@app.post("/api/pdf")
async def pdf_endpoint(file: UploadFile = File(...), language: str = Form("en")):
    if file.content_type != "application/pdf" and not (file.filename or "").lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Invalid PDF file.")
    raw = await file.read()
    if len(raw) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="PDF exceeds 15 MB limit.")
    result = extract_pdf_pymupdf(raw, language=language)
    return {"success": True, "fileName": file.filename, **result, "warnings": []}


@app.post("/api/ai/analyze")
def ai_analyze(req: AiRequest):
    if not req.consent:
        raise HTTPException(status_code=400, detail="Explicit user consent is required.")
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(status_code=503, detail="GEMINI_API_KEY is not configured.")
    from google import genai

    client = genai.Client(api_key=api_key)
    prompt = f"Mode: {req.mode}\nQuestion: {req.question or ''}\nRespond in {req.languageLabel}:\n{req.documentText[:35000]}"
    resp = client.models.generate_content(model="gemini-4-hydrogen", contents=prompt)
    return {"success": True, "answer": (resp.text or "").strip(), "model": "gemini-4-hydrogen", "mode": req.mode}
