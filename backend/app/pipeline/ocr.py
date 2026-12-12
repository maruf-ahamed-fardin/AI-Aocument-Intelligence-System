"""OCR for scanned pages and images: OpenCV clean-up, Tesseract, Gemini vision as fallback."""
import logging
import shutil
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageSequence, UnidentifiedImageError

from app.config import get_settings
from app.pipeline import llm as llm_mod
from app.pipeline.errors import CorruptedFileError, PipelineError, safe_reason

log = logging.getLogger(__name__)
Image.MAX_IMAGE_PIXELS = 180_000_000  # decompression-bomb guard (~13k x 13k)


@dataclass
class OcrResult:
    text: str
    confidence: float | None  # 0-100, Tesseract mean word confidence; None for vision
    method: str  # ocr | vision


@lru_cache
def tesseract_available() -> bool:
    if shutil.which("tesseract"):
        return True
    win = Path(r"C:\Program Files\Tesseract-OCR\tesseract.exe")
    if win.exists():
        import pytesseract

        pytesseract.pytesseract.tesseract_cmd = str(win)
        return True
    return False


def load_image_frames(path: str | Path) -> list[np.ndarray]:
    """Load an image file as RGB frames (multi-page TIFFs give several frames)."""
    try:
        with Image.open(path) as img:
            frames = []
            for frame in ImageSequence.Iterator(img):
                frames.append(np.array(frame.convert("RGB")))
            if not frames:
                raise CorruptedFileError("Image has no frames")
            return frames
    except (UnidentifiedImageError, OSError, SyntaxError) as exc:
        raise CorruptedFileError(f"Corrupted or unreadable image: {safe_reason(exc)}") from exc
    except Image.DecompressionBombError as exc:
        raise CorruptedFileError("Image is too large") from exc


def preprocess(image: np.ndarray) -> np.ndarray:
    """Grayscale, upscale small scans, denoise, deskew and binarise."""
    gray = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY) if image.ndim == 3 else image
    h, w = gray.shape
    if w < 1600:  # low-resolution photo: upscale so characters are ~20px tall
        scale = 1600 / w
        gray = cv2.resize(gray, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    gray = cv2.fastNlMeansDenoising(gray, None, h=10, templateWindowSize=7, searchWindowSize=21)
    gray = deskew(gray)
    binary = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 31, 15)
    return binary


def estimate_skew(gray: np.ndarray) -> float:
    """Angle in degrees of the dominant text lines (positive = rotated counter-clockwise)."""
    inv = cv2.bitwise_not(gray)
    _, thresh = cv2.threshold(inv, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)
    # Join characters into line blobs so the angle follows text lines.
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (max(15, gray.shape[1] // 40), 3))
    joined = cv2.dilate(thresh, kernel, iterations=1)
    contours, _ = cv2.findContours(joined, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    angles, weights = [], []
    for c in contours:
        (cx, cy), (rw, rh), ang = cv2.minAreaRect(c)
        if rw < rh:  # make (rw, ang) describe the long side
            rw, rh = rh, rw
            ang += 90
        if rw < gray.shape[1] * 0.05 or rh == 0 or rw / rh < 3:
            continue
        # OpenCV versions disagree on the angle range; fold into [-45, 45).
        ang = ((ang + 45) % 90) - 45
        angles.append(ang)
        weights.append(rw)
    if not angles:
        return 0.0
    return float(np.average(angles, weights=weights))


def deskew(gray: np.ndarray, max_angle: float = 15.0) -> np.ndarray:
    angle = estimate_skew(gray)
    if abs(angle) < 0.3 or abs(angle) > max_angle:
        return gray
    h, w = gray.shape
    m = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1.0)
    return cv2.warpAffine(gray, m, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def tesseract_ocr(image: np.ndarray) -> OcrResult:
    import pytesseract

    data = pytesseract.image_to_data(image, config="--oem 1 --psm 4", output_type=pytesseract.Output.DICT)
    lines: dict[tuple, list[str]] = {}
    confs: list[float] = []
    for i, word in enumerate(data["text"]):
        word = word.strip()
        conf = float(data["conf"][i])
        if not word or conf < 0:
            continue
        key = (data["block_num"][i], data["par_num"][i], data["line_num"][i])
        lines.setdefault(key, []).append(word)
        confs.append(conf)
    text = "\n".join(" ".join(ws) for ws in lines.values())
    return OcrResult(text=text, confidence=float(np.mean(confs)) if confs else 0.0, method="ocr")


def ocr_image(image: np.ndarray) -> OcrResult:
    """OCR one page image. Uses Tesseract; falls back to Gemini vision when it is weak or missing."""
    settings = get_settings()
    result: OcrResult | None = None
    if tesseract_available():
        result = tesseract_ocr(preprocess(image))
        good = result.confidence is not None and result.confidence >= settings.ocr_min_confidence
        if good and len(result.text) >= 20:
            return result

    client = llm_mod.get_llm() if settings.ocr_vision_fallback else None
    if client is not None:
        try:
            text = client.vision_text(image)
            if text:
                return OcrResult(text=text, confidence=None, method="vision")
        except Exception as exc:
            log.warning("Vision OCR fallback failed: %s", exc)
    if result is not None:
        return result  # low-confidence Tesseract text is better than nothing
    raise PipelineError("No OCR engine available: install Tesseract or configure GEMINI_API_KEY")
