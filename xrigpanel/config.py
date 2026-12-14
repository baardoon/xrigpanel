"""Configuración persistente (JSON), editable desde la web."""
import copy
import json
import os
import threading

_CONFIG_HOME = os.environ.get("XDG_CONFIG_HOME", os.path.expanduser("~/.config"))
_DATA_HOME = os.environ.get("XDG_DATA_HOME", os.path.expanduser("~/.local/share"))


def _migrate_legacy():
    """Antes se llamaba rigpanel: mueve ~/.config/rigpanel y ~/.local/share/rigpanel."""
    for home, env in ((_CONFIG_HOME, "XRIGPANEL_CONFIG"), (_DATA_HOME, "XRIGPANEL_DATA")):
        old, new = os.path.join(home, "rigpanel"), os.path.join(home, "xrigpanel")
        if env not in os.environ and os.path.isdir(old) and not os.path.exists(new):
            try:
                os.rename(old, new)
            except OSError:
                pass


_migrate_legacy()

CONFIG_PATH = os.environ.get(
    "XRIGPANEL_CONFIG",
    os.path.join(_CONFIG_HOME, "xrigpanel", "config.json"),
)
DATA_DIR = os.environ.get(
    "XRIGPANEL_DATA",
    os.path.join(_DATA_HOME, "xrigpanel"),
)

DEFAULTS = {
    "server": {
        "bind": "127.0.0.1",   # cambia a 0.0.0.0 para la LAN (exige token)
        "port": 8787,
        "token": "",           # si no está vacío, se pide en la web
        "interval": 2,         # segundos entre muestras
        "retention_hours": 48,
    },
    "ui": {
        "title": "",           # vacío = nombre del equipo
        "lang": "auto",        # auto | es | en
        "theme": "auto",       # auto | dark | light
        "wallpaper": "graphite",  # graphite | ocean | dusk | forest | plain
        "controls": True,      # mostrar controles (sliders, botones)
        "range": 3600,         # rango por defecto de las gráficas (s)
        "ai_tab": True, "cpu_view": "total", "grid_fill": True,        # pestaña IA (Ollama); desactivarla apaga el proveedor
    },
    # False hasta completar la configuración guiada de la primera visita
    "setup_done": False,
    # Disposición de widgets por pestaña: items = [{"id", "size"}], known = ids ya vistos
    # (los widgets nuevos que aparezcan se añaden al final automáticamente)
    "layout": {
        "hardware": {"items": [], "known": []},
        "ai": {"items": [], "known": []},
    },
    "providers": {
        # enabled: "auto" (si se detecta) | true | false
        "system":      {"enabled": "auto"},
        "nvidia":      {"enabled": "auto", "exporter_url": "http://127.0.0.1:9835/metrics"},
        "hwmon":       {"enabled": "auto", "skip_chips": ["k10temp", "coretemp", "zenpower", "nouveau", "acpitz"]},
        "liquidctl":   {"enabled": "auto", "binary": "liquidctl"},
        "openlinkhub": {"enabled": "auto", "url": "http://127.0.0.1:27003"},
        "ollama":      {"enabled": "auto", "url": "http://127.0.0.1:11434", "service": "ollama",
                        "default_keep_alive": "30m"},
    },
    # Por dispositivo: {"label", "kind", "hidden", "order"}
    "devices": {},
    # Por sensor "<deviceId>/<key>": {"label", "hidden", "warn", "crit"}
    "sensors": {},
    # curvas de ventilador: ver curves.py
    "curves": {},
}


def _merge(base, over):
    out = copy.deepcopy(base)
    for k, v in (over or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _merge(out[k], v)
        else:
            out[k] = v
    return out


class Config:
    def __init__(self, path=CONFIG_PATH):
        self.path = path
        self.lock = threading.Lock()
        self.data = self._load()

    def _load(self):
        try:
            with open(self.path) as f:
                data = _merge(DEFAULTS, json.load(f))
            data.get("ui", {}).pop("sections", None)  # clave de versiones anteriores
            return data
        except FileNotFoundError:
            return copy.deepcopy(DEFAULTS)
        except (OSError, ValueError) as e:
            print(f"[config] no se pudo leer {self.path}: {e}; usando valores por defecto", flush=True)
            return copy.deepcopy(DEFAULTS)

    def get(self):
        with self.lock:
            return copy.deepcopy(self.data)

    def __getitem__(self, k):
        with self.lock:
            return copy.deepcopy(self.data[k])

    def provider(self, name):
        with self.lock:
            return copy.deepcopy(self.data["providers"].get(name, {}))

    def save(self, new):
        """Fusiona con la config actual; devices/sensors se reemplazan enteros si vienen
        (así se pueden borrar entradas); igual con curves."""
        with self.lock:
            current = copy.deepcopy(self.data)
        merged = _merge(current, {k: v for k, v in new.items() if k not in ("devices", "sensors", "curves")})
        for k in ("devices", "sensors", "curves"):
            if isinstance(new.get(k), dict):
                merged[k] = new[k]
        validate(merged)
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        tmp = self.path + ".tmp"
        with open(tmp, "w") as f:
            json.dump(merged, f, indent=2, ensure_ascii=False)
        os.chmod(tmp, 0o600)  # puede contener el token
        os.replace(tmp, self.path)
        with self.lock:
            self.data = merged
        return merged


def validate(c):
    s = c["server"]
    if not (1 <= int(s["port"]) <= 65535):
        raise ValueError("puerto no válido")
    if not (0.5 <= float(s["interval"]) <= 60):
        raise ValueError("intervalo debe estar entre 0.5 y 60 s")
    if not (1 <= float(s["retention_hours"]) <= 24 * 90):
        raise ValueError("retención entre 1 h y 90 días")
    if s["bind"] not in ("127.0.0.1", "::1", "localhost") and len(s.get("token") or "") < 12:
        raise ValueError("para escuchar fuera de localhost hace falta un token de al menos 12 caracteres")
    if c["ui"]["lang"] not in ("auto", "es", "en"):
        raise ValueError("idioma no válido")
    if c["ui"]["theme"] not in ("auto", "dark", "light"):
        raise ValueError("tema no válido")
    if c["ui"].get("wallpaper") not in ("graphite", "ocean", "dusk", "forest", "plain"):
        raise ValueError("fondo no válido")
    for tab, lay in c.get("layout", {}).items():
        if tab not in ("hardware", "ai") or not isinstance(lay, dict):
            raise ValueError("layout no válido")
        for it in lay.get("items", []):
            if not isinstance(it, dict) or not isinstance(it.get("id"), str) or it.get("size") not in ("s", "m", "l", "xl"):
                raise ValueError("elemento de layout no válido")
            pos = it.get("pos")
            if pos is not None and not (isinstance(pos, dict) and all(
                    str(k).isdigit() and isinstance(v, list) and len(v) == 2 and all(isinstance(n, int) and 0 <= n < 1000 for n in v)
                    for k, v in pos.items())):
                raise ValueError("posición de layout no válida")
    from .curves import validate as validate_curves
    validate_curves(c.get("curves", {}))
    if not c["ui"].get("ai_tab", True):
        c["providers"]["ollama"]["enabled"] = False
