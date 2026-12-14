"""Modelo común de dispositivos, utilidades y clase base de proveedores.

Un proveedor devuelve una lista de *dispositivos*:

    {
      "id": "nvidia:0",            # único y estable
      "kind": "gpu",               # gpu|cpu|pump|aio|fan|fanhub|board|drive|memory|system|llm|sensor
      "name": "NVIDIA GeForce ...",
      "info": {"Driver": "580"},   # texto libre para mostrar
      "sensors": [ {"key": "temp", "value": 53.2, "unit": "C", "kind": "temp", "label": None} ],
      "controls": [ {"id": "power", "type": "range", "min": 175, "max": 300, "step": 5,
                     "value": 250, "unit": "W", "label": "power_limit"} ],
      "extra": {}                  # datos específicos para el dibujo
    }

Tipos de sensor (kind): temp, rpm, percent, power, bytes, clock, bps, count, seconds, energy, voltage.
Tipos de control (type): range (con "auto": true admite modo automático), select, button.
"""
import json
import os
import subprocess
import urllib.request

HELPER = os.environ.get("XRIGPANEL_HELPER", "/usr/local/bin/xrigpanel-helper")
if "XRIGPANEL_HELPER" not in os.environ and not os.path.exists(HELPER) and os.path.exists("/usr/local/bin/rigpanel-helper"):
    HELPER = "/usr/local/bin/rigpanel-helper"  # instalado con el nombre antiguo


def sensor(key, value, unit="", kind=None, label=None, **kw):
    d = {"key": key, "value": value, "unit": unit, "kind": kind or key, "label": label}
    d.update(kw)
    return d


def read(path, default=""):
    try:
        with open(path) as f:
            return f.read()
    except OSError:
        return default


def http_json(url, data=None, timeout=4, method=None, headers=None):
    body = json.dumps(data).encode() if data is not None else None
    h = {"Content-Type": "application/json"}
    h.update(headers or {})
    req = urllib.request.Request(url, data=body, method=method, headers=h)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        raw = r.read()
    return json.loads(raw) if raw else {}


def helper_available():
    return os.path.exists(HELPER)


def run_helper(*args):
    """Ejecuta el helper root (lista blanca) vía sudo sin contraseña."""
    if not helper_available():
        raise ActionError("helper_missing")
    r = subprocess.run(["sudo", "-n", HELPER, *map(str, args)],
                       capture_output=True, text=True, timeout=60)
    msg = (r.stdout + r.stderr).strip()
    if r.returncode != 0:
        raise ActionError(msg or f"helper error {r.returncode}")
    return msg or "ok"


class ActionError(Exception):
    pass


class Provider:
    """Clase base. Subclases: name, detect(), collect(), act()."""
    name = "base"
    title = "Base"
    description = ""

    def __init__(self, cfg):
        self.cfg = cfg          # objeto Config global
        self.status = "idle"    # idle | ok | error | off | missing
        self.error = None

    @property
    def opts(self):
        return self.cfg.provider(self.name)

    def detect(self):
        """True si el hardware/servicio existe en esta máquina."""
        return False

    def collect(self, dt):
        """Devuelve lista de dispositivos."""
        return []

    def act(self, device_id, control_id, value):
        raise ActionError("not_supported")
