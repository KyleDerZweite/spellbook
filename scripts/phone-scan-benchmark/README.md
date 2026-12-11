# Phone scan OCR benchmark

- Status: Prototype
- Last Reviewed: 2026-12-11
- Source of Truth: code in this directory
- Update Triggers:
  - CLI options, input formats or matching rules
- Related Docs:
  - [ADR-0023](../../docs/internals/adr/0023-local-recognition-in-scanner-clients.md)
  - [Mobile and scan](../../docs/internals/11_mobile_and_scan.md)
  - [Issue #499](https://github.com/KyleDerZweite/spellbook/issues/499)

Measures how well local OCR identifies cards in phone photos by name, set code and collector number.
It needs Python 3.12 or newer and has no Python dependencies. Photo runs also need `tesseract` with
the `eng` and `deu` language data. Everything runs locally.

## Run

Pass a Scryfall bulk export, either a JSON array or JSONL. Use `all-cards` for German names. It is
several GB, so pass JSONL, which is read line by line.

```sh
python3 scripts/phone-scan-benchmark/benchmark.py \
  --images data/phone-scan-examples \
  --catalog data/all-cards.jsonl \
  --save-ocr .local/ocr.json
```

Replace `--images` with `--ocr-json .local/ocr.json` to replay saved text without Tesseract. The
file maps each photo filename to a list of OCR lines. `--help` lists all options.

## Ground truth

Expected values come from filenames such as `Bonehoard [NEC 147] (EN).jpg`, where set and number are
optional. To override them, pass `--ground-truth` with a JSON file:

```json
{ "photo.jpg": { "name": "Bonehoard", "set": "NEC", "number": "147" } }
```

Precision is correct predictions divided by all predictions. Recall is correct predictions divided
by labeled photos. An ambiguous set or number counts as no prediction. The `printing` row needs both
a set and a number label.

## Test

```sh
python3 -m unittest scripts/phone-scan-benchmark/test_extract.py
```
