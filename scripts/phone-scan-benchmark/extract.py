"""Extract card identity from OCR lines and match it against a catalog. No I/O."""

import re
import unicodedata
from collections import Counter, defaultdict
from collections.abc import Iterable
from difflib import SequenceMatcher
from typing import NamedTuple

NAME_THRESHOLD = 0.8
NAME_LINES = 12
SHORTLIST = 20

SET_CODE = re.compile(r"\b[A-Z0-9]{3,5}\b")
COLLECTOR_NUMBER = re.compile(r"(?<![\w+/.,-])T?(\d+[a-zA-Z]?)(?![\w+])(?:\s*/\s*\d+)?")
YEARS = re.compile(r"\b(?:19|20)\d{2}(?:\s*-\s*(?:19|20)\d{2})?\b")
COPYRIGHT = re.compile(r"©|wizards|coast", re.IGNORECASE)


class Printing(NamedTuple):
    name: str
    set_code: str
    number: str
    printed_name: str | None = None

    @property
    def key(self) -> tuple[str, str]:
        return self.set_code, self.number


class Candidates(NamedTuple):
    names: list[str]
    set_codes: list[str]
    numbers: list[str]


class Match(NamedTuple):
    """A recognized card. Set and number are None when the printing is ambiguous."""

    names: frozenset[str]
    set_code: str | None
    number: str | None


def normalize(text: str) -> str:
    """Fold case and accents, and drop everything except letters and digits."""
    decomposed = unicodedata.normalize("NFKD", text.casefold().replace("’", "'"))
    plain = "".join(c for c in decomposed if not unicodedata.combining(c))
    return " ".join(re.sub(r"[^\w\s]|_", "", plain).split())


def normalize_number(number: str) -> str:
    return number.lower().lstrip("0") or "0"


def extract(lines: Iterable[str]) -> Candidates:
    names: list[str] = []
    set_codes: list[str] = []
    numbers: list[str] = []
    for line in lines:
        is_copyright = bool(COPYRIGHT.search(line))
        words = re.findall(r"[^\W\d_][\w'’,\-]*", line)
        if not is_copyright and any(len(word) >= 3 for word in words):
            names.append(" ".join(words))
        # Mixed digits and letters are valid codes (M10); digits alone are collector numbers.
        set_codes += [code for code in SET_CODE.findall(line) if not code.isdigit()]
        # Copyright years look like collector numbers, so drop them on that line only.
        footer = YEARS.sub(" ", line) if is_copyright else line
        numbers += map(normalize_number, COLLECTOR_NUMBER.findall(footer))
    return Candidates(
        list(dict.fromkeys(names))[:NAME_LINES],
        list(dict.fromkeys(set_codes)),
        list(dict.fromkeys(numbers)),
    )


def trigrams(text: str) -> set[str]:
    padded = f"  {text} "
    return {padded[i : i + 3] for i in range(len(padded) - 2)}


class Catalog:
    def __init__(self, printings: Iterable[Printing]):
        self.by_key: dict[tuple[str, str], list[Printing]] = defaultdict(list)
        self.by_alias: dict[str, list[Printing]] = defaultdict(list)
        self.by_trigram: dict[str, list[str]] = defaultdict(list)
        for printing in printings:
            self.by_key[printing.key].append(printing)
            for alias in aliases(printing):
                self.by_alias[alias].append(printing)
        for alias in self.by_alias:
            for gram in trigrams(alias):
                self.by_trigram[gram].append(alias)

    def find_name(self, names: Iterable[str]) -> tuple[str | None, float]:
        """Return the best catalog alias. Earlier lines win ties: the name is printed on top."""
        best, best_score = None, 0.0
        for name in map(normalize, names):
            hits = Counter(a for gram in trigrams(name) for a in self.by_trigram.get(gram, ()))
            # Rank by Dice so a long alias does not win on raw overlap alone.
            ranked = sorted(hits, key=lambda a: -2 * hits[a] / (len(a) + len(name)))
            for alias in ranked[:SHORTLIST]:
                score = SequenceMatcher(None, name, alias).ratio()
                if score > best_score:
                    best, best_score = alias, score
        return best, best_score

    def match(self, candidates: Candidates) -> Match | None:
        alias, score = self.find_name(candidates.names)
        numbers = set(candidates.numbers)
        # Tokens print the parent set code, while the catalog prefixes it with "t".
        codes = {c.lower() for c in candidates.set_codes}
        codes |= {f"t{code}" for code in codes}

        if alias is None or score < NAME_THRESHOLD:
            # Without a name, accept the footer only when it identifies one printing.
            keys = [(c, n) for c in codes for n in numbers if (c, n) in self.by_key]
            return to_match(self.by_key[keys[0]]) if len(keys) == 1 else None

        pool = self.by_alias[alias]
        for selected in (
            [p for p in pool if p.set_code in codes and p.number in numbers],
            [p for p in pool if p.set_code in codes],
            [p for p in pool if p.number in numbers],
        ):
            if selected:
                return to_match(selected)
        return to_match(pool)


def aliases(printing: Printing) -> set[str]:
    names = [n for n in (printing.name, printing.printed_name) if n]
    faces = [face for name in names for face in name.split("//")]
    return {normalize(name) for name in names + faces} - {""}


def to_match(printings: list[Printing]) -> Match:
    sets = {p.set_code for p in printings}
    numbers = {p.number for p in printings}
    return Match(
        frozenset().union(*map(aliases, printings)),
        sets.pop() if len(sets) == 1 else None,
        numbers.pop() if len(numbers) == 1 else None,
    )
