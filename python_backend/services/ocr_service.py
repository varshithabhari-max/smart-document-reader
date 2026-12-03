import cv2
import numpy as np
import pytesseract

LANG_MAP = {
    "en": "eng",
    "kn": "kan+eng",
    "hi": "hin+eng",
    "te": "tel+eng",
    "ta": "tam+eng",
}


def order_quad_points(pts: np.ndarray) -> np.ndarray:
    rect = np.zeros((4, 2), dtype="float32")
    s = pts.sum(axis=1)
    rect[0] = pts[np.argmin(s)]  # top-left
    rect[2] = pts[np.argmax(s)]  # bottom-right
    diff = np.diff(pts, axis=1)
    rect[1] = pts[np.argmin(diff)]  # top-right
    rect[3] = pts[np.argmax(diff)]  # bottom-left
    return rect


def warp_document_perspective(img: np.ndarray, quad: np.ndarray) -> np.ndarray:
    rect = order_quad_points(quad)
    (tl, tr, br, bl) = rect
    width_a = np.hypot(br[0] - bl[0], br[1] - bl[1])
    width_b = np.hypot(tr[0] - tl[0], tr[1] - tl[1])
    max_width = max(int(width_a), int(width_b))

    height_a = np.hypot(tr[0] - br[0], tr[1] - br[1])
    height_b = np.hypot(tl[0] - bl[0], tl[1] - bl[1])
    max_height = max(int(height_a), int(height_b))

    if max_width < 120 or max_height < 120:
        return img

    dst = np.array(
        [[0, 0], [max_width - 1, 0], [max_width - 1, max_height - 1], [0, max_height - 1]],
        dtype="float32",
    )
    matrix = cv2.getPerspectiveTransform(rect, dst)
    return cv2.warpPerspective(img, matrix, (max_width, max_height))


def analyze_document_frame_opencv(image_bytes: bytes) -> dict:
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return {"documentDetected": False, "isAligned": False, "status": "NO_DOCUMENT", "guidance": "Invalid frame."}

    h, w = img.shape[:2]
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    mean_lum = int(np.mean(gray))
    blur_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    if mean_lum < 48:
        return {"documentDetected": False, "isAligned": False, "status": "TOO_DARK", "guidance": "Lighting is too dark. Please turn on a light."}

    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    edges = cv2.Canny(blurred, 50, 150)
    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    contours = sorted(contours, key=cv2.contourArea, reverse=True)[:5]

    doc_quad = None
    for c in contours:
        peri = cv2.arcLength(c, True)
        approx = cv2.approxPolyDP(c, 0.02 * peri, True)
        if len(approx) == 4 and cv2.contourArea(approx) > (w * h * 0.15):
            doc_quad = approx.reshape(4, 2)
            break

    if doc_quad is None:
        return {"documentDetected": False, "isAligned": False, "status": "NO_DOCUMENT", "guidance": "No document detected. Hold your printed page in front of the camera."}

    ordered = order_quad_points(doc_quad)
    xs, ys = ordered[:, 0], ordered[:, 1]
    coverage = float(((xs.max() - xs.min()) * (ys.max() - ys.min())) / (w * h))
    cx = float((xs.min() + xs.max()) / (2 * w))
    cy = float((ys.min() + ys.max()) / (2 * h))

    if coverage < 0.22:
        guidance, status = "Move your camera closer.", "TOO_FAR"
    elif cx < 0.38:
        guidance, status = "Move your document to the right.", "OFF_CENTER"
    elif cx > 0.62:
        guidance, status = "Move your document to the left.", "OFF_CENTER"
    elif cy < 0.38:
        guidance, status = "Move your document downward.", "OFF_CENTER"
    elif cy > 0.62:
        guidance, status = "Move your document upward.", "OFF_CENTER"
    elif blur_score < 45:
        guidance, status = "The image is blurry. Please hold your camera steady.", "BLURRY"
    else:
        guidance, status = "Document is properly positioned.", "ALIGNED"

    return {
        "documentDetected": True,
        "isAligned": status == "ALIGNED",
        "status": status,
        "guidance": guidance,
        "metrics": {"coverage": coverage, "centerX": cx, "centerY": cy, "blurScore": blur_score, "meanLuminance": mean_lum},
    }


def preprocess_image_opencv(image_bytes: bytes, apply_threshold: bool = False) -> np.ndarray:
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Unable to decode uploaded image.")

    height, width = img.shape[:2]
    if width < 1200:
        scale = min(2.0, 1400.0 / max(1, width))
        img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    denoised = cv2.fastNlMeansDenoising(gray, h=10)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(denoised)

    if apply_threshold:
        enhanced = cv2.adaptiveThreshold(
            enhanced,
            255,
            cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
            cv2.THRESH_BINARY,
            31,
            10,
        )

    return enhanced


def extract_text_tesseract(
    image_bytes: bytes, language: str = "en", apply_threshold: bool = False
) -> dict:
    tess_lang = LANG_MAP.get(language, "eng")
    processed = preprocess_image_opencv(image_bytes, apply_threshold=apply_threshold)
    data = pytesseract.image_to_data(
        processed, lang=tess_lang, output_type=pytesseract.Output.DICT
    )
    text = pytesseract.image_to_string(processed, lang=tess_lang).strip()
    confs = [int(c) for c in data.get("conf", []) if str(c).lstrip("-").isdigit() and int(c) >= 0]
    avg_conf = round(sum(confs) / len(confs)) if confs else 0
    words = len(text.split()) if text else 0

    return {
        "text": text,
        "confidence": avg_conf,
        "wordCount": words,
        "languageCode": tess_lang,
    }
