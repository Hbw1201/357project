"""Exercise the Lab 5 receiver without a running broker or database."""

import json
import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import Mock, patch

import Data_Ingest_Script as ingest
from pymongo.errors import PyMongoError


WHEN = datetime(2026, 12, 20, 22, 49, 49, 123, tzinfo=timezone(timedelta(hours=8)))
SAMPLE = dict(device_id="ESP8266-ABCDEF", soil_pct=50, temperature_c=29.6,
              humidity_pct=30.0, pump_on=False)


class IngestTests(unittest.TestCase):
    def test_utc_and_unmodified_json(self):
        for values in (SAMPLE, dict(SAMPLE, temperature_c=None, humidity_pct=None)):
            raw = json.dumps(values, separators=(",", ":"))
            self.assertEqual(ingest.document(raw.encode(), WHEN),
                             {"timestamp": "2026-12-20T14:49:49.000123Z", "data": raw})

    def test_invalid_payloads_are_not_stored(self):
        invalid = [b"\xff", b"null", b"{}", b"[", b"[]" + b" " * 511,
                   b'{"soil_pct":44,' + json.dumps(SAMPLE).encode()[1:]]
        for change in (dict(device_id="other"), dict(pump_on=1), dict(soil_pct=True),
                       dict(soil_pct=101), dict(temperature_c=float("nan")),
                       dict(humidity_pct=-1), dict(extra="unrelated")):
            invalid.append(json.dumps(dict(SAMPLE, **change)).encode())
        collection = Mock()
        for payload in invalid:
            ingest.on_message(None, collection, SimpleNamespace(payload=payload))
        collection.insert_one.assert_not_called()

    def test_subscription_on_reconnect(self):
        client = Mock()
        with self.assertLogs(ingest.LOG, "WARNING"):
            ingest.on_connect(client, None, None, SimpleNamespace(is_failure=True), None)
        client.subscribe.assert_not_called()
        for _ in range(2):
            ingest.on_connect(client, None, None, SimpleNamespace(is_failure=False), None)
        self.assertEqual(client.subscribe.call_count, 2)
        client.subscribe.assert_called_with("iot")

    def test_database_failure_does_not_print_message_or_stop_next_insert(self):
        collection = Mock()
        collection.insert_one.side_effect = [PyMongoError("sensitive detail"), None]
        message = SimpleNamespace(payload=json.dumps(SAMPLE).encode())
        with self.assertLogs(ingest.LOG, "INFO") as logs:
            ingest.on_message(None, collection, message)
            ingest.on_message(None, collection, message)
        self.assertEqual(collection.insert_one.call_count, 2)
        output = "\n".join(logs.output)
        self.assertNotIn("sensitive detail", output)
        self.assertNotIn(SAMPLE["device_id"], output)

    def test_incomplete_credentials_fail_before_network_access(self):
        with patch.dict("os.environ", {"MQTT_USERNAME": "receiver"}, clear=True):
            with self.assertRaises(SystemExit):
                ingest.main()


if __name__ == "__main__":
    unittest.main()
