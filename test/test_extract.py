import csv
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from examples.extract import SAMPLE, extract


def cli(*args):
    return subprocess.run([sys.executable, "examples/extract.py", *args],
                          capture_output=True, encoding="utf-8", timeout=10)


class ExtractionTests(unittest.TestCase):
    def test_identity_is_per_session_not_title_or_path(self):
        result = extract(SAMPLE)
        self.assertEqual(result["matches"], 5)
        self.assertEqual(result["skipped"], [{"match": 2, "reason": "Repeated id"}])
        rows = result["rows"]
        self.assertEqual([r["id"] for r in rows], ["W10", "W11", "W12", "W13"])
        self.assertEqual(rows[0]["title"], "Two-colour Riso")
        self.assertEqual(rows[0]["title"], rows[2]["title"])
        self.assertEqual(rows[0]["url"], rows[2]["url"])
        self.assertNotEqual(rows[0]["starts"], rows[2]["starts"])

    def test_free_is_not_unknown(self):
        result = extract(SAMPLE)
        self.assertEqual([r["price_cents"] for r in result["rows"]], [1850, 0, 1850, None])
        self.assertEqual(result["rows"][1]["title"], "Ink & paper")
        self.assertEqual(result["rows"][1]["url"], "https://studio.example/workshops/ink")

    def test_schedule_and_all_cards(self):
        self.assertEqual(len(extract(SAMPLE, mode="all")["rows"]), 5)
        self.assertEqual(extract(SAMPLE, ".schedule .session")["skipped"], [])
        broad = extract(SAMPLE, "article", "all")
        self.assertEqual(broad["skipped"], [{"match": 6, "reason": "Missing id, link or time"}])
        self.assertEqual(extract(SAMPLE, ".absent")["matches"], 0)

    def test_bad_first_copy_does_not_displace_valid_record(self):
        for old, new in [('value="1850"', 'value="-7"'), ('href="riso"', 'href="//other.invalid"'),
                         ('href="riso"', 'href="javascript:void(0)"'), ('href="riso"', 'href=""')]:
            with self.subTest(value=new):
                result = extract(SAMPLE.replace(old, new, 1))
                self.assertEqual(result["skipped"][0]["match"], 1)
                self.assertEqual(len(result["rows"]), 4)
                self.assertEqual(result["rows"][0]["id"], "W10")

    def test_csv_and_json_cli(self):
        result = cli("--format", "csv")
        self.assertEqual(result.returncode, 0, result.stderr)
        rows = list(csv.DictReader(io.StringIO(result.stdout)))
        self.assertEqual([r["price_cents"] for r in rows], ["1850", "0", "1850", ""])
        self.assertEqual(json.loads(cli().stdout), extract(SAMPLE))

    def test_file_round_trip_and_selector(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "sample.html"
            path.write_text(cli("--format", "html").stdout, encoding="utf-8")
            output = cli("--file", str(path), "--selector", ".session[data-state='open']")
            self.assertEqual(output.returncode, 0, output.stderr)
            self.assertEqual([r["id"] for r in json.loads(output.stdout)["rows"]],
                             ["W10", "W11", "W13"])

    def test_errors_are_diagnostic(self):
        for args in [("--selector", "article["), ("--file", "missing-input.html"), ("--mode", "bad")]:
            result = cli(*args)
            self.assertEqual(result.returncode, 2)
            self.assertIn("error:", result.stderr)
            self.assertNotIn("Traceback", result.stderr)
