"""Benchmark local OCR card recognition over a directory of photos. See README.md."""

import argparse
import json
import re
import shutil
import statistics
import subprocess
import sys
import time
from collections.abc import Iterator
from pathlib import Path

from extract import Catalog, Match, Printing, extract, normalize, normalize_number

ROOT = Path(__file__).resolve().parents[2]
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}
FIELDS = ("name", "set", "number", "printing")
# Example: "Aus dem Grab holen [M10 062] (DE).jpg"
LABEL = re.compile(r"^(?P<name>.+?)(?: \[(?P<set>\w+)(?: T?(?P<number>\w+))?\])? \([^()]*\)(?: \[\d+\])?$")


def read_catalog(path: Path, languages: set[str]) -> Iterator[Printing]:
    """Read a JSON array or JSONL file of Scryfall card objects."""
    with path.open(encoding="utf-8") as file:
        if path.suffix == ".jsonl":
            cards = (json.loads(line) for line in file if line.strip())
        else:
            cards = json.load(file)
        for card in cards:
            if card.get("lang", "en") in languages:
                yield Printing(
                    card["name"],
                    card["set"].lower(),
                    normalize_number(card["collector_number"]),
                    card.get("printed_name"),
                )


def run_tesseract(image: Path, languages: str, psm: int) -> list[str]:
    result = subprocess.run(
        ["tesseract", str(image), "stdout", "-l", languages, "--psm", str(psm)],
        capture_output=True,
        encoding="utf-8",
        check=False,
    )
    if result.returncode != 0:
        detail = result.stderr.strip() or f"exit code {result.returncode}"
        raise SystemExit(f"tesseract failed on {image.name}: {detail}")
    return [line for line in result.stdout.splitlines() if line.strip()]


def label_from_filename(filename: str) -> dict[str, str]:
    found = LABEL.match(Path(filename).stem)
    return {key: value for key, value in found.groupdict().items() if value} if found else {}


def grade(expected: dict[str, str], match: Match | None) -> dict[str, bool | None]:
    """Map each labeled field to correct, wrong or None (no prediction)."""
    graded: dict[str, bool | None] = {}
    if "name" in expected:
        name = normalize(expected["name"])
        wanted = {name, name.removesuffix(" token")}
        graded["name"] = None if match is None else bool(wanted & match.names)
    if "set" in expected:
        wanted_set = expected["set"].lower()
        predicted = match and match.set_code
        graded["set"] = predicted in {wanted_set, f"t{wanted_set}"} if predicted else None
    if "number" in expected:
        predicted = match and match.number
        graded["number"] = predicted == normalize_number(expected["number"]) if predicted else None
    if "set" in graded and "number" in graded:
        pair = (graded["set"], graded["number"])
        graded["printing"] = None if None in pair else all(pair)
    return graded


def summarize(grades: list[dict[str, bool | None]]) -> list[str]:
    lines = [f"{'field':<10}{'labeled':>9}{'predicted':>11}{'precision':>11}{'recall':>8}"]
    for field in FIELDS:
        results = [g[field] for g in grades if field in g]
        predicted = [r for r in results if r is not None]
        correct = sum(predicted)
        precision = f"{correct / len(predicted):.1%}" if predicted else "n/a"
        recall = f"{correct / len(results):.1%}" if results else "n/a"
        lines.append(f"{field:<10}{len(results):>9}{len(predicted):>11}{precision:>11}{recall:>8}")
    return lines


def latency(label: str, seconds: list[float]) -> str:
    ordered = sorted(seconds)
    p95 = ordered[-(-len(ordered) * 95 // 100) - 1]
    return f"{label} latency: median {statistics.median(ordered):.3f} s, p95 {p95:.3f} s"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", type=Path, required=True, help="Scryfall JSON or JSONL")
    parser.add_argument("--images", type=Path, default=ROOT / "data/phone-scan-examples")
    parser.add_argument("--ocr-json", type=Path, help="replay saved OCR instead of running it")
    parser.add_argument("--save-ocr", type=Path, help="write OCR text for --ocr-json")
    parser.add_argument("--ground-truth", type=Path, help="default: parse the photo filenames")
    parser.add_argument("--languages", default="en,de", help="catalog languages")
    parser.add_argument("--tesseract-languages", default="eng+deu")
    parser.add_argument("--psm", type=int, default=3, help="Tesseract page segmentation mode")
    args = parser.parse_args()

    texts: dict[str, list[str]] = {}
    ocr_seconds: list[float] = []
    if args.ocr_json:
        texts = json.loads(args.ocr_json.read_text(encoding="utf-8"))
    else:
        if not shutil.which("tesseract"):
            parser.error("tesseract is not on PATH; install it or pass --ocr-json")
        images = args.images.iterdir() if args.images.is_dir() else ()
        for image in sorted(p for p in images if p.suffix.lower() in IMAGE_SUFFIXES):
            start = time.perf_counter()
            texts[image.name] = run_tesseract(image, args.tesseract_languages, args.psm)
            ocr_seconds.append(time.perf_counter() - start)
            print(f"OCR {image.name}", file=sys.stderr)
    if not texts:
        parser.error("no photos or OCR entries found")
    if args.save_ocr:
        args.save_ocr.parent.mkdir(parents=True, exist_ok=True)
        args.save_ocr.write_text(
            json.dumps(texts, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )

    truth = {name: label_from_filename(name) for name in texts}
    if args.ground_truth:
        truth = json.loads(args.ground_truth.read_text(encoding="utf-8"))
    catalog = Catalog(read_catalog(args.catalog, set(args.languages.split(","))))

    grades: list[dict[str, bool | None]] = []
    match_seconds: list[float] = []
    for name, lines in texts.items():
        start = time.perf_counter()
        match = catalog.match(extract(lines))
        match_seconds.append(time.perf_counter() - start)
        grades.append(grade(truth.get(name, {}), match))
        shown = (
            f"{min(match.names)} [{match.set_code or '?'} {match.number or '?'}]"
            if match
            else "no match"
        )
        marks = {None: "none", True: "ok", False: "WRONG"}
        detail = ", ".join(f"{field} {marks[value]}" for field, value in grades[-1].items())
        print(f"{name}: {shown} ({detail or 'unlabeled'})")

    print(f"\n{len(texts)} photos")
    print("\n".join(summarize(grades)))
    if ocr_seconds:
        print(latency("OCR", ocr_seconds))
    print(latency("Match", match_seconds))


if __name__ == "__main__":
    main()
