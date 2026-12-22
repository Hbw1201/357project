"""Verify that the receiver and the dashboard agree on the recorded data."""

import csv
import importlib.util
import json
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import Mock, patch

from Data_Ingest_Script import document

DASHBOARD = Path(__file__).resolve().parents[1] / "dashboard"
SPEC = importlib.util.spec_from_file_location("history", DASHBOARD / "server.py")
history = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(history)


class ArchiveTest(unittest.TestCase):
    def test_archived_samples_reach_history(self):
        # The public CSV uses a non-hardware pseudonym. Substitute a test-only ID
        # for this round trip through the same data format used by the board.
        device = "ESP8266-ABCDEF"
        docs = []
        with (DASHBOARD / "evidence/soil-response-2026-12-20.csv").open(
                encoding="utf-8-sig", newline="") as stream:
            for row in csv.DictReader(stream):
                self.assertEqual(row["device_id"], "ESP8266-DEMO")
                received = datetime.fromisoformat(row["received_utc"].replace("Z", "+00:00"))
                data = dict(device_id=device, soil_pct=int(row["soil_pct"]),
                            temperature_c=float(row["temperature_c"]),
                            humidity_pct=float(row["humidity_pct"]),
                            pump_on=json.loads(row["pump_on"]))
                doc = document(json.dumps(data).encode(), received)
                self.assertIsNotNone(doc)
                self.assertEqual(doc["timestamp"], row["received_utc"])
                docs.append(doc)

        self.assertEqual(len(docs), 12)
        collection = Mock()
        collection.find.return_value = list(reversed(docs))
        with patch.object(history, "DEVICE_ID", device):
            result = history.get_readings(collection, 1, received)
        samples = result["readings"]
        self.assertEqual([x["soil_pct"] for x in samples],
                         [0, 0, 0, 0, 0, 50, 46, 45, 45, 36, 0, 0])
        self.assertTrue(all(x["pump_on"] is False for x in samples))
        self.assertEqual(result["latest"], samples[-1])


if __name__ == "__main__":
    unittest.main()
