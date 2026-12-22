"""LAN adapter for the ESP8266's existing 0.1.1 HTTP API. No MQTT writes."""

import ipaddress
import json
import os
import re
import threading
from http.client import HTTPConnection, HTTPException
from pathlib import Path
from urllib.parse import urlencode


PROFILE = Path(os.getenv("LOCALAPPDATA") or Path.home()) / "CPC357" / "board-ip.txt"
LAN = tuple(map(ipaddress.IPv4Network, ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")))
ACTIONS = {"host", "pump", "config", "cal", "scan", "wifi", "restart"}
TIME = r"(?:[01][0-9]|2[0-3]):[0-5][0-9]"
# gap is uint16_t in Cfg, even though the original HTML input allows 86400.
RANGES = {"dry": (1, 99), "wet": (2, 100), "max": (5, 3600), "gap": (0, 65535),
          "mode": (0, 2), "dur": (5, 3600), "rly": (0, 1), "level": (0, 1)}
STATUS_KEYS = {"dry": "cdry", "wet": "cwet", "max": "cmax", "gap": "cgap", "level": "lv"}
IO_ERRORS = (OSError, HTTPException, ValueError, RecursionError)


class BoardError(Exception):
    """Only stable, non-sensitive codes are exposed to the dashboard."""


def parse_json(raw):
    def unique(pairs):
        obj = dict(pairs)
        if len(obj) != len(pairs):
            raise ValueError("Duplicate field")
        return obj

    return json.loads(raw.decode("utf-8"), object_pairs_hook=unique)


def _host(value):
    if isinstance(value, str):
        addr = ipaddress.IPv4Address(value)
        if any(addr in subnet for subnet in LAN):
            return str(addr)
    raise ValueError("Expected private IPv4")


def _int(v, lo, hi):
    return type(v) is int and lo <= v <= hi


def _text(v, limit):
    return (isinstance(v, str) and len(v.encode("utf-8")) <= limit
            and not any(char in v for char in "\r\n\0"))


def _valid(action, data):
    if not isinstance(data, dict):
        return False
    if action == "host":
        return data.keys() == {"host"} and _host(data["host"]) == data["host"]
    if action == "pump":
        return data.keys() == {"on"} and _int(data["on"], 0, 1)
    if action == "config":
        return ({"dry", "wet"} <= data.keys() <= RANGES.keys() | {"start"}
                and all(_int(data[k], *RANGES[k]) for k in data.keys() & RANGES.keys())
                and data["dry"] < data["wet"]
                and ("start" not in data or (isinstance(data["start"], str)
                                              and re.fullmatch(TIME, data["start"]))))
    if action == "cal":
        return data.keys() == {"which"} and data["which"] in ("dry", "wet")
    if action == "wifi":
        ssid, password = data.get("ssid"), data.get("pass")
        return (data.keys() == {"ssid", "pass"} and _text(ssid, 32) and ssid == ssid.strip()
                and bool(ssid) and _text(password, 64)
                and (not password or 8 <= len(password.encode("utf-8")) <= 63
                     or re.fullmatch("[a-fA-F0-9]{64}", password)))
    return action in ("scan", "restart") and not data


def _request(host, endpoint, fields=None, timeout=2):
    # Only fixed paths on a numeric LAN address. HTTPConnection never follows a
    # redirect, uses a system proxy or retries a command after losing its reply.
    conn = HTTPConnection(_host(host), 80, timeout=timeout)
    try:
        if fields is None:
            conn.request("GET", "/api/" + endpoint)
        else:
            conn.request("POST", "/api/" + endpoint, urlencode(fields),
                         {"Content-Type": "application/x-www-form-urlencoded"})
        response = conn.getresponse()
        if response.status != 200 or response.headers.get_content_type() != "application/json":
            raise ValueError("Unexpected response")
        body = response.read(8193)
        if len(body) > 8192 or response.getheader("Content-Length", str(len(body))) != str(len(body)):
            raise ValueError("Unexpected length")
        return parse_json(body)
    finally:
        conn.close()


def _status(host):
    """Check the board's actual status schema before sending any control data."""
    s = _request(host, "status")
    limits = {"soil": (0, 100), "adc": (0, 1024), "dht": (0, 1), "pump": (0, 1),
              "run": (0, 4294967), "off": (0, 4294967), "fault": (0, 2),
              "ap": (0, 1), "rssi": (-255, 0), "pause": (0, 4294967),
              "cool": (0, 65535), "max": RANGES["max"], "gap": RANGES["gap"]}
    limits.update({STATUS_KEYS.get(k, k): bounds for k, bounds in RANGES.items()})
    if not (isinstance(s, dict) and s.get("ip") == host and s.get("ver") == "0.1.1"
            and all(_int(s.get(k), *bounds) for k, bounds in limits.items())
            and s["cdry"] < s["cwet"] and s["cmax"] == s["max"] and s["cgap"] == s["gap"]
            and type(s.get("temp")) in (float, int) and -40 <= s["temp"] <= 80
            and type(s.get("hum")) in (float, int) and 0 <= s["hum"] <= 100
            and isinstance(s.get("start"), str) and re.fullmatch(TIME, s["start"])
            and isinstance(s.get("time"), str)
            and (s["time"] == "--:--:--" or re.fullmatch(TIME + ":[0-5][0-9]", s["time"]))):
        raise ValueError("Incompatible board")
    return {k: s[k] for k in (*limits, "ip", "ver", "start", "time", "temp", "hum")}


def _scan(host):
    networks = _request(host, "scan", timeout=9)
    if not (isinstance(networks, list) and len(networks) <= 20
            and all(isinstance(n, dict) and n.keys() == {"s", "r"}
                    and _text(n["s"], 32) and _int(n["r"], -255, 0) for n in networks)):
        raise ValueError("Invalid scan")
    return networks


class Board:
    def __init__(self, profile=PROFILE):
        self.profile = profile
        self.lock = threading.Lock()
        try:
            self.host = _host(profile.read_text(encoding="ascii").strip())
        except (OSError, ValueError):
            self.host = ""  # Never guess a board address on a new network.

    def status(self):
        with self.lock:
            try:
                status = _status(self.host) if self.host else None
            except IO_ERRORS:
                status = None
            return {"host": self.host, "online": status is not None, "status": status}

    def post(self, action, data, expected_host):
        try:
            if not _valid(action, data):
                raise BoardError("invalid")
        except ValueError:
            raise BoardError("invalid") from None
        # Do not queue old actions behind a long scan. Serialize with status
        # polling and recheck the target after acquiring the lock.
        if not self.lock.acquire(timeout=0.4):
            raise BoardError("busy")
        try:
            host = self.host
            if action == "host":
                host = data["host"]
            elif expected_host != host:
                raise BoardError("blocked")
            try:
                before = _status(host)
                if action == "scan":
                    if before["pump"] or before["mode"] != 2:
                        raise BoardError("blocked")
                    return {"ok": True, "networks": _scan(host)}
            except IO_ERRORS:
                raise BoardError("offline") from None
            if action == "host":
                try:
                    self.profile.parent.mkdir(exist_ok=True, parents=True)
                    self.profile.write_text(host, encoding="ascii")
                except OSError:
                    raise BoardError("storage") from None
                self.host = host
                return {"ok": True, "host": host, "status": before}
            return self._apply(host, before, action, data)
        finally:
            self.lock.release()

    @staticmethod
    def _apply(host, before, action, data):
        stop = action == "pump" and data["on"] == 0
        hardware = action == "config" and ("rly" in data or "level" in data)
        if not stop:
            if before["pump"] or (before["mode"] != 2 and (action != "config" or hardware)):
                raise BoardError("blocked")
            if hardware and data.get("mode", 2) != 2:
                raise BoardError("blocked")
        try:
            if action == "restart":
                # Firmware skips credential updates if the SSID is empty.
                reply = _request(host, "wifi", {"ssid": ""})
            else:
                reply = _request(host, action, data)
            if not isinstance(reply, dict) or reply.get("ok") is not True:
                if isinstance(reply, dict) and reply.get("err") == "blocked":
                    raise BoardError("blocked")
                raise BoardError("unconfirmed")
            if action in ("wifi", "restart"):
                return {"ok": True}  # Acknowledged; reconnect is a subsequent poll.
            after = _status(host)
        except IO_ERRORS:
            # A lost response does not mean the command failed. Never retry it.
            raise BoardError("unconfirmed") from None
        if action == "pump" and after["pump"] != data["on"]:
            raise BoardError("unconfirmed")
        if action == "config" and any(after[STATUS_KEYS.get(k, k)] != v for k, v in data.items()):
            raise BoardError("unconfirmed")
        # Firmware reports ADC and % but not the stored calibration endpoints.
        return {"ok": True, "host": host, "status": after}
