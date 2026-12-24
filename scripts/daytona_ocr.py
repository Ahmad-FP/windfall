#!/usr/bin/env python3
"""
Windfall independent CPU OCR runner for Daytona sandboxes.
Runs the newest available PaddleOCR ONNX model via RapidOCR (PP-OCRv6 / PP-OCRv5 / PP-OCRv4),
groups horizontally aligned receipt tokens into clean rows, and emits structured JSON.
"""

import json
import sys
import time
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps
import numpy as np
from rapidocr import EngineType, OCRVersion, RapidOCR


def pick_newest_ocr_version():
    for name in ("PPOCRV6", "PPOCRV5", "PPOCRV4"):
        if hasattr(OCRVersion, name):
            return name, getattr(OCRVersion, name)
    return "DEFAULT", None


def build_engine():
    ver_name, ver_enum = pick_newest_ocr_version()
    params = {
        "Det.engine_type": EngineType.ONNXRUNTIME,
        "Rec.engine_type": EngineType.ONNXRUNTIME,
        "Cls.engine_type": EngineType.ONNXRUNTIME,
    }
    if ver_enum is not None:
        params["Det.ocr_version"] = ver_enum
        params["Rec.ocr_version"] = ver_enum
    try:
        engine = RapidOCR(params=params)
        return ver_name, engine
    except Exception:
        # Fall back cleanly if the newest enum lacks a prebuilt ONNX pair on CPU.
        if ver_name == "PPOCRV6" and hasattr(OCRVersion, "PPOCRV5"):
            params["Det.ocr_version"] = OCRVersion.PPOCRV5
            params["Rec.ocr_version"] = OCRVersion.PPOCRV5
            return "PPOCRV5", RapidOCR(params=params)
        return "DEFAULT", RapidOCR()


def extract_items(result):
    items = []
    # RapidOCR 3.x returns a RapidOCROutput object with boxes, txts, scores.
    boxes = getattr(result, "boxes", None)
    txts = getattr(result, "txts", None)
    scores = getattr(result, "scores", None)
    if txts is not None:
        n = len(txts)
        for i in range(n):
            text = str(txts[i]).strip()
            if not text:
                continue
            conf = float(scores[i]) if scores is not None and i < len(scores) else 0.0
            box = boxes[i] if boxes is not None and i < len(boxes) else None
            if box is not None:
                ys = [float(pt[1]) for pt in box]
                xs = [float(pt[0]) for pt in box]
                y_mid = (min(ys) + max(ys)) / 2.0
                height = max(8.0, max(ys) - min(ys))
                x_left = min(xs)
            else:
                y_mid, height, x_left = float(i * 20), 16.0, 0.0
            items.append((y_mid, x_left, height, text, conf))
        return items

    # Tuple/list fallback for older RapidOCR outputs.
    raw_list = result[0] if isinstance(result, tuple) else result
    if isinstance(raw_list, list):
        for i, entry in enumerate(raw_list):
            if len(entry) >= 3:
                box, text, conf = entry[0], str(entry[1]).strip(), float(entry[2])
                if not text:
                    continue
                ys = [float(pt[1]) for pt in box]
                xs = [float(pt[0]) for pt in box]
                items.append(((min(ys) + max(ys)) / 2.0, min(xs), max(8.0, max(ys) - min(ys)), text, conf))
    return items


def group_receipt_rows(items):
    if not items:
        return []
    # Sort top-to-bottom first, then cluster tokens sharing the same receipt row.
    sorted_items = sorted(items, key=lambda it: (it[0], it[1]))
    rows = []
    for item in sorted_items:
        y_mid, x_left, height, text, conf = item
        placed = False
        for row in rows:
            tol = max(row["avg_h"], height) * 0.55
            if abs(y_mid - row["y"]) <= tol:
                row["tokens"].append((x_left, text, conf))
                n = len(row["tokens"])
                row["y"] = (row["y"] * (n - 1) + y_mid) / n
                row["avg_h"] = (row["avg_h"] * (n - 1) + height) / n
                placed = True
                break
        if not placed:
            rows.append({"y": y_mid, "avg_h": height, "tokens": [(x_left, text, conf)]})

    rows.sort(key=lambda r: r["y"])
    lines = []
    for row in rows:
        row["tokens"].sort(key=lambda t: t[0])
        joined = " ".join(t[1] for t in row["tokens"]).strip()
        avg_conf = sum(t[2] for t in row["tokens"]) / max(1, len(row["tokens"]))
        if joined:
            lines.append({"text": joined, "confidence": round(avg_conf, 4)})
    return lines


def warmup():
    ver_name, engine = build_engine()
    dummy = Image.new("RGB", (320, 80), (255, 255, 255))
    draw = ImageDraw.Draw(dummy)
    draw.text((20, 24), "TOTAL DUE $100.00", fill=(0, 0, 0))
    _ = engine(np.array(dummy))
    print(json.dumps({"warmed": True, "ocrVersion": ver_name}))


def run_ocr(image_path: str):
    t0 = time.time()
    ver_name, engine = build_engine()

    img = Image.open(image_path)
    img = ImageOps.exif_transpose(img).convert("RGB")
    # Cap huge phone photos to 2200px max edge for fast CPU inference while keeping small print sharp.
    max_edge = max(img.size)
    if max_edge > 2200:
        scale = 2200.0 / max_edge
        img = img.resize((int(img.width * scale), int(img.height * scale)), Image.Resampling.LANCZOS)

    arr = np.array(img)
    result = engine(arr)
    items = extract_items(result)
    lines = group_receipt_rows(items)

    avg_conf = (
        round(sum(l["confidence"] for l in lines) / len(lines), 4) if lines else 0.0
    )
    full_text = "\n".join(l["text"] for l in lines)

    import rapidocr as _ro
    payload = {
        "engine": f"rapidocr-{getattr(_ro, '__version__', '3.x')}",
        "ocrVersion": ver_name,
        "elapsedMs": int((time.time() - t0) * 1000),
        "avgConfidence": avg_conf,
        "lineCount": len(lines),
        "lines": lines,
        "fullText": full_text,
    }
    print(json.dumps(payload))


if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "--warmup":
        warmup()
    elif len(sys.argv) >= 2 and Path(sys.argv[1]).exists():
        run_ocr(sys.argv[1])
    else:
        print(json.dumps({"error": "Usage: windfall_ocr.py <image_path> | --warmup"}))
        sys.exit(1)
