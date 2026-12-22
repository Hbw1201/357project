"""Offline checks. Run python -B -m unittest from this directory."""

import json
import threading
import unittest
from datetime import datetime, timedelta, timezone
from http.client import HTTPConnection
from unittest.mock import patch

from server import Dashboard, Handler, get_readings, parse_reading


DEVICE_ID = "ESP8266-ABCDEF"
NOW = datetime(2026, 12, 20, 13, 14, 19, 333502, tzinfo=timezone.utc)
PAYLOAD = dict(device_id=DEVICE_ID, soil_pct=0, temperature_c=29.1, humidity_pct=31.0, pump_on=False)


def sample(age=0, **changes):
    stamp = (NOW - timedelta(seconds=age)).strftime("%Y-%m-%dT%H:%M:%S.%fZ")
    return {"timestamp": stamp, "data": json.dumps({**PAYLOAD, **changes})}


class Cursor(list):
    def sort(self, field, direction):
        return Cursor(sorted(self, key=lambda doc: doc[field], reverse=direction < 0))

    def __enter__(self):
        return self

    def __exit__(self, *args):
        pass


class Collection:
    def __init__(self, *docs):
        self.docs = docs
        self.calls = 0

    def find(self, filters, projection, max_time_ms):
        self.calls += 1
        bounds = filters["timestamp"]
        if "$lt" in bounds:
            return Cursor(d for d in self.docs if d["timestamp"] < bounds["$lt"])
        return Cursor(d for d in self.docs if bounds["$gte"] <= d["timestamp"] <= bounds["$lte"])


class ReadingsTest(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch("server.DEVICE_ID", DEVICE_ID))

    def test_order_bounds_device_and_missing_sensor(self):
        db = Collection(sample(0), sample(3600, temperature_c=None, humidity_pct=None),
                        sample(-1), sample(3601), sample(12, source="simulated"),
                        sample(15, device_id="external-cloud-smoke-test"))
        data = get_readings(db, 1, NOW)
        self.assertEqual(data["device_id"], DEVICE_ID)
        self.assertEqual(data["now"], sample()["timestamp"])
        self.assertEqual(len(data["readings"]), 2)
        first, last = data["readings"]
        self.assertEqual(first["timestamp"], sample(3600)["timestamp"])
        self.assertIsNone(first["temperature_c"])
        self.assertIsNone(first["humidity_pct"])
        self.assertEqual(data["latest"], last)
        self.assertEqual(last["soil_pct"], 0)
        self.assertIs(last["pump_on"], False)
        self.assertEqual(set(last), {"timestamp", "soil_pct", "humidity_pct", "temperature_c", "pump_on"})

    def test_no_data_and_old_device(self):
        self.assertIsNone(get_readings(Collection(), 168, NOW)["latest"])
        db = Collection(sample(8000), sample(4000, source="simulated"), sample(4500))
        result = get_readings(db, 1, NOW)
        self.assertEqual(result["readings"], [])
        self.assertEqual(result["latest"]["timestamp"], sample(4500)["timestamp"])

    def test_bad_documents_are_dropped(self):
        for changes in ({"temperature_c": float("nan")}, {"humidity_pct": 101},
                        {"humidity_pct": True}, {"temperature_c": "29"}, {"pump_on": 0},
                        {"soil_pct": True}, {"soil_pct": -1}, {"soil_pct": 100.1},
                        {"temperature_c": 80}, {"source": "simulated"}, {"private": "secret"}):
            with self.subTest(changes=changes):
                self.assertIsNone(parse_reading(sample(**changes)))
        bad = sample()
        bad["timestamp"] = "2026-02-30T10:00:00.000000Z"
        self.assertIsNone(parse_reading(bad))
        for raw in (None, {}, "[]", "not JSON", " " * 650 + sample()["data"],
                    '{"device_id":"other",' + sample()["data"][1:]):
            self.assertIsNone(parse_reading({**sample(), "data": raw}))

    def test_seven_days_do_not_drop_samples(self):
        count = 7 * 24 * 120
        db = Collection(*(sample(30 * n) for n in range(count)))
        result = get_readings(db, 168, NOW)
        self.assertEqual(len(result["readings"]), count)
        self.assertEqual(result["latest"]["timestamp"], sample()["timestamp"])


class HTTPTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = Dashboard(("127.0.0.1", 0), Collection())
        cls.worker = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.worker.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.worker.join()

    def setUp(self):
        self.server.collection = Collection()
        self.server.cache.clear()

    def request(self, path, method="GET"):
        conn = HTTPConnection(*self.server.server_address, timeout=4)
        try:
            with patch.object(Handler, "log_message"):
                conn.request(method, path)
                resp = conn.getresponse()
                return resp.status, resp.headers, resp.read()
        finally:
            conn.close()

    def test_api_defaults_head_and_cache(self):
        status, headers, body = self.request("/api/readings")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["readings"], [])
        self.assertEqual(headers["Cache-Control"], "no-store")
        status, headers, head = self.request("/api/readings?hours=1", "HEAD")
        self.assertEqual(status, 200)
        self.assertEqual(head, b"")
        self.assertEqual(int(headers["Content-Length"]), len(body))
        self.assertEqual(self.server.collection.calls, 2)  # Empty window plus latest fallback.
        for hours in (6, 24, 168):
            self.assertEqual(self.request(f"/api/readings?hours={hours}")[0], 200)

    def test_no_arbitrary_query_or_write(self):
        for query in ("hours=2", "hours=1&hours=24", "hours=1&device_id=other", "hours=-1"):
            self.assertEqual(self.request("/api/readings?" + query)[0], 400)
        for method in ("POST", "DELETE", "PUT", "PATCH"):
            self.assertEqual(self.request("/api/readings", method)[0], 405)
        self.assertEqual(self.server.collection.calls, 0)

    def test_static_allowlist_and_csp(self):
        with patch("pathlib.Path.read_bytes", return_value=b"asset"):
            for path in ("/", "/index.html", "/app.js", "/style.css", "/mark.svg"):
                status, headers, body = self.request(path)
                self.assertEqual((status, body), (200, b"asset"))
                self.assertIn("script-src 'self';", headers["Content-Security-Policy"])
            for path in ("/server.py", "/../README.md", "/%2e%2e/config.h"):
                self.assertEqual(self.request(path)[0], 404)

    def test_database_exception_is_private(self):
        with patch.object(self.server.collection, "find", side_effect=RuntimeError("private")):
            status, _, body = self.request("/api/readings")
        self.assertEqual(status, 503)
        self.assertNotIn(b"private", body)
        self.assertEqual(json.loads(body)["error"], "readings_unavailable")


if __name__ == "__main__":
    unittest.main()
