from __future__ import annotations

import json
import os
import re
import stat
from datetime import datetime

RELAY_FILE_NAME = ".roamiq/webrtc_ice_servers.json"
RELAY_FILE_VERSION = 1


EXPIRY_MARGIN_S = 60

MAX_FILE_BYTES = 64 * 1024





_LABEL = r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?"
_ICE_URL = re.compile(
    rf"(?P<scheme>stun|turns?):(?P<host>\[[0-9A-Fa-f:.]+\]|{_LABEL}(?:\.{_LABEL})*)"
    r"(?::(?P<port>[0-9]{1,5}))?(?:\?transport=(?P<transport>udp|tcp))?",
    re.IGNORECASE,
)


def ice_url_scheme(url) -> str | None:

    m = _ICE_URL.fullmatch(url) if isinstance(url, str) else None
    if not m:
        return None
    scheme = m["scheme"].lower()
    if m["port"] is not None and not 1 <= int(m["port"]) <= 65535:
        return None
    if m["transport"] is not None and not scheme.startswith("turn"):
        return None
    return scheme


def parse_expiry(value) -> float | None:

    if not isinstance(value, str) or not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return dt.timestamp() if dt.tzinfo is not None else None


def clean_servers(raw) -> list[dict]:





    servers: list[dict] = []
    for entry in raw if isinstance(raw, list) else []:
        if not isinstance(entry, dict):
            continue
        creds = {k: entry[k] for k in ("username", "credential") if isinstance(entry.get(k), str) and entry[k]}
        urls = entry.get("urls")
        urls = [urls] if isinstance(urls, str) else urls if isinstance(urls, list) else []
        kept, turn = [], False
        for u in urls:
            scheme = ice_url_scheme(u)
            if scheme == "stun":
                kept.append(u)
            elif scheme in ("turn", "turns") and len(creds) == 2:
                kept.append(u)
                turn = True
        if kept:
            servers.append({"urls": kept, **(creds if turn else {})})
    return servers


def parse_relay(text: str) -> tuple[list[dict], float | None]:




    try:
        doc = json.loads(text)
    except (TypeError, ValueError):
        return [], None
    version = doc.get("version") if isinstance(doc, dict) else None
    if type(version) is not int or version != RELAY_FILE_VERSION:
        return [], None
    servers = clean_servers(doc.get("ice_servers"))
    expires_at = parse_expiry(doc.get("expires_at"))
    if not servers or expires_at is None:
        return [], None
    return servers, expires_at


def servers_now(servers: list[dict], expires_at: float | None, now: float) -> list[dict]:

    if not servers or expires_at is None or now >= expires_at - EXPIRY_MARGIN_S:
        return []
    return servers


def read_relay(path: str, last_key=None):








    flags = os.O_RDONLY | getattr(os, "O_BINARY", 0) | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_NOFOLLOW", 0)
    try:
        fd = os.open(path, flags)
    except FileNotFoundError:
        return None, ([], None)
    except OSError:
        try:
            st = os.lstat(path)
        except OSError:
            return None, ([], None)
        key = ("unusable", st.st_mtime_ns, st.st_ino, st.st_size)
        return key, (None if key == last_key else ([], None))
    with os.fdopen(fd, "rb") as f:
        st = os.fstat(f.fileno())
        key = (st.st_mtime_ns, st.st_ino, st.st_size)
        if key == last_key:
            return key, None
        if not stat.S_ISREG(st.st_mode):
            return key, ([], None)
        data = f.read(MAX_FILE_BYTES + 1)
    if len(data) > MAX_FILE_BYTES:
        return key, ([], None)
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        return key, ([], None)
    return key, parse_relay(text)
