"""Ollama: estado, modelos instalados/cargados, carga/descarga y control del servicio."""
import re
import shutil
import subprocess

from ..core import ActionError, Provider, http_json, run_helper, sensor


class Ollama(Provider):
    name = "ollama"
    title = "Ollama"
    description = "Servidor de modelos LLM local"

    @property
    def url(self):
        return self.opts.get("url", "http://127.0.0.1:11434").rstrip("/")

    def detect(self):
        if shutil.which("ollama"):
            return True
        try:
            http_json(self.url + "/api/version", timeout=2)
            return True
        except Exception:
            return False

    def service_state(self):
        svc = self.opts.get("service") or ""
        if not svc or not shutil.which("systemctl"):
            return None, None
        a = subprocess.run(["systemctl", "is-active", svc], capture_output=True, text=True).stdout.strip()
        e = subprocess.run(["systemctl", "is-enabled", svc], capture_output=True, text=True).stdout.strip()
        return a or "unknown", e or "unknown"

    def collect(self, dt):
        up, version, installed, loaded, err = False, None, [], [], None
        try:
            version = http_json(self.url + "/api/version", timeout=3).get("version")
            for m in http_json(self.url + "/api/tags", timeout=3).get("models", []):
                det = m.get("details", {})
                installed.append({"name": m["name"], "size": m.get("size", 0), "family": det.get("family"),
                                  "params": det.get("parameter_size"), "quant": det.get("quantization_level"),
                                  "modified": m.get("modified_at")})
            for m in http_json(self.url + "/api/ps", timeout=3).get("models", []):
                det = m.get("details", {})
                loaded.append({"name": m["name"], "size": m.get("size", 0), "vram": m.get("size_vram", 0),
                               "expires": m.get("expires_at"), "ctx": m.get("context_length"),
                               "params": det.get("parameter_size"), "quant": det.get("quantization_level")})
            up = True
        except Exception as e:
            err = str(e)
        active, enabled = self.service_state()
        s = [sensor("up", 1 if up else 0, "", "count", hidden_card=True),
             sensor("loaded", len(loaded), "", "count"),
             sensor("installed", len(installed), "", "count"),
             sensor("disk", sum(m["size"] for m in installed), "B", "bytes")]
        for m in loaded:
            s.append(sensor(f"vram:{m['name']}", m["vram"], "B", "bytes", label=f"{m['name']} (VRAM)",
                            chart="model_mem", hidden_card=True))
            s.append(sensor(f"ram:{m['name']}", m["size"] - m["vram"], "B", "bytes", label=f"{m['name']} (RAM)",
                            chart="model_mem", hidden_card=True))
        controls = []
        if self.opts.get("service"):
            controls.append({"id": "service", "type": "buttons", "label": "service",
                             "options": ["start", "stop", "restart"], "root": True})
        return [{"id": "ollama", "kind": "llm", "name": "Ollama",
                 "info": {"version": version, "url": self.url},
                 "sensors": s, "controls": controls,
                 "extra": {"up": up, "error": err, "installed": installed, "loaded": loaded,
                           "service": active, "enabled": enabled,
                           "default_keep_alive": self.opts.get("default_keep_alive", "30m")}}]

    def act(self, device_id, control_id, value):
        if control_id == "service":
            if value not in ("start", "stop", "restart"):
                raise ActionError("bad_value")
            return run_helper("service", self.opts.get("service"), value)
        if control_id in ("load", "unload", "keep_alive"):
            model = value.get("model") if isinstance(value, dict) else None
            if not model or not re.match(r"^[\w.:/\-]+$", model):
                raise ActionError("bad_model")
            ka = 0 if control_id == "unload" else (value.get("keep_alive") or self.opts.get("default_keep_alive", "30m"))
            if isinstance(ka, str) and not re.match(r"^-?\d+[smh]?$", ka):
                raise ActionError("bad_keep_alive")
            http_json(self.url + "/api/generate", {"model": model, "keep_alive": ka}, timeout=600)
            return f"{model}: keep_alive={ka}"
        raise ActionError("not_supported")
