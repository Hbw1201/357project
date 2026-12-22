"""Forced SSH command. Read one allowlisted path per line, return status, size and body."""

import os
import struct
import sys
from http.client import HTTPConnection, HTTPException


ROUTES = {
    "/": "text/html",
    "/index.html": "text/html",
    "/app.js": "text/javascript",
    "/style.css": "text/css",
    "/mark.svg": "image/svg+xml",
    "/api/readings": "application/json",
    **{f"/api/readings?hours={h}": "application/json" for h in (1, 6, 24, 168)},
}
HEADER = struct.Struct("!HI")
LIMIT = 8 * 1024 * 1024
UNAVAILABLE = (503, b'{"error":"dashboard_unavailable"}')


def fetch(path):
    if path not in ROUTES:
        return 404, b"Not found"
    # Never forward HTTP headers, arbitrary hosts, redirects or request bodies.
    conn = HTTPConnection("127.0.0.1", 8080, timeout=12)
    try:
        conn.request("GET", path)
        response = conn.getresponse()
        if response.status != 200 or response.getheader("Content-Type", "").split(";")[0] != ROUTES[path]:
            return UNAVAILABLE
        data = response.read(LIMIT + 1)
        if len(data) > LIMIT or str(len(data)) != response.getheader("Content-Length"):
            return UNAVAILABLE
        return 200, data
    except (OSError, HTTPException):
        return UNAVAILABLE
    finally:
        conn.close()


def serve(source, sink):
    while True:
        line = source.readline(64)
        if not line.endswith(b"\n") or not line.isascii():
            return
        status, data = fetch(line[:-1].decode("ascii"))
        sink.write(HEADER.pack(status, len(data)))
        sink.write(data)
        sink.flush()


if __name__ == "__main__":
    if os.getenv("SSH_ORIGINAL_COMMAND", "") not in ("", "dashboard"):
        sys.exit(1)
    try:
        serve(sys.stdin.buffer, sys.stdout.buffer)
    except BrokenPipeError:
        pass
