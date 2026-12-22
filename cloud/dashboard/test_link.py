"""Offline checks for the restricted SSH bridge. No sockets or SSH keys required."""

import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import forward
import open_dashboard as client


def process(data):
    proc = Mock(stdin=io.BytesIO(), stdout=io.BytesIO(data))
    proc.poll.return_value = None
    return proc


class TestBridge(unittest.TestCase):
    def test_ssh_profile_uses_a_pinned_alias_and_valid_user(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(client, "PROFILE", Path(tmp)), \
                patch.object(client.shutil, "which", return_value="ssh"):
            profile = Path(tmp)
            (profile / "host.txt").write_text("192.0.2.40")
            (profile / "user.txt").write_text("garden")
            for name in ("dashboard_ed25519", "known_hosts"):
                (profile / name).touch()
            cmd = client.ssh_command()
            self.assertIn("StrictHostKeyChecking=yes", cmd)
            self.assertIn("HostKeyAlias=smartfarm-history", cmd)
            self.assertEqual(cmd[-2:], ["garden@192.0.2.40", "dashboard"])
            (profile / "user.txt").write_text("-invalid")
            with self.assertRaises(ValueError):
                client.ssh_command()

    def test_only_allowlisted_routes(self):
        with patch.object(forward, "HTTPConnection") as remote:
            for path in ("//other", "/api/readings?hours=0", "/../server.py",
                         "/api/readings?hours=6&other=1", "/\n", "http://localhost/", "/api/pump"):
                self.assertEqual(forward.fetch(path)[0], 404)
                self.assertEqual(client.Link().fetch(path)[0], 404)
            remote.assert_not_called()

    def test_fixed_target_and_headers(self):
        with patch.object(forward, "HTTPConnection") as remote:
            response = remote.return_value.getresponse.return_value
            response.status = 200
            response.getheader.side_effect = {"Content-Type": "text/html; charset=utf-8",
                                              "Content-Length": "2"}.get
            response.read.return_value = b"ok"
            self.assertEqual(forward.fetch("/"), (200, b"ok"))
            remote.assert_called_once_with("127.0.0.1", 8080, timeout=12)
            remote.return_value.request.assert_called_once_with("GET", "/")
            self.assertEqual(forward.fetch("/app.js"), forward.UNAVAILABLE)
            response.status = 302
            self.assertEqual(forward.fetch("/"), forward.UNAVAILABLE)

    def test_framing_and_reuse(self):
        paths = list(client.HISTORY)
        stream = "".join(path + "\n" for path in paths).encode("ascii")
        output = io.BytesIO()
        with patch.object(forward, "fetch", side_effect=lambda p: (200, p.encode("ascii"))):
            forward.serve(io.BytesIO(stream), output)
        link = client.Link()
        link.proc = process(output.getvalue())
        for path in paths:
            self.assertEqual(link.fetch(path), (200, path.encode("ascii")))
        self.assertEqual(link.proc.stdin.getvalue(), stream)
        link.close()

    def test_cutoff(self):
        with patch.object(forward, "fetch") as fetch:
            for raw in (b"a" * 70 + b"\n", b"/", b"\xff\n"):
                forward.serve(io.BytesIO(raw), io.BytesIO())
            fetch.assert_not_called()

    def test_disconnect_reconnect_and_bounds(self):
        for raw in (b"", forward.HEADER.pack(200, 5) + b"abc",
                    forward.HEADER.pack(200, forward.LIMIT + 1)):
            link = client.Link()
            link.proc = old = process(raw)
            new = process(forward.HEADER.pack(200, 2) + b"{}")
            with patch.object(client, "ssh_command", return_value=["unused"]), \
                 patch.object(client.subprocess, "Popen", return_value=new) as launch:
                self.assertEqual(link.fetch("/api/readings"), (200, b"{}"))
                old.kill.assert_called_once()
                launch.assert_called_once()
            link.close()

    def test_client_rejects_remote_ui_and_board_routes(self):
        link = client.Link()
        with patch.object(link, "exchange") as remote:
            for path in ("/", "/app.js", "/index.html", "/style.css", "/mark.svg",
                         "/local/status", "/local/pump"):
                self.assertEqual(link.fetch(path)[0], 404)
            remote.assert_not_called()


if __name__ == "__main__":
    unittest.main()
