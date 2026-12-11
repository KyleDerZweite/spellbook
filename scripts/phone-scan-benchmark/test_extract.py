import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from benchmark import grade, label_from_filename, summarize
from extract import Candidates, Catalog, Printing, extract, normalize, normalize_number

CATALOG = Catalog(
    [
        Printing("Bonehoard", "nec", "147"),
        Printing("Bonehoard", "mbs", "98"),
        Printing("Selhoff Occultist", "isd", "73", "Okkultist aus Sehlhof"),
        Printing("Rabbit", "tblb", "3", "Kaninchen"),
        Printing("Life // Death", "dmr", "215"),
    ]
)


class ExtractTests(unittest.TestCase):
    def test_modern_footer(self):
        found = extract(["Bonehoard (4)", "147 R", "NEC • EN CHIPPY"])
        self.assertEqual(found.names[0], "Bonehoard")
        self.assertIn("NEC", found.set_codes)
        self.assertEqual(found.numbers, ["4", "147"])

    def test_copyright_line_yields_only_the_collector_number(self):
        found = extract(["© 1993-2011 Wizards of the Coast LLC 073/264"])
        self.assertEqual(found.names, [])
        self.assertEqual(found.numbers, ["73"])

    def test_number_suffix_and_four_digits_outside_copyright(self):
        self.assertEqual(extract(["012a", "2022 R"]).numbers, ["12a", "2022"])

    def test_set_code_with_digit_and_power_toughness(self):
        found = extract(["M10 • EN", "gets +1/+1"])
        self.assertIn("M10", found.set_codes)
        self.assertEqual(found.numbers, [])

    def test_empty_input(self):
        self.assertEqual(extract([]), Candidates([], [], []))

    def test_normalization(self):
        self.assertEqual(normalize("Ältester, des  Baus!"), "altester des baus")
        self.assertEqual(normalize_number("0003"), "3")
        self.assertEqual(normalize_number("000"), "0")


class MatchTests(unittest.TestCase):
    def match(self, *lines):
        return CATALOG.match(extract(lines))

    def test_fuzzy_name_and_footer_select_one_printing(self):
        found = self.match("Bonehoarcl", "147 R", "NEC • EN")
        self.assertEqual((found.set_code, found.number), ("nec", "147"))

    def test_number_alone_selects_among_name_printings(self):
        self.assertEqual(self.match("Bonehoard", "98/155").set_code, "mbs")

    def test_name_alone_leaves_printing_open(self):
        found = self.match("Bonehoard")
        self.assertIn("bonehoard", found.names)
        self.assertIsNone(found.set_code)
        self.assertIsNone(found.number)

    def test_footer_alone(self):
        self.assertIn("bonehoard", self.match("147 R", "NEC • EN").names)

    def test_localized_name_token_and_face(self):
        self.assertEqual(self.match("Okkultist aus Sehlhof |").set_code, "isd")
        self.assertEqual(self.match("Kaninchen", "T 0003", "BLB • DE").set_code, "tblb")
        self.assertEqual(self.match("Death", "215").set_code, "dmr")

    def test_unknown_text_is_not_a_match(self):
        self.assertIsNone(self.match("wholly unrelated words", "999"))


class ReportTests(unittest.TestCase):
    def test_filename_labels(self):
        self.assertEqual(
            label_from_filename("Aus dem Grab holen [M10 062] (DE).jpg"),
            {"name": "Aus dem Grab holen", "set": "M10", "number": "062"},
        )
        self.assertEqual(label_from_filename("Kaninchen [BLB T0003] (DE).jpg")["number"], "0003")
        self.assertEqual(label_from_filename("Ebene (DE).jpg"), {"name": "Ebene"})
        self.assertEqual(
            label_from_filename("Forest [NEO] (EN) [224904].jpg"), {"name": "Forest", "set": "NEO"}
        )

    def test_grading_separates_wrong_from_missing(self):
        expected = {"name": "Bonehoard", "set": "NEC", "number": "147"}
        name_only = CATALOG.match(extract(["Bonehoard"]))
        self.assertEqual(
            grade(expected, name_only),
            {"name": True, "set": None, "number": None, "printing": None},
        )
        wrong = CATALOG.match(extract(["Bonehoard", "98"]))
        self.assertFalse(grade(expected, wrong)["printing"])
        self.assertIsNone(grade(expected, None)["name"])

    def test_summary(self):
        row = summarize([{"name": True}, {"name": False}, {"name": None}])[1]
        self.assertEqual(row.split(), ["name", "3", "2", "50.0%", "33.3%"])


if __name__ == "__main__":
    unittest.main()
