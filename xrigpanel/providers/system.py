"""CPU, memoria, almacenamiento, red y datos del sistema (Linux /proc y /sys)."""
import os
import platform
import re

from ..core import Provider, read, sensor

CPU_TEMP_CHIPS = ("k10temp", "zenpower", "coretemp", "cpu_thermal", "acpitz")


def cpu_model():
    for line in read("/proc/cpuinfo").splitlines():
        if line.startswith("model name"):
            return line.split(":", 1)[1].strip()
    return platform.processor() or "CPU"


def cpu_temp():
    found = {}
    for h in sorted(os.listdir("/sys/class/hwmon")):
        base = f"/sys/class/hwmon/{h}"
        name = read(base + "/name").strip()
        if name in CPU_TEMP_CHIPS and name not in found:
            try:
                found[name] = int(read(base + "/temp1_input")) / 1000
            except ValueError:
                pass
    for n in CPU_TEMP_CHIPS:
        if n in found:
            return found[n]
    return None


class System(Provider):
    name = "system"
    title = "Sistema"
    description = "CPU, RAM, discos, red, uptime (/proc, /sys)"

    def __init__(self, cfg):
        super().__init__(cfg)
        self.prev_cpu = self.prev_disk = self.prev_net = None
        self.prev_threads = {}
        self.topology = None
        self.model = cpu_model()

    def detect(self):
        return os.path.exists("/proc/stat")

    def cores(self, threads, thread_util, tfreq):
        """Agrupa los hilos lógicos por núcleo físico (topology/core_id)."""
        if self.topology is None:
            topo = {}
            for i in sorted(threads):
                pkg = read(f"/sys/devices/system/cpu/cpu{i}/topology/physical_package_id").strip() or "0"
                core = read(f"/sys/devices/system/cpu/cpu{i}/topology/core_id").strip() or str(i)
                topo.setdefault((pkg, core), []).append(i)
            # numeración 0..N-1 en el orden del primer hilo de cada núcleo
            self.topology = [ths for _, ths in sorted(topo.items(), key=lambda kv: min(kv[1]))]
        out = []
        for n, ths in enumerate(self.topology):
            us = [thread_util[i] for i in ths if i in thread_util]
            fs = [tfreq[i] for i in ths if i in tfreq]
            out.append({"id": n, "threads": [{"id": i, "util": round(thread_util[i], 1) if i in thread_util else None} for i in ths],
                        "util": round(sum(us) / len(us), 1) if us else None,
                        "freq": round(max(fs)) if fs else None})
        return out

    def collect(self, dt):
        devs = []
        # --- CPU
        cpu, threads = {}, {}
        names = ["user", "nice", "system", "idle", "iowait", "irq", "softirq", "steal"]
        for line in read("/proc/stat").splitlines():
            if line.startswith("cpu "):
                cpu = dict(zip(names, map(int, line.split()[1:9])))
            elif line.startswith("cpu"):
                parts = line.split()
                vals = list(map(int, parts[1:9]))
                threads[int(parts[0][3:])] = (sum(vals), vals[3] + vals[4])  # total, idle+iowait
        thread_util = {}
        for i, (tot, idle) in threads.items():
            if i in self.prev_threads:
                dt_, di = tot - self.prev_threads[i][0], idle - self.prev_threads[i][1]
                thread_util[i] = max(0.0, min(100.0, 100 * (1 - di / dt_))) if dt_ > 0 else 0.0
        self.prev_threads = threads
        util, modes = None, {}
        if self.prev_cpu and cpu:
            d = {k: cpu[k] - self.prev_cpu.get(k, 0) for k in cpu}
            tot = sum(d.values()) or 1
            util = 100 * (1 - d["idle"] / tot)
            modes = {k: round(100 * v / tot, 2) for k, v in d.items() if k != "idle"}
        self.prev_cpu = cpu
        freqs, tfreq = [], {}
        for i in range(os.cpu_count() or 1):
            v = read(f"/sys/devices/system/cpu/cpu{i}/cpufreq/scaling_cur_freq").strip()
            if v.isdigit():
                freqs.append(int(v) / 1000)
                tfreq[i] = int(v) / 1000
        cores = self.cores(threads, thread_util, tfreq)
        s = []
        if util is not None:
            s.append(sensor("util", round(util, 2), "%", "percent"))
        t = cpu_temp()
        if t is not None:
            s.append(sensor("temp", round(t, 1), "C", "temp"))
        if freqs:
            s.append(sensor("clock", round(max(freqs)), "MHz", "clock", max=None))
        for k, v in modes.items():
            s.append(sensor("mode_" + k, v, "%", "percent", chart="cpu_modes", hidden_card=True))
        for c in cores:
            if c["util"] is not None:
                s.append(sensor(f"core{c['id']}", c["util"], "%", "percent", label=f"Core {c['id']}",
                                chart="cpu_cores", hidden_card=True))
        devs.append({"id": "system:cpu", "kind": "cpu", "name": self.model,
                     "info": {"cores": len(cores) or None, "threads": os.cpu_count()}, "sensors": s, "controls": [],
                     "extra": {"modes": modes, "cores": cores}})
        # --- Memoria
        mi = {}
        for line in read("/proc/meminfo").splitlines():
            k, v = line.split(":", 1)
            mi[k] = int(v.split()[0]) * 1024
        total = mi.get("MemTotal", 0)
        used = total - mi.get("MemAvailable", 0)
        ms = [sensor("used", used, "B", "bytes", max=total),
              sensor("cache", mi.get("Cached", 0) + mi.get("Buffers", 0), "B", "bytes", max=total),
              sensor("total", total, "B", "bytes", hidden_card=True)]
        if total:
            ms.insert(0, sensor("util", round(100 * used / total, 2), "%", "percent"))
        if mi.get("SwapTotal"):
            ms.append(sensor("swap", mi["SwapTotal"] - mi.get("SwapFree", 0), "B", "bytes", max=mi["SwapTotal"]))
        devs.append({"id": "system:mem", "kind": "memory", "name": "RAM", "info": {},
                     "sensors": ms, "controls": [], "extra": {}})
        # --- Almacenamiento
        disk = {}
        for line in read("/proc/diskstats").splitlines():
            p = line.split()
            dev = p[2]
            if re.match(r"^(loop|dm-|zram|ram|sr|md)", dev):
                continue
            if re.match(r"^nvme\d+n\d+p\d+$", dev) or re.match(r"^(sd|vd|hd)[a-z]+\d+$", dev) or re.match(r"^mmcblk\d+p\d+$", dev):
                continue
            disk[dev] = (int(p[5]) * 512, int(p[9]) * 512)
        ds = []
        if self.prev_disk and dt:
            for dev, (r, w) in disk.items():
                pr, pw = self.prev_disk.get(dev, (r, w))
                ds.append(sensor(f"read:{dev}", round(max(0, r - pr) / dt), "B/s", "bps", label=f"{dev} ↓", chart="disk_io"))
                ds.append(sensor(f"write:{dev}", round(max(0, w - pw) / dt), "B/s", "bps", label=f"{dev} ↑", chart="disk_io", negative=True))
        self.prev_disk = disk
        seen, fs = set(), []
        for line in read("/proc/mounts").splitlines():
            src, mnt, typ = line.split()[:3]
            if typ not in ("ext4", "xfs", "btrfs", "f2fs", "zfs", "bcachefs", "ext3") or src in seen:
                continue
            seen.add(src)
            try:
                st = os.statvfs(mnt)
            except OSError:
                continue
            size = st.f_blocks * st.f_frsize
            avail = st.f_bavail * st.f_frsize
            if not size:
                continue
            fs.append({"mount": mnt, "size": size, "used": size - avail, "fstype": typ})
            ds.append(sensor(f"fs:{mnt}", round(100 * (1 - avail / size), 2), "%", "percent", label=mnt, chart="fs"))
        devs.append({"id": "system:storage", "kind": "drive", "name": "Almacenamiento",
                     "info": {}, "sensors": ds, "controls": [], "extra": {"fs": fs}})
        # --- Red
        net = {}
        for line in read("/proc/net/dev").splitlines()[2:]:
            name, rest = line.split(":", 1)
            name = name.strip()
            if re.match(r"^(lo|veth|docker|br-|virbr|tailscale|vnet)", name):
                continue
            p = rest.split()
            net[name] = (int(p[0]), int(p[8]))
        ns = []
        if self.prev_net and dt:
            for dev, (rx, tx) in net.items():
                prx, ptx = self.prev_net.get(dev, (rx, tx))
                ns.append(sensor(f"rx:{dev}", round(max(0, rx - prx) / dt), "B/s", "bps", label=f"{dev} ↓", chart="net"))
                ns.append(sensor(f"tx:{dev}", round(max(0, tx - ptx) / dt), "B/s", "bps", label=f"{dev} ↑", chart="net", negative=True))
        self.prev_net = net
        devs.append({"id": "system:net", "kind": "network", "name": "Red", "info": {},
                     "sensors": ns, "controls": [], "extra": {}})
        # --- Host
        try:
            up = float(read("/proc/uptime").split()[0])
        except (ValueError, IndexError):
            up = 0
        load = read("/proc/loadavg").split()[:3]
        devs.append({"id": "system:host", "kind": "system", "name": platform.node(),
                     "info": {"kernel": platform.release(), "load": " ".join(load)},
                     "sensors": [sensor("uptime", round(up), "s", "seconds")],
                     "controls": [], "extra": {}})
        return devs
