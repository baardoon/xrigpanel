"""XRigPanel: panel web local para monitorizar y controlar el hardware y Ollama.

    python3 -m xrigpanel            # usa ~/.config/xrigpanel/config.json
"""
import hmac
import json
import os
import signal
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from . import __version__
from .config import DATA_DIR, Config
from .core import ActionError, helper_available
from .curves import Curves
from .history import History
from .providers import ALL

STATIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")
REDETECT = 60


class Engine:
    def __init__(self, cfg):
        self.cfg = cfg
        self.providers = [P(cfg) for P in ALL]
        self.detected = {}
        self.detect_t = {}
        self.lock = threading.Lock()
        self.state = {"ts": 0, "devices": [], "providers": []}
        self.prev_t = None
        self.hist = History(os.path.join(DATA_DIR, "history.db"), cfg["server"]["retention_hours"])
        self.counters = set()
        self.curves = Curves(self)

    def enabled(self, p):
        mode = self.cfg.provider(p.name).get("enabled", "auto")
        if mode is False or mode == "false":
            p.status = "off"
            return False
        now = time.time()
        if p.name not in self.detected or (not self.detected[p.name] and now - self.detect_t.get(p.name, 0) > REDETECT):
            try:
                self.detected[p.name] = bool(p.detect())
            except Exception as e:
                self.detected[p.name] = False
                p.error = str(e)
            self.detect_t[p.name] = now
        if mode is True or mode == "true":
            return True
        if not self.detected[p.name]:
            p.status = "missing"
        return self.detected[p.name]

    def tick(self):
        now = time.time()
        dt = now - self.prev_t if self.prev_t else None
        self.prev_t = now
        devices = []
        for p in self.providers:
            if not self.enabled(p):
                continue
            t0 = time.time()
            try:
                for d in p.collect(dt):
                    d["provider"] = p.name
                    devices.append(d)
                p.status, p.error = "ok", None
            except Exception as e:
                p.status, p.error = "error", f"{e.__class__.__name__}: {e}"
            p.took = round((time.time() - t0) * 1000)
        sample = {}
        for d in devices:
            for s in d["sensors"]:
                if isinstance(s.get("value"), (int, float)) and not isinstance(s["value"], bool):
                    k = f"{d['id']}/{s['key']}"
                    sample[k] = s["value"]
                    if s.get("counter"):
                        self.counters.add(k)
        provs = [{"name": p.name, "title": p.title, "description": p.description, "status": p.status,
                  "error": p.error, "detected": self.detected.get(p.name), "took_ms": getattr(p, "took", None)}
                 for p in self.providers]
        try:
            self.curves.tick(devices, sample, now)
        except Exception as e:  # noqa: BLE001
            print("curves error:", e, flush=True)
        with self.lock:
            self.state = {"ts": now, "devices": devices, "providers": provs, "curves": self.curves.status(),
                          "helper": helper_available(), "version": __version__}
        self.hist.add(now, sample)

    def act(self, device_id, control_id, value, from_curve=False):
        if not from_curve:
            # tocar a mano un control con curva la desactiva (si no, la curva lo pisaría)
            curves = self.cfg.get().get("curves") or {}
            key = f"{device_id}::{control_id}"
            if curves.get(key, {}).get("enabled", True) and key in curves:
                curves[key]["enabled"] = False
                self.cfg.save({"curves": curves})
        with self.lock:
            dev = next((d for d in self.state["devices"] if d["id"] == device_id), None)
        if not dev:
            raise ActionError("device_not_found")
        prov = next(p for p in self.providers if p.name == dev["provider"])
        return prov.act(device_id, control_id, value)

    def loop(self):
        while True:
            t0 = time.time()
            try:
                self.tick()
            except Exception as e:
                print("tick error:", e, flush=True)
            interval = float(self.cfg["server"]["interval"])
            time.sleep(max(0.2, interval - (time.time() - t0)))


def make_handler(engine, cfg):
    class H(BaseHTTPRequestHandler):
        server_version = "xrigpanel"

        def log_message(self, *a):
            pass

        def send(self, code, obj=None, ctype="application/json", raw=None):
            data = raw if raw is not None else json.dumps(obj, ensure_ascii=False).encode()
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            try:
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError):
                pass  # el cliente cerró antes de tiempo

        def authed(self):
            token = cfg["server"].get("token") or ""
            if not token:
                return True
            got = self.headers.get("X-Token", "")
            return hmac.compare_digest(got.encode(), token.encode())

        def same_origin(self):
            origin = self.headers.get("Origin")
            return not origin or urlparse(origin).netloc == self.headers.get("Host", "")

        def do_GET(self):
            u = urlparse(self.path)
            if u.path.startswith("/api/"):
                if not self.authed():
                    return self.send(401, {"ok": False, "msg": "token"})
                if u.path == "/api/state":
                    with engine.lock:
                        return self.send(200, engine.state)
                if u.path == "/api/config":
                    c = cfg.get()
                    c["server"]["token"] = "********" if c["server"]["token"] else ""
                    return self.send(200, c)
                if u.path == "/api/history":
                    q = parse_qs(u.query)
                    rng = float(q.get("range", ["3600"])[0])
                    pre = [p for p in q.get("prefix", [""])[0].split(",") if p]
                    pts = int(q.get("points", ["300"])[0])
                    return self.send(200, engine.hist.query(rng, pre, pts, engine.counters))
                return self.send(404, {"error": "not found"})
            path = "index.html" if u.path in ("/", "") else u.path.lstrip("/")
            full = os.path.realpath(os.path.join(STATIC, path))
            if not full.startswith(os.path.realpath(STATIC) + os.sep) or not os.path.isfile(full):
                return self.send(404, {"error": "not found"})
            ctype = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
                     ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml",
                     ".json": "application/json", ".png": "image/png",
                     ".webmanifest": "application/manifest+json"}.get(os.path.splitext(full)[1], "application/octet-stream")
            with open(full, "rb") as f:
                self.send(200, raw=f.read(), ctype=ctype)

        def body(self):
            n = int(self.headers.get("Content-Length", "0"))
            if n > 1_000_000:
                raise ValueError("demasiado grande")
            return json.loads(self.rfile.read(n) or b"{}")

        def do_POST(self):
            u = urlparse(self.path)
            if not self.authed():
                return self.send(401, {"ok": False, "msg": "token"})
            if not self.same_origin() or "application/json" not in self.headers.get("Content-Type", ""):
                return self.send(403, {"ok": False, "msg": "forbidden"})
            try:
                b = self.body()
                if u.path == "/api/action":
                    msg = engine.act(b["device"], b["control"], b.get("value"))
                    return self.send(200, {"ok": True, "msg": msg})
                if u.path == "/api/config":
                    old = cfg.get()
                    if b.get("server", {}).get("token") == "********":
                        b["server"]["token"] = old["server"]["token"]
                    new = cfg.save(b)
                    restart = any(new["server"][k] != old["server"][k] for k in ("bind", "port"))
                    engine.hist.retention = new["server"]["retention_hours"] * 3600
                    engine.detected.clear()  # re-detectar con la nueva config
                    self.send(200, {"ok": True, "restart": restart})
                    if restart:
                        threading.Timer(1.0, lambda: os.execv(sys.executable, [sys.executable, "-m", "xrigpanel"])).start()
                    return
                return self.send(404, {"ok": False, "msg": "not found"})
            except ActionError as e:
                return self.send(400, {"ok": False, "msg": str(e)})
            except (ValueError, KeyError) as e:
                return self.send(400, {"ok": False, "msg": f"{e.__class__.__name__}: {e}"})
            except Exception as e:
                return self.send(500, {"ok": False, "msg": f"{e.__class__.__name__}: {e}"})

    return H


def main():
    cfg = Config()
    engine = Engine(cfg)
    engine.tick()
    threading.Thread(target=engine.loop, daemon=True).start()
    s = cfg["server"]
    if s["bind"] not in ("127.0.0.1", "::1", "localhost") and len(s.get("token") or "") < 12:
        print("Rechazado: escuchar fuera de localhost requiere token (>=12 caracteres).", file=sys.stderr)
        s["bind"] = "127.0.0.1"
    ThreadingHTTPServer.allow_reuse_address = True
    srv = ThreadingHTTPServer((s["bind"], int(s["port"])), make_handler(engine, cfg))
    print(f"XRigPanel {__version__} en http://{s['bind']}:{s['port']}  (config: {cfg.path})", flush=True)
    def stop(*_):
        raise KeyboardInterrupt
    signal.signal(signal.SIGTERM, stop)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        engine.curves.release_all()


if __name__ == "__main__":
    main()
