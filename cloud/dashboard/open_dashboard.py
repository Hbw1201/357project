"""Serve the UI locally, read history via pinned SSH and control one LAN board."""

import argparse
import ipaddress
import json
import re
import shutil
import socket
import subprocess
import sys
import threading
import webbrowser
from http.client import HTTPConnection, HTTPException
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

if __package__:
    from .board import ACTIONS, Board, BoardError, parse_json
    from .forward import HEADER, LIMIT, ROUTES, UNAVAILABLE
else:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from board import ACTIONS, Board, BoardError, parse_json
    from forward import HEADER, LIMIT, ROUTES, UNAVAILABLE

HOST, PORT = "127.0.0.1", 8357
URL = f"http://{HOST}:{PORT}/"
PROFILE = Path.home() / ".ssh" / "cpc357-dashboard"
ROOT = Path(__file__).resolve().parent
HISTORY = {path for path in ROUTES if path.startswith("/api/readings")}
ASSETS = {
    "/index.html": "text/html",
    "/style.css": "text/css",
    "/mark.svg": "image/svg+xml",
    "/app.js": "text/javascript",
    "/controls.js": "text/javascript",
    "/chart.js": "text/javascript",
    "/plant.js": "text/javascript",
    "/evidence/soil-response-2026-12-20.csv": "text/csv",
}
ERROR_CODES = {"invalid": 400, "blocked": 409, "busy": 409, "offline": 503,
               "storage": 500, "unconfirmed": 502, "forbidden": 403}


def ssh_command():
    host = ipaddress.IPv4Address((PROFILE / "host.txt").read_text(encoding="utf-8-sig").strip())
    user = (PROFILE / "user.txt").read_text(encoding="utf-8-sig").strip()
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_.-]{0,63}", user):
        raise ValueError("Invalid dashboard SSH user")
    ssh = shutil.which("ssh")
    key = PROFILE / "dashboard_ed25519"
    known = PROFILE / "known_hosts"
    if not ssh or not all(p.is_file() for p in (key, known)):
        raise FileNotFoundError("OpenSSH or dashboard profile missing")
    return [
        str(ssh), "-F", "none", "-T", "-C", "-a", "-x", "-i", str(key),
        "-o", "BatchMode=yes", "-o", "IdentitiesOnly=yes", "-o", "IdentityAgent=none",
        "-o", "ClearAllForwardings=yes", "-o", "StrictHostKeyChecking=yes",
        "-o", "HostKeyAlias=smartfarm-history", "-o", "UpdateHostKeys=no",
        "-o", f'UserKnownHostsFile="{known.as_posix()}"', "-o", "GlobalKnownHostsFile=none",
        "-o", "ConnectTimeout=8", "-o", "ServerAliveInterval=15", "-o", "ServerAliveCountMax=2",
        f"{user}@{host}", "dashboard",
    ]


class Link:
    def __init__(self):
        self.lock = threading.Lock()
        self.proc = None

    def close(self):
        if self.proc is not None:
            self.proc.kill()
            self.proc.wait()
            self.proc.stdin.close()
            self.proc.stdout.close()
            self.proc = None

    def exchange(self, path):
        if self.proc is None or self.proc.poll() is not None:
            self.close()
            self.proc = subprocess.Popen(
                ssh_command(), stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
        p = self.proc
        # On Windows, select() cannot watch subprocess pipes. A deadline closes both.
        deadline = threading.Timer(25, p.kill)
        deadline.start()
        try:
            p.stdin.write(path.encode("ascii") + b"\n")
            p.stdin.flush()
            frame = p.stdout.read(HEADER.size)
            if len(frame) != HEADER.size:
                raise EOFError
            status, length = HEADER.unpack(frame)
            if status not in (200, 404, 503) or length > LIMIT:
                raise OSError("Unexpected dashboard frame")
            body = p.stdout.read(length)
            if len(body) != length:
                raise EOFError
            return status, body
        finally:
            deadline.cancel()

    def fetch(self, path):
        if path not in HISTORY:
            return 404, b"Not found"
        with self.lock:
            # A connection that went stale while idle gets one immediate retry.
            attempts = 2 if self.proc is not None else 1
            for _ in range(attempts):
                try:
                    return self.exchange(path)
                except (OSError, ValueError, EOFError):
                    self.close()
            return UNAVAILABLE


class LocalServer(ThreadingHTTPServer):
    allow_reuse_address = False

    def server_bind(self):
        if self.server_address[0] != HOST:
            raise ValueError("Only IPv4 loopback is allowed")
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


class Handler(BaseHTTPRequestHandler):
    timeout = 15

    def log_message(self, *args):
        pass

    def valid_host(self):
        hosts = self.headers.get_all("Host", [])
        port = self.server.server_port
        return len(hosts) == 1 and hosts[0] in (f"{HOST}:{port}", f"localhost:{port}")

    def do_GET(self):
        if not self.valid_host():
            return self.send_error(403)
        if self.path == "/local/status":
            return self.send_json(200, self.server.board.status())
        if self.path in HISTORY:
            status, body = self.server.link.fetch(self.path)
            return self.respond(status, "application/json", body)
        # Never run UI code obtained through the cloud data connection.
        path = "/index.html" if self.path in ("/", "/?rehearsal=1", "/index.html?rehearsal=1") else self.path
        if path in ASSETS:
            try:
                body = (ROOT / path[1:]).read_bytes()
            except OSError:
                return self.respond(404, "text/plain", b"Asset unavailable")
            return self.respond(200, ASSETS[path], body)
        return self.respond(404, "text/plain", b"Not found")

    def do_POST(self):
        if (not self.valid_host()
                or self.headers.get_all("Origin") != ["http://" + self.headers["Host"]]
                or self.headers.get_all("X-SmartFarm") != ["1"]):
            return self.reject("forbidden")
        action = self.path.removeprefix("/local/")
        if not self.path.startswith("/local/") or action not in ACTIONS:
            return self.send_json(404, {"ok": False, "error": "invalid"})
        if ("Transfer-Encoding" in self.headers or len(self.headers.get_all("Content-Type", [])) != 1
                or self.headers.get_content_type() != "application/json"
                or len(self.headers.get_all("Content-Length", [])) != 1):
            return self.reject("invalid")
        try:
            size = int(self.headers["Content-Length"])
            if not 1 <= size <= 1024:
                return self.reject("invalid")
            raw = self.rfile.read(size)
            if len(raw) != size:
                return self.reject("invalid")
            data = parse_json(raw)
        except (OSError, ValueError, RecursionError):
            return self.reject("invalid")
        hosts = self.headers.get_all("X-Board-Host", [])
        if action != "host" and len(hosts) != 1:
            return self.reject("forbidden")
        try:
            result = self.server.board.post(action, data, self.headers.get("X-Board-Host"))
        except BoardError as exc:
            return self.reject(str(exc))
        return self.send_json(200, result)

    def reject(self, error):
        return self.send_json(ERROR_CODES[error], {"ok": False, "error": error})

    def send_json(self, status, data):
        self.respond(status, "application/json", json.dumps(data, allow_nan=False).encode())

    def respond(self, status, mime, body):
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-CPC357-Bridge", "1")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; "
                         "style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; "
                         "frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    do_HEAD = do_GET


def already_open():
    conn = HTTPConnection(HOST, PORT, timeout=3)
    try:
        # Unknown routes stay local. Checking this marker does not open another SSH session.
        conn.request("HEAD", "/.bridge")
        return conn.getresponse().getheader("X-CPC357-Bridge") == "1"
    except (OSError, HTTPException):
        return False
    finally:
        conn.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--rehearsal", action="store_true", help="Open the read-only local playback page")
    args = parser.parse_args()
    url = URL + ("?rehearsal=1" if args.rehearsal else "")
    try:
        server = LocalServer((HOST, PORT), Handler)
    except OSError:
        if not already_open():
            sys.exit(f"Local port {PORT} is unavailable.")
        print("Dashboard is already running at", url)
        if not args.no_browser:
            webbrowser.open(url)
        return
    with server:
        server.link = Link()
        server.board = Board()
        print("Keep this window open while using", url, flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            with server.link.lock:
                server.link.close()


if __name__ == "__main__":
    main()
