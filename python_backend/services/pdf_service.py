import fitz  # PyMuPDF
from .ocr_service import extract_text_tesseract


def extract_pdf_pymupdf(pdf_bytes: bytes, language: str = "en") -> dict:
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    pages = []
    needs_ocr = False

    try:
        for idx, page in enumerate(doc):
            if idx >= 40:
                break
            text = page.get_text("text").strip()
            pages.append({"pageNumber": idx + 1, "text": text})

        combined = "\n\n".join(p["text"] for p in pages if p["text"]).strip()
        if len(combined.split()) < 5:
            needs_ocr = True
            ocr_pages = []
            for idx, page in enumerate(doc):
                if idx >= 5:
                    break
                pix = page.get_pixmap(dpi=200)
                ocr_res = extract_text_tesseract(pix.tobytes("png"), language=language)
                if ocr_res["text"]:
                    ocr_pages.append(f"Page {idx + 1}\n{ocr_res['text']}")
            combined = "\n\n".join(ocr_pages).strip()

        return {
            "text": combined,
            "pageCount": len(doc),
            "wordCount": len(combined.split()) if combined else 0,
            "needsOcr": needs_ocr,
            "pages": pages,
        }
    finally:
        doc.close()
