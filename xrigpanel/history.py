"""Histórico: buffer en memoria (alta resolución, 15 min) + SQLite (cada 5 s)."""
import json
import os
import sqlite3
import threading
import time
from collections import deque

STORE_EVERY = 5
RECENT_WINDOW = 900


class History:
    def __init__(self, path, retention_h):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("CREATE TABLE IF NOT EXISTS s (ts REAL PRIMARY KEY, d TEXT)")
        self.lock = threading.Lock()
        self.last_store = 0
        self.last_prune = 0
        self.retention = retention_h * 3600
        self.recent = deque()
        # tras un reinicio, rellenar el búfer reciente con lo guardado en disco
        since = time.time() - RECENT_WINDOW
        for t, d in self.db.execute("SELECT ts, d FROM s WHERE ts >= ? ORDER BY ts", (since,)):
            self.recent.append((t, json.loads(d)))

    def add(self, ts, sample):
        with self.lock:
            self.recent.append((ts, sample))
            while self.recent and self.recent[0][0] < ts - RECENT_WINDOW:
                self.recent.popleft()
            if ts - self.last_store >= STORE_EVERY:
                self.last_store = ts
                self.db.execute("INSERT OR REPLACE INTO s VALUES (?,?)", (ts, json.dumps(sample, separators=(",", ":"))))
                if ts - self.last_prune > 600:
                    self.last_prune = ts
                    self.db.execute("DELETE FROM s WHERE ts < ?", (ts - self.retention,))
                self.db.commit()

    def query(self, rng, prefixes=(), points=300, counters=()):
        now = time.time()
        rng = min(rng, self.retention)
        start = now - rng
        with self.lock:
            if rng <= RECENT_WINDOW:
                rows = [(t, s) for t, s in self.recent if t >= start]
                # el búfer puede no cubrir todo el rango (p. ej. justo tras arrancar)
                first = rows[0][0] if rows else now
                if first - start > 10:
                    older = [(t, json.loads(d)) for t, d in self.db.execute(
                        "SELECT ts, d FROM s WHERE ts >= ? AND ts < ? ORDER BY ts", (start, first))]
                    rows = older + rows
            else:
                rows = [(t, json.loads(d)) for t, d in
                        self.db.execute("SELECT ts, d FROM s WHERE ts >= ? ORDER BY ts", (start,))]
        bucket = max(rng / max(points, 10), 0.5)
        acc = {}
        first, last = {}, {}
        for t, s in rows:
            b = start + int((t - start) / bucket) * bucket
            for k, v in s.items():
                if prefixes and not k.startswith(tuple(prefixes)):
                    continue
                if k in counters:
                    first.setdefault(k, v)
                    last[k] = v
                a = acc.setdefault(k, {}).setdefault(b, [0.0, 0])
                a[0] += v
                a[1] += 1
        series = {k: [[round(b, 1), round(a[0] / a[1], 3)] for b, a in sorted(bs.items())] for k, bs in acc.items()}
        deltas = {k: max(0.0, last[k] - first[k]) for k in last}
        return {"start": start, "end": now, "bucket": bucket, "series": series, "deltas": deltas}
