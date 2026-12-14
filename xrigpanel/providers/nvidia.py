"""GPUs NVIDIA vía NVML (libnvidia-ml, viene con el driver) usando ctypes.

Lectura sin privilegios. Control (límite de potencia, ventiladores) vía helper root.
Opcional: si hay un nvidia_gpu_exporter en exporter_url, se añaden actividad de
tensor cores y ancho de banda DRAM (no disponibles por NVML básico).
"""
import ctypes
import re
import urllib.request

from ..core import ActionError, Provider, run_helper, sensor


class _Util(ctypes.Structure):
    _fields_ = [("gpu", ctypes.c_uint), ("memory", ctypes.c_uint)]


class _Mem(ctypes.Structure):
    _fields_ = [("total", ctypes.c_ulonglong), ("free", ctypes.c_ulonglong), ("used", ctypes.c_ulonglong)]


class _FanInfo(ctypes.Structure):
    _fields_ = [("version", ctypes.c_uint), ("fan", ctypes.c_uint), ("speed", ctypes.c_uint)]


class NVML:
    def __init__(self):
        self.lib = ctypes.CDLL("libnvidia-ml.so.1")
        if self.lib.nvmlInit_v2() != 0:
            raise OSError("nvmlInit falló")

    def call(self, fn, *args):
        f = getattr(self.lib, fn, None)
        if f is None:
            return False
        return f(*args) == 0

    def uint(self, fn, *args):
        v = ctypes.c_uint()
        return v.value if self.call(fn, *args, ctypes.byref(v)) else None

    def count(self):
        return self.uint("nvmlDeviceGetCount_v2") or 0

    def handle(self, i):
        h = ctypes.c_void_p()
        self.call("nvmlDeviceGetHandleByIndex_v2", ctypes.c_uint(i), ctypes.byref(h))
        return h

    def name(self, h):
        b = ctypes.create_string_buffer(96)
        self.call("nvmlDeviceGetName", h, b, ctypes.c_uint(96))
        return b.value.decode(errors="replace")

    def driver(self):
        b = ctypes.create_string_buffer(80)
        self.call("nvmlSystemGetDriverVersion", b, ctypes.c_uint(80))
        return b.value.decode(errors="replace")

    def uuid(self, h):
        b = ctypes.create_string_buffer(96)
        self.call("nvmlDeviceGetUUID", h, b, ctypes.c_uint(96))
        return b.value.decode(errors="replace")

    def read(self, h):
        d = {}
        u = _Util()
        if self.call("nvmlDeviceGetUtilizationRates", h, ctypes.byref(u)):
            d["util"], d["memutil"] = u.gpu, u.memory
        m = _Mem()
        if self.call("nvmlDeviceGetMemoryInfo", h, ctypes.byref(m)):
            d["vram_used"], d["vram_total"] = m.used, m.total
        d["temp"] = self.uint("nvmlDeviceGetTemperature", h, ctypes.c_int(0))
        p = self.uint("nvmlDeviceGetPowerUsage", h)
        d["power"] = p / 1000 if p is not None else None
        p = self.uint("nvmlDeviceGetEnforcedPowerLimit", h)
        d["plimit"] = p / 1000 if p is not None else None
        lo, hi = ctypes.c_uint(), ctypes.c_uint()
        if self.call("nvmlDeviceGetPowerManagementLimitConstraints", h, ctypes.byref(lo), ctypes.byref(hi)):
            d["plimit_min"], d["plimit_max"] = lo.value / 1000, hi.value / 1000
        p = self.uint("nvmlDeviceGetPowerManagementDefaultLimit", h)
        d["plimit_default"] = p / 1000 if p is not None else None
        d["clk_gr"] = self.uint("nvmlDeviceGetClockInfo", h, ctypes.c_int(0))
        d["clk_mem"] = self.uint("nvmlDeviceGetClockInfo", h, ctypes.c_int(2))
        d["clk_gr_max"] = self.uint("nvmlDeviceGetMaxClockInfo", h, ctypes.c_int(0))
        d["pstate"] = self.uint("nvmlDeviceGetPerformanceState", h)
        e = ctypes.c_ulonglong()
        if self.call("nvmlDeviceGetTotalEnergyConsumption", h, ctypes.byref(e)):
            d["energy_j"] = e.value / 1000
        fans = []
        for f in range(self.uint("nvmlDeviceGetNumFans", h) or 0):
            fan = {"id": f, "pct": self.uint("nvmlDeviceGetFanSpeed_v2", h, ctypes.c_uint(f)),
                   "target": self.uint("nvmlDeviceGetTargetFanSpeed", h, ctypes.c_uint(f))}
            pol = self.uint("nvmlDeviceGetFanControlPolicy_v2", h, ctypes.c_uint(f))
            fan["manual"] = pol == 1
            info = _FanInfo(version=ctypes.sizeof(_FanInfo) | (1 << 24), fan=f)
            if self.call("nvmlDeviceGetFanSpeedRPM", h, ctypes.byref(info)):
                fan["rpm"] = info.speed
            fans.append(fan)
        d["fans"] = fans
        return d


class Nvidia(Provider):
    name = "nvidia"
    title = "NVIDIA"
    description = "GPUs NVIDIA (NVML). Control de potencia y ventiladores con el helper."

    def __init__(self, cfg):
        super().__init__(cfg)
        self.nvml = None
        self.driver = None

    def detect(self):
        try:
            self.nvml = self.nvml or NVML()
            self.driver = self.nvml.driver()
            return self.nvml.count() > 0
        except OSError:
            return False

    def exporter(self):
        url = self.opts.get("exporter_url")
        if not url:
            return {}
        try:
            with urllib.request.urlopen(url, timeout=2) as r:
                text = r.read().decode()
        except Exception:
            return {}
        out = {}
        for m in re.finditer(r'^nvidia_smi_(tensor_activity_ratio|dram_bandwidth_utilization_ratio)\{[^}]*uuid="([^"]+)"[^}]*\}\s+(\S+)', text, re.M):
            out.setdefault(m.group(2), {})[m.group(1)] = float(m.group(3)) * 100
        return out

    def collect(self, dt):
        if not self.nvml and not self.detect():
            return []
        ex = self.exporter()
        devs = []
        for i in range(self.nvml.count()):
            h = self.nvml.handle(i)
            d = self.nvml.read(h)
            uuid = self.nvml.uuid(h)
            extra_ex = ex.get(uuid.replace("GPU-", ""), ex.get(uuid, {}))
            s = []
            add = lambda *a, **k: s.append(sensor(*a, **k)) if a[1] is not None else None
            add("util", d.get("util"), "%", "percent")
            add("memutil", d.get("memutil"), "%", "percent", chart="gpu_util")
            if "tensor_activity_ratio" in extra_ex:
                add("tensor", round(extra_ex["tensor_activity_ratio"], 2), "%", "percent", chart="gpu_util")
            if "dram_bandwidth_utilization_ratio" in extra_ex:
                add("dram", round(extra_ex["dram_bandwidth_utilization_ratio"], 2), "%", "percent", chart="gpu_util")
            add("temp", d.get("temp"), "C", "temp")
            add("vram", d.get("vram_used"), "B", "bytes", max=d.get("vram_total"))
            add("power", round(d["power"], 1) if d.get("power") is not None else None, "W", "power",
                max=d.get("plimit"))
            add("power_limit", d.get("plimit"), "W", "power", hidden_card=True)
            add("clock", d.get("clk_gr"), "MHz", "clock", max=d.get("clk_gr_max"))
            add("memclock", d.get("clk_mem"), "MHz", "clock")
            for f in d["fans"]:
                add(f"fan{f['id']}_pct", f.get("pct"), "%", "percent", label=f"Fan {f['id'] + 1}", chart="fans_pct")
                if f.get("rpm") is not None:
                    add(f"fan{f['id']}_rpm", f["rpm"], "RPM", "rpm", label=f"GPU fan {f['id'] + 1}")
            add("energy", round(d["energy_j"], 1) if d.get("energy_j") is not None else None, "J", "energy",
                hidden_card=True, counter=True)
            controls = []
            if d.get("plimit_min") and d.get("plimit_max") and d["plimit_max"] > d["plimit_min"]:
                controls.append({"id": "power", "type": "range", "label": "power_limit",
                                 "min": d["plimit_min"], "max": d["plimit_max"], "step": 5,
                                 "value": d.get("plimit"), "default": d.get("plimit_default"), "unit": "W",
                                 "root": True})
            if d["fans"]:
                manual = any(f.get("manual") for f in d["fans"])
                controls.append({"id": "fan", "type": "range", "label": "fan_speed", "min": 30, "max": 100,
                                 "step": 5, "unit": "%", "auto": True, "is_auto": not manual,
                                 "value": d["fans"][0].get("target") or d["fans"][0].get("pct"), "root": True})
            devs.append({
                "id": f"nvidia:{i}", "kind": "gpu", "name": self.nvml.name(h),
                "info": {"driver": self.driver, "pstate": f"P{d['pstate']}" if d.get("pstate") is not None else None},
                "sensors": s, "controls": controls,
                "extra": {"fans": d["fans"], "vendor": "nvidia"},
            })
        return devs

    def act(self, device_id, control_id, value):
        idx = int(device_id.split(":")[1])
        if control_id == "power":
            return run_helper("nvidia-power", idx, int(float(value)))
        if control_id == "fan":
            return run_helper("nvidia-fan", idx, "auto" if value in (None, "auto") else int(float(value)))
        raise ActionError("not_supported")
