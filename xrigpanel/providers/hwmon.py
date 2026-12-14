"""Sensores genéricos de /sys/class/hwmon: placa base (nct67xx, it87...), amdgpu,
corsair-cpro, NVMe, etc. Los PWM se controlan con el helper root."""
import os
import re

from ..core import ActionError, Provider, read, run_helper, sensor

BASE = "/sys/class/hwmon"

KIND_BY_CHIP = [
    (r"^amdgpu$|^radeon$|^i915$|^xe$", "gpu"),
    (r"^nvme$|^drivetemp$", "drive"),
    (r"^corsair(cpro|-cpro)|^nzxt|^aquacomputer|^d5next|^highflow|^octo|^quadro", "fanhub"),
    (r"^corsairpsu|^corsair-psu", "psu"),
    (r"^nct\d|^it\d|^f71|^w83|^asus|^dell|^thinkpad|^gigabyte|^asrock|^nct6687", "board"),
    (r"^k10temp$|^coretemp$|^zenpower$", "cpu"),
]


def chip_kind(name):
    for rx, kind in KIND_BY_CHIP:
        if re.search(rx, name):
            return kind
    return "sensor"


def num(path, div=1.0):
    v = read(path).strip()
    try:
        return int(v) / div
    except ValueError:
        return None


def chips():
    """[(hwmonN, name, stable_id, path)]"""
    out = []
    if not os.path.isdir(BASE):
        return out
    for h in sorted(os.listdir(BASE), key=lambda x: int(re.sub(r"\D", "", x) or 0)):
        p = os.path.join(BASE, h)
        name = read(p + "/name").strip() or h
        dev = os.path.realpath(p + "/device") if os.path.exists(p + "/device") else p
        stable = f"hwmon:{name}:{os.path.basename(dev)}"
        out.append((h, name, stable, p))
    return out


class Hwmon(Provider):
    name = "hwmon"
    title = "hwmon"
    description = "Sensores del kernel: placa base, ventiladores PWM, amdgpu, NVMe, hubs..."

    # conectores de ventilador que han girado alguna vez desde el arranque;
    # los que nunca lo han hecho se consideran vacíos y no ensucian tarjetas ni gráficas
    spun = set()

    def detect(self):
        return bool(chips())

    def collect(self, dt):
        skip = set(self.opts.get("skip_chips", []))
        devs, seen = [], {}
        for h, name, stable, p in chips():
            if name in skip:
                continue
            # dos chips iguales en el mismo bus: desambiguar
            seen[stable] = seen.get(stable, 0) + 1
            if seen[stable] > 1:
                stable += f"#{seen[stable]}"
            files = os.listdir(p)
            s, controls, fans = [], [], []
            for f in sorted(files):
                m = re.match(r"^temp(\d+)_input$", f)
                if m:
                    v = num(f"{p}/{f}", 1000)
                    if v is not None and 0 < v < 150:  # 0 °C exacto = sonda sin conectar
                        lbl = read(f"{p}/temp{m.group(1)}_label").strip() or None
                        s.append(sensor(f"temp{m.group(1)}", round(v, 1), "C", "temp", label=lbl))
                m = re.match(r"^fan(\d+)_input$", f)
                if m:
                    v = num(f"{p}/{f}")
                    if v is not None:
                        lbl = read(f"{p}/fan{m.group(1)}_label").strip() or None
                        if v > 0:
                            self.spun.add((stable, m.group(1)))
                        idle = (stable, m.group(1)) not in self.spun
                        s.append(sensor(f"fan{m.group(1)}", v, "RPM", "rpm", label=lbl, hidden_card=idle, idle=idle))
                        fans.append({"id": int(m.group(1)), "rpm": v, "label": lbl, "idle": idle})
                m = re.match(r"^power(\d+)_(input|average)$", f)
                if m and not any(x["key"] == f"power{m.group(1)}" for x in s):
                    v = num(f"{p}/{f}", 1e6)
                    if v is not None:
                        lbl = read(f"{p}/power{m.group(1)}_label").strip() or None
                        s.append(sensor(f"power{m.group(1)}", round(v, 1), "W", "power", label=lbl))
                m = re.match(r"^freq(\d+)_input$", f)
                if m:
                    v = num(f"{p}/{f}", 1e6)
                    if v is not None:
                        lbl = read(f"{p}/freq{m.group(1)}_label").strip() or None
                        s.append(sensor(f"freq{m.group(1)}", round(v), "MHz", "clock", label=lbl))
                m = re.match(r"^in(\d+)_input$", f)
                if m:
                    v = num(f"{p}/{f}", 1000)
                    if v is not None:
                        lbl = read(f"{p}/in{m.group(1)}_label").strip() or None
                        s.append(sensor(f"in{m.group(1)}", round(v, 3), "V", "voltage", label=lbl, hidden_card=True))
                m = re.match(r"^pwm(\d+)$", f)
                if m:
                    n = m.group(1)
                    raw = num(f"{p}/{f}")
                    if raw is None:
                        continue
                    enable = num(f"{p}/pwm{n}_enable")
                    pct = round(raw * 100 / 255)
                    fan = next((x for x in fans if str(x["id"]) == n), None)
                    flbl = fan["label"] if fan and fan["label"] else None
                    idle = bool(fan and fan["idle"])
                    s.append(sensor(f"pwm{n}", pct, "%", "percent", label=f"{flbl} (PWM)" if flbl else f"PWM {n}",
                                    chart="fans_pct", hidden_card=True, idle=idle))
                    controls.append({"id": f"pwm{n}", "type": "range", "label": "pwm_named" if flbl else "pwm",
                                     "label_arg": flbl or n, "idle": idle,
                                     "min": 0, "max": 100, "step": 5, "unit": "%", "value": pct,
                                     "auto": enable is not None, "is_auto": enable not in (1, None),
                                     "root": True})
                    for fan in fans:
                        if str(fan["id"]) == n:
                            fan["pct"] = pct
            if not s:
                continue
            kind = chip_kind(name)
            title = name
            if kind == "board":  # nombre de la placa (DMI) en vez del chip Super I/O
                title = read("/sys/class/dmi/id/board_name").strip() or name
            devs.append({"id": stable, "kind": kind, "name": title, "info": {"hwmon": h, "chip": name},
                         "sensors": s, "controls": controls, "extra": {"fans": fans, "chip": name}})
        return devs

    def act(self, device_id, control_id, value):
        m = re.match(r"^pwm(\d+)$", control_id)
        if not m:
            raise ActionError("not_supported")
        target = None
        seen = {}
        for h, name, stable, _ in chips():
            seen[stable] = seen.get(stable, 0) + 1
            sid = stable if seen[stable] == 1 else f"{stable}#{seen[stable]}"
            if sid == device_id:
                target = h
        if not target:
            raise ActionError("device_not_found")
        if value in (None, "auto"):
            return run_helper("hwmon-pwm", target, m.group(1), "auto")
        pct = max(0, min(100, float(value)))
        return run_helper("hwmon-pwm", target, m.group(1), round(pct * 255 / 100))
