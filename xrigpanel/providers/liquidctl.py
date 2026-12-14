"""AIOs y controladores compatibles con liquidctl (NZXT Kraken, Corsair Hydro/Commander,
EVGA CLC, Lian Li...). Requiere `liquidctl` y sus reglas udev para acceso sin root."""
import json
import re
import shutil
import subprocess

from ..core import ActionError, Provider, sensor

MAP = [
    (r"liquid temp", "liquid", "temp", "C"),
    (r"^pump speed", "pump_rpm", "rpm", "RPM"),
    (r"^pump duty", "pump_pct", "percent", "%"),
    (r"^fan (\d+) speed", "fan{0}_rpm", "rpm", "RPM"),
    (r"^fan (\d+) duty", "fan{0}_pct", "percent", "%"),
    (r"^fan speed", "fan_rpm", "rpm", "RPM"),
    (r"^fan duty", "fan_pct", "percent", "%"),
    (r"temperature (\d+)", "temp{0}", "temp", "C"),
]


class Liquidctl(Provider):
    name = "liquidctl"
    title = "liquidctl"
    description = "AIOs y hubs soportados por liquidctl"

    def bin(self):
        return shutil.which(self.opts.get("binary", "liquidctl"))

    def detect(self):
        b = self.bin()
        if not b:
            return False
        r = subprocess.run([b, "list", "--json"], capture_output=True, text=True, timeout=10)
        try:
            return bool(json.loads(r.stdout or "[]"))
        except ValueError:
            return False

    def collect(self, dt):
        b = self.bin()
        if not b:
            return []
        r = subprocess.run([b, "status", "--json"], capture_output=True, text=True, timeout=15)
        try:
            data = json.loads(r.stdout or "[]")
        except ValueError:
            raise RuntimeError((r.stderr or "salida no válida").strip()[:300])
        devs = []
        for d in data:
            s, chans = [], set()
            for st in d.get("status", []):
                key = st.get("key", "")
                for rx, tpl, kind, unit in MAP:
                    m = re.search(rx, key, re.I)
                    if m:
                        k = tpl.format(*m.groups())
                        s.append(sensor(k, st.get("value"), unit, kind, label=key))
                        if k.startswith("pump"):
                            chans.add("pump")
                        mf = re.match(r"fan(\d*)_", k)
                        if mf:
                            chans.add("fan" + mf.group(1))
                        break
            desc = d.get("description", "liquidctl")
            did = f"liquidctl:{d.get('bus')}:{d.get('address')}"
            kind = "aio" if "pump" in chans else "fanhub"
            controls = [{"id": c, "type": "range", "label": "pump_speed" if c == "pump" else "fan_speed",
                         "label_arg": c[3:] if c.startswith("fan") else None,
                         "min": 50 if c == "pump" else 0, "max": 100, "step": 5, "unit": "%", "value": None}
                        for c in sorted(chans)]
            devs.append({"id": did, "kind": kind, "name": desc, "info": {"bus": d.get("bus")},
                         "sensors": s, "controls": controls,
                         "extra": {"bus": d.get("bus"), "address": d.get("address")}})
        return devs

    def act(self, device_id, control_id, value):
        _, bus, address = device_id.split(":", 2)
        if not re.match(r"^(pump|fan\d*)$", control_id):
            raise ActionError("not_supported")
        pct = int(max(0, min(100, float(value))))
        r = subprocess.run([self.bin(), "--bus", bus, "--address", address, "set", control_id, "speed", str(pct)],
                           capture_output=True, text=True, timeout=20)
        if r.returncode != 0:
            raise ActionError((r.stderr or r.stdout).strip()[:300])
        return f"{control_id} = {pct}%"
