"""Curvas de ventilador: llevan un control de velocidad (%) según una temperatura.

Config (clave "curves"):
    {"<deviceId>::<controlId>": {"source": "<deviceId>/<sensorKey>",
                                 "points": [[temp, pct], ...],   # 2..8, temp creciente
                                 "hyst": 3, "enabled": true}}

Salvaguardas:
  * si la temperatura de origen deja de leerse unos segundos, el control va al 100 %;
  * al quitar o desactivar una curva, y al parar XRigPanel, el control vuelve a automático;
  * al bajar solo se baja cuando la temperatura cae `hyst` grados (sin vaivenes),
    al subir se reacciona al momento.
"""
import threading
import time

from .core import ActionError

MISSING_GRACE = 6      # s sin lectura antes de ir al 100 %
MIN_STEP = 2           # % de cambio mínimo para escribir
REASSERT = 60          # s: se reescribe el valor aunque no cambie (por si otro lo tocó)
RETRY = 15             # s tras un fallo antes de reintentar


def interp(points, temp):
    pts = sorted(points)
    if temp <= pts[0][0]:
        return float(pts[0][1])
    for (t0, p0), (t1, p1) in zip(pts, pts[1:]):
        if temp <= t1:
            return p0 + (p1 - p0) * (temp - t0) / ((t1 - t0) or 1)
    return float(pts[-1][1])


def validate(curves):
    if not isinstance(curves, dict) or len(curves) > 64:
        raise ValueError("curvas no válidas")
    for key, c in curves.items():
        if not isinstance(key, str) or "::" not in key or len(key) > 200 or not isinstance(c, dict):
            raise ValueError("curva no válida")
        if not isinstance(c.get("source"), str) or "/" not in c["source"] or len(c["source"]) > 200:
            raise ValueError("origen de curva no válido")
        pts = c.get("points")
        if not isinstance(pts, list) or not 2 <= len(pts) <= 8 or not all(
                isinstance(p, list) and len(p) == 2 and all(isinstance(n, (int, float)) and not isinstance(n, bool) for n in p)
                and 0 <= p[0] <= 120 and 0 <= p[1] <= 100 for p in pts):
            raise ValueError("puntos de curva no válidos")
        temps = [p[0] for p in pts]
        if temps != sorted(temps) or len(set(temps)) != len(temps):
            raise ValueError("las temperaturas de la curva deben ir de menor a mayor")
        if not 0 <= float(c.get("hyst", 3)) <= 15:
            raise ValueError("histéresis entre 0 y 15 °C")
        if not isinstance(c.get("enabled", True), bool):
            raise ValueError("curva no válida")


class Curves:
    def __init__(self, engine):
        self.engine = engine
        self.st = {}            # key -> estado de ejecución
        self.lock = threading.Lock()

    def configured(self):
        return {k: v for k, v in (self.engine.cfg.get().get("curves") or {}).items() if v.get("enabled", True)}

    def _control(self, devices, key):
        dev_id, ctl_id = key.split("::", 1)
        dev = next((d for d in devices if d["id"] == dev_id), None)
        ctl = dev and next((c for c in dev["controls"] if c["id"] == ctl_id and c["type"] == "range"), None)
        return dev_id, ctl_id, ctl

    def _write(self, key, dev_id, ctl_id, value):
        st = self.st[key]
        st["busy"] = True

        def go():
            try:
                self.engine.act(dev_id, ctl_id, value, from_curve=True)
                st.update(written=value, wrote_t=time.time(), error=None)
            except (ActionError, Exception) as e:  # noqa: BLE001 - se informa en la UI
                st.update(error=str(e)[:200], fail_t=time.time())
            finally:
                st["busy"] = False

        threading.Thread(target=go, daemon=True).start()

    def tick(self, devices, sample, now):
        curves = self.configured()
        with self.lock:
            # curvas quitadas o desactivadas: devolver el control a automático
            for key in [k for k in self.st if k not in curves]:
                st = self.st.pop(key)
                dev_id, ctl_id, ctl = self._control(devices, key)
                if st.get("written") is not None and ctl and ctl.get("auto"):
                    self._release(dev_id, ctl_id)
            for key, c in curves.items():
                st = self.st.setdefault(key, {"busy": False, "written": None, "wrote_t": 0, "out": None,
                                              "decided_t": None, "seen_t": now, "error": None, "fail_t": 0})
                dev_id, ctl_id, ctl = self._control(devices, key)
                if not ctl:
                    st["error"] = "control_missing"
                    continue
                temp = sample.get(c["source"])
                if isinstance(temp, (int, float)):
                    st["seen_t"], st["temp"] = now, float(temp)
                    want = interp(c["points"], temp)
                    hyst = float(c.get("hyst", 3))
                    if st["out"] is None or want >= st["out"] or st["decided_t"] is None or temp <= st["decided_t"] - hyst:
                        st["out"], st["decided_t"] = want, temp
                    st["failsafe"] = False
                elif now - st["seen_t"] > MISSING_GRACE:
                    st["out"], st["failsafe"], st["temp"] = 100.0, True, None
                if st["out"] is None:
                    continue
                target = int(round(max(ctl.get("min", 0), min(ctl.get("max", 100), st["out"]))))
                st["target"] = target
                if st["busy"] or (st["error"] and now - st["fail_t"] < RETRY):
                    continue
                w = st["written"]
                if w is None or abs(target - w) >= MIN_STEP or (target != w and target in (ctl.get("min", 0), ctl.get("max", 100))) \
                        or now - st["wrote_t"] > REASSERT:
                    self._write(key, dev_id, ctl_id, target)

    def _release(self, dev_id, ctl_id):
        def go():
            try:
                self.engine.act(dev_id, ctl_id, "auto", from_curve=True)
            except Exception as e:  # noqa: BLE001
                print("curve release:", e, flush=True)
        threading.Thread(target=go, daemon=True).start()

    def release_all(self):
        """Al parar: todo lo que llevaba una curva vuelve a automático (síncrono)."""
        with self.engine.lock:
            devices = self.engine.state["devices"]
        for key, st in list(self.st.items()):
            if st.get("written") is None:
                continue
            dev_id, ctl_id, ctl = self._control(devices, key)
            try:
                if ctl and ctl.get("auto"):
                    self.engine.act(dev_id, ctl_id, "auto", from_curve=True)
            except Exception as e:  # noqa: BLE001
                print("curve release:", e, flush=True)

    def status(self):
        out = {}
        for key, st in self.st.items():
            out[key] = {"temp": st.get("temp"), "target": st.get("target"), "written": st.get("written"),
                        "failsafe": st.get("failsafe", False), "error": st.get("error")}
        return out
