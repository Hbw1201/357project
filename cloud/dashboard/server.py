"""Read-only dashboard for the CPC357 Lab 5 smartfarm.iot collection."""

import json
import os
import re
import threading
import time
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


DEVICE_ID = os.getenv("SMARTFARM_DEVICE_ID", "")
if DEVICE_ID and not re.fullmatch(r"ESP8266-[0-9A-F]{6}", DEVICE_ID):
    raise ValueError("SMARTFARM_DEVICE_ID must be ESP8266- followed by six uppercase hex digits")
FIELDS = {"device_id", "temperature_c", "humidity_pct", "soil_pct", "pump_on"}
STAMP = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{6}Z")
ROOT = Path(__file__).resolve().parent
FILES = {
    "/": ("index.html", "text/html"),
    "/index.html": ("index.html", "text/html"),
    "/style.css": ("style.css", "text/css"),
    "/app.js": ("app.js", "text/javascript"),
    "/mark.svg": ("mark.svg", "image/svg+xml"),
}


def unique_keys(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("duplicate key")
    return result


def parse_reading(doc):
    """Accept only the five fields sent by the physical board's firmware."""
    stamp, raw = doc.get("timestamp"), doc.get("data")
    if not isinstance(stamp, str) or not STAMP.fullmatch(stamp):
        return None
    if not isinstance(raw, str) or len(raw) > 512:
        return None
    try:
        datetime.fromisoformat(stamp[:-1])  # Reject impossible calendar dates.
        data = json.loads(raw, object_pairs_hook=unique_keys)
    except (ValueError, RecursionError):
        return None
    if not DEVICE_ID or not isinstance(data, dict) or data.keys() != FIELDS or data["device_id"] != DEVICE_ID:
        return None
    temp, rh, soil = data["temperature_c"], data["humidity_pct"], data["soil_pct"]
    if type(soil) is not int or not 0 <= soil <= 100 or type(data["pump_on"]) is not bool:
        return None
    # Match dht11.cpp. Preserve missing samples instead of converting null to zero.
    if temp is not None and (type(temp) not in (int, float) or not -40 < temp < 80):
        return None
    if rh is not None and (type(rh) not in (int, float) or not 0 <= rh <= 100):
        return None
    del data["device_id"]
    return {"timestamp": stamp, **data}


def get_readings(collection, hours, now):
    # Lab 5 stores fixed-width UTC strings, so the range comparisons are lexical.
    end = now.strftime("%Y-%m-%dT%H:%M:%S.%fZ")
    start = (now - timedelta(hours=hours)).strftime("%Y-%m-%dT%H:%M:%S.%fZ")

    def query(bounds):
        # Limit irrelevant traffic from the shared topic before fetching documents.
        filters = {"timestamp": bounds, "data": {"$regex": rf"(?s)^.{{0,512}}{DEVICE_ID}.{{0,512}}$"}}
        return collection.find(filters, {"_id": 0, "timestamp": 1, "data": 1}, max_time_ms=5000)

    cursor = query({"$gte": start, "$lte": end})
    rows = [row for doc in cursor if (row := parse_reading(doc)) and start <= row["timestamp"] <= end]
    rows.sort(key=lambda row: row["timestamp"])
    if rows:
        latest = rows[-1]
    else:
        # Retain an offline board's last known value without filling the plot.
        latest = None
        with query({"$lt": start}).sort("timestamp", -1) as older:
            for doc in older:
                row = parse_reading(doc)
                if row and row["timestamp"] < start:
                    latest = row
                    break
    return {"device_id": DEVICE_ID, "now": end, "latest": latest, "readings": rows}


class Dashboard(ThreadingHTTPServer):
    def __init__(self, address, collection):
        self.collection = collection
        self.cache = {}
        self.lock = threading.Lock()
        super().__init__(address, Handler)

    def body(self, hours):
        # At most four responses. Share each DB read across nearby page refreshes.
        with self.lock:
            cached = self.cache.get(hours)
            if cached and time.monotonic() - cached[0] < 5:
                return cached[1]
            result = get_readings(self.collection, hours, datetime.now(timezone.utc))
            body = json.dumps(result, separators=(",", ":"), allow_nan=False).encode()
            self.cache[hours] = time.monotonic(), body
            return body


class Handler(BaseHTTPRequestHandler):
    server_version = "CPC357"
    sys_version = ""
    timeout = 15

    def respond(self, status, mime, body):
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store" if mime == "application/json" else "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; "
                         "style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; "
                         "frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        if status == 405:
            self.send_header("Allow", "GET, HEAD")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_GET(self):
        path, _, query = self.path.partition("?")
        if path == "/api/readings":
            match = re.fullmatch(r"hours=(1|6|24|168)", query or "hours=1")
            if not match:
                return self.respond(400, "application/json", b'{"error":"invalid_hours"}')
            try:
                body = self.server.body(int(match[1]))
            except Exception as exc:
                self.log_error("Readings unavailable (%s)", type(exc).__name__)
                return self.respond(503, "application/json", b'{"error":"readings_unavailable"}')
            return self.respond(200, "application/json", body)

        if path in FILES:
            name, mime = FILES[path]
            try:
                body = (ROOT / name).read_bytes()
            except OSError:
                return self.respond(404, "text/plain", b"Not found")
            return self.respond(200, mime, body)
        return self.respond(404, "text/plain", b"Not found")

    do_HEAD = do_GET

    def do_POST(self):
        self.respond(405, "text/plain", b"Method not allowed")

    do_PUT = do_DELETE = do_PATCH = do_OPTIONS = do_POST


if __name__ == "__main__":
    if not DEVICE_ID:
        raise SystemExit("Set SMARTFARM_DEVICE_ID to the board's MQTT device_id before starting.")
    from pymongo import MongoClient

    host = os.getenv("DASHBOARD_HOST", "127.0.0.1")
    port = int(os.getenv("DASHBOARD_PORT", "8080"))
    with MongoClient("mongodb://127.0.0.1:27017", serverSelectionTimeoutMS=3000,
                     socketTimeoutMS=6500) as client:
        with Dashboard((host, port), client.smartfarm.iot) as server:
            server.serve_forever()
