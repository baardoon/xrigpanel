"""Corsair iCUE LINK / Commander / AIOs mediante la API REST de OpenLinkHub
(https://github.com/jurkovic-nikola/OpenLinkHub). Cada hub se divide en un
dispositivo por canal (bomba, ventiladores, sensores) para dibujarlos por separado."""
import re
import time

from ..core import ActionError, Provider, http_json, sensor


def pick(d, *keys):
    for k in keys:
        if k in d and d[k] not in (None, ""):
            return d[k]
    return None


class OpenLinkHub(Provider):
    name = "openlinkhub"
    title = "OpenLinkHub"
    description = "Corsair iCUE LINK y otros hubs/AIOs Corsair (vía OpenLinkHub)"

    def __init__(self, cfg):
        super().__init__(cfg)
        self.profiles = []
        self.profiles_t = 0

    @property
    def url(self):
        return self.opts.get("url", "http://127.0.0.1:27003").rstrip("/")

    def detect(self):
        try:
            http_json(self.url + "/api/devices/", timeout=2)
            return True
        except Exception:
            return False

    def load_profiles(self):
        if time.time() - self.profiles_t < 30:
            return self.profiles
        self.profiles_t = time.time()
        try:
            t = http_json(self.url + "/api/temperatures/", timeout=3)
            data = t.get("data", t)
            if isinstance(data, dict) and "profiles" in data:
                data = data["profiles"]
            if isinstance(data, dict):
                names = [k for k, v in data.items() if not (isinstance(v, dict) and (v.get("hidden") or v.get("Hidden")))]
            elif isinstance(data, list):
                names = [p if isinstance(p, str) else pick(p, "name", "Name") for p in data]
            else:
                names = []
            self.profiles = [n for n in names if n]
        except Exception:
            pass
        return self.profiles

    def collect(self, dt):
        res = http_json(self.url + "/api/devices/", timeout=3)
        devs_raw = res.get("devices") or res.get("data") or {}
        if isinstance(devs_raw, list):
            devs_raw = {pick(d, "Serial") or str(i): d for i, d in enumerate(devs_raw)}
        profiles = self.load_profiles()
        out = []
        for serial, d in devs_raw.items():
            serial = pick(d, "Serial") or serial
            gd = d.get("GetDevice") or {}
            product = pick(d, "Product") or pick(gd, "product", "Product") or "Corsair"
            chans = gd.get("devices") or {}
            if isinstance(chans, list):
                chans = {str(i): c for i, c in enumerate(chans)}
            if not chans:  # dispositivo simple (p. ej. bloque CPU)
                t = pick(gd, "temperature", "Temperature")
                if isinstance(t, (int, float)) and t > 0:
                    out.append({"id": f"olh:{serial}", "kind": "sensor", "name": product, "info": {},
                                "sensors": [sensor("temp", round(t, 1), "C", "temp")], "controls": [], "extra": {}})
                continue
            # numerar modelos repetidos (p. ej. 3 × "iCUE LINK RX RGB")
            names = [pick(c, "name", "Name") or "" for c in chans.values()]
            counter = {}
            for key, c in sorted(chans.items(), key=lambda kv: int(kv[0]) if str(kv[0]).isdigit() else 0):
                ch = pick(c, "channelId", "ChannelId")
                ch = key if ch is None else ch
                name = pick(c, "name", "Name") or f"Canal {ch}"
                label = pick(c, "label", "Label")
                if label and label.strip().lower() in ("set label", "label"):
                    label = None  # texto por defecto de OpenLinkHub
                if not label and names.count(name) > 1:
                    counter[name] = counter.get(name, 0) + 1
                    label = f"{name} {counter[name]}"
                rpm = pick(c, "rpm", "Rpm")
                temp = pick(c, "temperature", "Temperature")
                pump = bool(pick(c, "AIO", "ContainsPump", "containsPump", "TitanAIO")) or bool(re.search(r"pump|AIO|H1[0-9]{2}|Titan|XD5", name, re.I))
                has_speed = pick(c, "HasSpeed", "hasSpeed")
                s = []
                if isinstance(rpm, (int, float)) and (rpm > 0 or has_speed):
                    s.append(sensor("rpm", rpm, "RPM", "rpm"))
                if isinstance(temp, (int, float)) and temp > 0:
                    s.append(sensor("liquid" if pump else "temp", round(temp, 1), "C", "temp"))
                if not s:
                    continue
                low = name.lower()
                kind = "pump" if pump else ("fan" if (rpm or "fan" in low or re.search(r"\b(qx|rx|lx)\d", low)) else "sensor")
                prof = pick(c, "profile", "Profile")
                controls = []
                if kind in ("pump", "fan") and profiles:
                    controls.append({"id": "profile", "type": "select", "label": "speed_profile",
                                     "options": profiles, "value": prof})
                out.append({"id": f"olh:{serial}:{ch}", "kind": kind, "name": label or name,
                            "info": {"hub": product, "model": name if label and not label.startswith(name) else None},
                            "sensors": s, "controls": controls,
                            "extra": {"serial": serial, "channel": ch, "group": f"olh:{serial}", "group_name": product}})
        return out

    def act(self, device_id, control_id, value):
        if control_id != "profile":
            raise ActionError("not_supported")
        parts = device_id.split(":")
        serial, ch = parts[1], int(parts[2]) if len(parts) > 2 else -1
        r = http_json(self.url + "/api/speed", {"deviceId": serial, "channelId": ch, "profile": value},
                      timeout=10, method="POST")
        if r.get("status") == 1 or r.get("code") == 1:
            return r.get("message") or "ok"
        raise ActionError(r.get("message") or str(r))
