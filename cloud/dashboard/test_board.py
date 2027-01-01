"""Integration tests. Both the fake board and the dashboard bind to loopback only."""

import json
import tempfile
import threading
import unittest
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import Mock, patch
from urllib.parse import parse_qsl

import board
import open_dashboard as client


TEST_HOST = "10.1.2.4"
STATUS = dict(ip=TEST_HOST, ver="0.1.1", ap=0, rssi=-37, time="03:22:54",
              soil=0, adc=1018, temp=29.9, hum=29, dht=1, pump=0, run=0, off=8414,
              fault=0, pause=0, cool=0, mode=2, rly=0, lv=0, start="20:41", dur=600,
              cdry=20, cwet=99, cmax=600, cgap=60, max=600, gap=60)


class FakeESP(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send_data(self, data):
        raw = json.dumps(data).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        if self.path == "/api/status":
            self.send_data(self.server.state)
        elif self.path == "/api/scan":
            self.send_data([{"s": "Garden", "r": -45}])
        else:
            self.send_error(404)

    def do_POST(self):
        data = dict(parse_qsl(self.rfile.read(int(self.headers["Content-Length"])).decode(),
                              keep_blank_values=True))
        self.server.commands.append((self.path, data))
        if self.server.lost_ack:
            return
        if self.server.ignored:
            return self.send_data({"ok": True})
        if self.path == "/api/pump":
            self.server.state["pump"] = int(data["on"])
        if self.path == "/api/config":
            for key, value in data.items():
                if key in ("max", "gap"):
                    self.server.state[key] = int(value)
                self.server.state[board.STATUS_KEYS.get(key, key)] = value if key == "start" else int(value)
        self.send_data({"ok": True})


class LocalBridgeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.esp = ThreadingHTTPServer(("127.0.0.1", 0), FakeESP)
        cls.local = client.LocalServer(("127.0.0.1", 0), client.Handler)
        cls.host = "%s:%s" % cls.local.server_address
        for server in (cls.local, cls.esp):
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            cls.addClassCleanup(thread.join)
            cls.addClassCleanup(server.server_close)
            cls.addClassCleanup(server.shutdown)

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.profile = Path(tmp.name) / "settings" / "ip.txt"
        self.esp.state = STATUS.copy()
        self.esp.commands = []
        self.esp.lost_ack = False
        self.esp.ignored = False
        self.local.board = board.Board(self.profile)
        self.local.board.host = TEST_HOST
        self.local.link = Mock()
        self.local.link.fetch.return_value = (200, b'{"readings":[]}')
        self.headers = {"Origin": "http://" + self.host, "X-SmartFarm": "1",
                        "X-Board-Host": TEST_HOST, "Content-Type": "application/json"}
        self.lan = self.enterContext(patch.object(board, "HTTPConnection",
                                                 side_effect=self.fake_conn))

    def fake_conn(self, host, port, timeout):
        self.assertIn(host, (TEST_HOST, "10.1.2.3"))
        self.assertEqual(port, 80)
        return HTTPConnection(*self.esp.server_address, timeout=timeout)

    def request(self, path, method="GET", body=None, headers=None):
        conn = HTTPConnection(*self.local.server_address, timeout=4)
        try:
            # Send the complete fixture in one write. On Windows an early rejection
            # can close the loopback socket between separate header and body writes.
            chunks = []
            with patch.object(conn, "send", chunks.append):
                conn.request(method, path, body, headers or {})
            conn.send(b"".join(chunks))
            res = conn.getresponse()
            data = res.read()
            if res.headers.get_content_type() == "application/json":
                data = json.loads(data)
            return res.status, data
        finally:
            conn.close()

    def post(self, action, data):
        return self.request("/local/" + action, "POST", json.dumps(data), self.headers)

    def test_first_start_waits_for_explicit_address(self):
        self.local.board = board.Board(self.profile)
        self.assertEqual(self.request("/local/status")[1],
                         {"online": False, "host": "", "status": None})
        self.lan.assert_not_called()

    def test_local_assets_never_use_cloud_or_board(self):
        for path in ("/", "/?rehearsal=1", "/app.js", "/style.css", "/plant.js",
                     "/evidence/soil-response-2026-12-20.csv"):
            self.assertEqual(self.request(path)[0], 200)
        for path in ("/api/pump", "/local/wifi", "/board.py", "/../README.md",
                     "/api/readings?hours=999"):
            self.assertEqual(self.request(path)[0], 404)
        self.local.link.fetch.assert_not_called()
        self.lan.assert_not_called()
        self.assertEqual(self.request("/api/readings?hours=24"), (200, {"readings": []}))
        self.local.link.fetch.assert_called_once_with("/api/readings?hours=24")

    def test_only_loopback_and_same_origin(self):
        with self.assertRaises(ValueError):
            client.LocalServer(("0.0.0.0", 0), client.Handler)
        req = Mock()
        req.server.server_port = self.local.server_port
        for hosts in ([], ["other"], [self.host, self.host]):
            req.headers.get_all.return_value = hosts
            self.assertFalse(client.Handler.valid_host(req))
        self.assertEqual(self.request("/local/status", headers={"Host": "example.org"})[0], 403)
        for key in self.headers:
            with self.subTest(key=key):
                copy = self.headers.copy()
                del copy[key]
                self.assertIn(self.request("/local/pump", "POST", b'{"on":1}', copy)[0], (400, 403))
        for change in ({"Origin": "null"}, {"Origin": "http://example.org"},
                       {"X-Board-Host": "10.1.2.3"}, {"Host": "example.org"},
                       {"Content-Type": "text/plain"}, {"X-SmartFarm": "0"}):
            self.assertIn(self.request("/local/pump", "POST", b'{"on":1}',
                                       self.headers | change)[0], (400, 403, 409))
        self.lan.assert_not_called()

    def test_invalid_payloads_do_not_reach_lan(self):
        for host in ("localhost", "127.0.0.1", "169.254.169.254", "1.2.3.4", "::1",
                     "10.1.2.3:80", "10.1.2.3/other", None):
            self.assertEqual(self.post("host", {"host": host})[0], 400)
        for action, data in (("pump", {"on": True}), ("pump", {"on": "1"}), ("pump", {"on": 1, "x": 9}),
                             ("config", {"dry": 45, "wet": 40}), ("config", {"dry": 1, "wet": 2, "gap": 65536}),
                             ("config", {"dry": 1, "wet": 2, "start": "24:00"}), ("cal", {"which": "other"}),
                             ("wifi", {"ssid": "x" * 33, "pass": ""}), ("wifi", {"ssid": "", "pass": ""}),
                             ("wifi", {"ssid": "home", "pass": "short"}), ("restart", {"ssid": ""})):
            self.assertEqual(self.post(action, data)[0], 400)
        for body in (b"{", b"[]", b'{"on":0,"on":1}', b'{"on":1}' + b" " * 1200):
            self.assertEqual(self.request("/local/pump", "POST", body, self.headers)[0], 400)
        self.lan.assert_not_called()

    def test_supported_firmware_versions_and_maximum_gap(self):
        for version in ("0.1.1", "0.1.2"):
            with self.subTest(version=version):
                self.esp.state.update(ver=version, gap=65535, cgap=65535)
                status = self.request("/local/status")[1]
                self.assertTrue(status["online"])
                self.assertEqual(status["status"]["ver"], version)
                self.assertEqual(status["status"]["cgap"], 65535)

    def test_offline_or_wrong_board_fails_closed(self):
        self.esp.state["ver"] = "unknown"
        self.assertEqual(self.request("/local/status")[1],
                         {"online": False, "host": TEST_HOST, "status": None})
        self.assertEqual(self.post("pump", {"on": 1})[1]["error"], "offline")
        self.lan.side_effect = TimeoutError
        self.assertEqual(self.post("pump", {"on": 1})[1]["error"], "offline")
        self.assertFalse(self.esp.commands)
        self.local.link.fetch.assert_not_called()

    def test_host_change_requires_matching_status_and_persists_only_ip(self):
        del self.headers["X-Board-Host"]
        self.assertEqual(self.post("host", {"host": "10.1.2.3"})[0], 503)
        self.assertFalse(self.profile.exists())
        self.esp.state["ip"] = "10.1.2.3"
        self.assertEqual(self.post("host", {"host": "10.1.2.3"})[1]["host"], "10.1.2.3")
        self.assertEqual(self.profile.read_text(), "10.1.2.3")
        self.assertEqual(board.Board(self.profile).host, "10.1.2.3")

    def test_live_controls_and_readback(self):
        self.assertEqual(self.request("/local/status")[1]["status"], STATUS)
        self.assertEqual(self.post("pump", {"on": 1})[1]["status"]["pump"], 1)
        self.assertEqual(self.post("restart", {})[1]["error"], "blocked")
        self.assertEqual(self.post("pump", {"on": 0})[1]["status"]["pump"], 0)
        config = dict(dry=23, wet=97, mode=1, start="12:59", dur=55)
        state = self.post("config", config)[1]["status"]
        self.assertEqual(state["mode"], 1)
        self.assertEqual(self.esp.commands[-1], ("/api/config", {k: str(v) for k, v in config.items()}))
        self.assertEqual(state["rly"], 0)
        self.assertEqual(state["max"], 600)
        self.assertEqual(self.post("pump", {"on": 0})[0], 200)
        for action, data in (("pump", {"on": 1}), ("cal", {"which": "wet"}), ("scan", {}),
                             ("config", {"dry": 23, "wet": 97, "rly": 1})):
            self.assertEqual(self.post(action, data)[1]["error"], "blocked")
        self.local.link.fetch.assert_not_called()

    def test_setup_uses_original_firmware_api(self):
        self.assertEqual(self.post("scan", {})[1]["networks"], [{"s": "Garden", "r": -45}])
        self.assertEqual(self.post("cal", {"which": "dry"})[0], 200)
        self.assertEqual(self.esp.commands[-1], ("/api/cal", {"which": "dry"}))
        wifi = {"ssid": "Home & Garden", "pass": "local+test&1"}
        self.assertEqual(self.post("wifi", wifi), (200, {"ok": True}))
        self.assertEqual(self.esp.commands[-1], ("/api/wifi", wifi))
        self.assertEqual(self.post("restart", {}), (200, {"ok": True}))
        self.assertEqual(self.esp.commands[-1], ("/api/wifi", {"ssid": ""}))
        self.assertFalse(self.profile.exists())

    def test_lost_response_is_never_retried(self):
        self.esp.lost_ack = True
        self.assertEqual(self.post("pump", {"on": 1}), (502, {"ok": False, "error": "unconfirmed"}))
        self.assertEqual(self.esp.commands, [("/api/pump", {"on": "1"})])

    def test_ack_alone_cannot_confirm_a_change(self):
        self.esp.ignored = True
        for action, data in (("pump", {"on": 1}), ("config", {"dry": 1, "wet": 99})):
            self.assertEqual(self.post(action, data), (502, {"ok": False, "error": "unconfirmed"}))
        self.assertEqual(len(self.esp.commands), 2)

    def test_rehearsal_uses_the_requested_local_url(self):
        for existing in (True, False):
            with patch.object(client.sys, "argv", ["open_dashboard.py", "--rehearsal"]), \
                 patch.object(client, "LocalServer") as launch, \
                 patch.object(client, "Board", return_value=self.local.board), \
                 patch.object(client, "already_open", return_value=existing), \
                 patch.object(client.webbrowser, "open") as browser, patch("builtins.print"):
                if existing:
                    launch.side_effect = OSError()
                client.main()
                browser.assert_called_once_with(client.URL + "?rehearsal=1")
        self.lan.assert_not_called()


if __name__ == "__main__":
    unittest.main()
