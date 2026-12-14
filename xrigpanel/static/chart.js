/* Gráfica de líneas en canvas, sin dependencias.
 * - un solo eje Y (nunca doble eje) y cuadrícula discreta
 * - cursor sincronizado entre todas las gráficas + tooltip
 * - leyenda que permite ocultar series (si hay 2 o más)
 * - modo "spark": sin ejes, para widgets pequeños
 * Los colores se pasan como nombre de variable CSS ("--s1") y se leen al pintar,
 * así el cambio de tema no exige recrear nada.
 */
const Charts = (() => {
  const all = new Set();
  let hoverT = null;
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const color = (c) => (c && c.startsWith("--") ? css(c) : c) || "#888";
  const tip = () => document.getElementById("tooltip");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  class LineChart {
    constructor(host, { unit = "", min = null, max = null, legend = true, spark = false } = {}) {
      this.host = host; this.unit = unit; this.fixedMin = min; this.fixedMax = max;
      this.spark = spark; this.showLegend = legend && !spark;
      this.series = []; this.hidden = new Set();
      this.canvas = document.createElement("canvas");
      host.appendChild(this.canvas);
      if (this.showLegend) { this.lg = document.createElement("div"); this.lg.className = "legend"; host.appendChild(this.lg); }
      this.ctx = this.canvas.getContext("2d");
      if (!spark) {
        this.canvas.addEventListener("pointermove", (e) => this.onMove(e));
        this.canvas.addEventListener("pointerleave", () => { hoverT = null; all.forEach((c) => c.draw()); tip().hidden = true; });
        this.canvas.addEventListener("click", (e) => e.stopPropagation());
      }
      this.ro = new ResizeObserver(() => this.draw());
      this.ro.observe(this.canvas);
      all.add(this);
    }
    destroy() { all.delete(this); this.ro.disconnect(); }
    /* series: [{id, label, color:"--s1", data:[[t,v]], dashed}] */
    setData(series, start, end) {
      this.series = series; this.start = start; this.end = end;
      if (this.lg) {
        const sig = series.map((s) => s.id + s.label).join("|");
        if (series.length < 2) { this.lg.innerHTML = ""; this.legendSig = ""; }
        else if (sig !== this.legendSig) {
          this.legendSig = sig; this.lg.innerHTML = "";
          series.forEach((s) => {
            const b = document.createElement("button"); b.type = "button";
            b.setAttribute("aria-pressed", String(!this.hidden.has(s.id)));
            b.innerHTML = `<i style="background:${color(s.color)}"></i><span>${esc(s.label)}</span>`;
            b.onclick = (e) => {
              e.stopPropagation();
              this.hidden.has(s.id) ? this.hidden.delete(s.id) : this.hidden.add(s.id);
              b.setAttribute("aria-pressed", String(!this.hidden.has(s.id))); this.draw();
            };
            this.lg.appendChild(b);
          });
        } else {
          [...this.lg.children].forEach((b, i) => { const s = series[i]; if (s) b.querySelector("i").style.background = color(s.color); });
        }
      }
      this.draw();
    }
    fmt(v) { return FMT.value(v, this.unit); }
    layout() {
      const dpr = window.devicePixelRatio || 1;
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
      if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
        this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
      }
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return this.spark ? { w, h, l: 0, r: 0, t: 4, b: 2 } : { w, h, l: 54, r: 4, t: 6, b: 20 };
    }
    range() {
      let lo = Infinity, hi = -Infinity;
      for (const s of this.series) {
        if (this.hidden.has(s.id)) continue;
        for (const [, v] of s.data) { if (v < lo) lo = v; if (v > hi) hi = v; }
      }
      if (!isFinite(lo)) { lo = 0; hi = 1; }
      if (this.spark) { const pad = (hi - lo) * 0.15 || 1; return [lo - pad, hi + pad, 0]; }
      if (this.fixedMin != null) lo = Math.min(lo, this.fixedMin);
      if (this.fixedMax != null) hi = Math.max(hi, this.fixedMax);
      if (lo > 0 && !["C", "MHz", "RPM"].includes(this.unit)) lo = 0;
      if (this.unit === "C") lo = Math.floor(Math.min(lo, 30) / 10) * 10;
      if (hi === lo) hi = lo + 1;
      return niceScale(lo, hi, this.unit);
    }
    draw() {
      const { w, h, l, r, t, b } = this.layout();
      const ctx = this.ctx; ctx.clearRect(0, 0, w, h);
      if (!this.start || w < 20 || h < 20) return;
      const [lo, hi, step] = this.range();
      let l2 = l;
      if (!this.spark) {
        ctx.font = "11px -apple-system, system-ui, sans-serif";
        let mw = 0; for (let v = lo; v <= hi + step / 2; v += step) mw = Math.max(mw, ctx.measureText(this.fmt(v)).width);
        l2 = Math.ceil(mw) + 12;
      }
      const pw = w - l2 - r, ph = h - t - b;
      const X = (ts) => l2 + ((ts - this.start) / (this.end - this.start)) * pw;
      const Y = (v) => t + ph - ((v - lo) / (hi - lo)) * ph;
      this.geo = { X, Y, l: l2, pw };
      const span = this.end - this.start;
      if (!this.spark) {
        ctx.font = "11px -apple-system, system-ui, sans-serif"; ctx.textBaseline = "middle";
        ctx.strokeStyle = css("--grid"); ctx.fillStyle = css("--label-2"); ctx.lineWidth = 1;
        const n = Math.round((hi - lo) / step);
        const every = ph / n < 22 ? 2 : 1;
        for (let i = 0; i <= n; i++) {
          const v = lo + i * step; const y = Math.round(Y(v)) + 0.5;
          ctx.beginPath(); ctx.moveTo(l2, y); ctx.lineTo(w - r, y); ctx.stroke();
          if (i % every === 0) { ctx.textAlign = "right"; ctx.fillText(this.fmt(v), l2 - 8, y); }
        }
        if (lo < 0 && hi > 0) { ctx.strokeStyle = css("--axis"); ctx.beginPath(); ctx.moveTo(l2, Y(0)); ctx.lineTo(w - r, Y(0)); ctx.stroke(); }
        ctx.textAlign = "center"; ctx.textBaseline = "top";
        const ticks = Math.max(1, Math.min(6, Math.floor(pw / 85)));
        for (let i = 0; i <= ticks; i++) {
          const ts = this.start + (span * i) / ticks; const d = new Date(ts * 1000);
          const lbl = span > 86400 ? d.toLocaleString(LANG, { weekday: "short", hour: "2-digit" })
            : d.toLocaleTimeString(LANG, { hour: "2-digit", minute: "2-digit" });
          ctx.textAlign = i === 0 ? "left" : i === ticks ? "right" : "center";
          ctx.fillText(lbl, X(ts), h - b + 6);
        }
      }
      const vis = this.series.filter((s) => !this.hidden.has(s.id));
      const gap = Math.max(30, (span / 300) * 3);
      for (const s of vis) {
        if (!s.data.length) continue;
        const c = color(s.color);
        ctx.strokeStyle = c; ctx.lineWidth = this.spark ? 2.2 : 1.8; ctx.lineJoin = "round"; ctx.lineCap = "round";
        ctx.setLineDash(s.dashed ? [4, 4] : []);
        ctx.beginPath(); let prev = null;
        for (const [ts, v] of s.data) {
          if (prev == null || ts - prev > gap) ctx.moveTo(X(ts), Y(v)); else ctx.lineTo(X(ts), Y(v));
          prev = ts;
        }
        ctx.stroke(); ctx.setLineDash([]);
        if (vis.length === 1 && !s.dashed) {
          const base = this.spark ? h : Y(Math.max(lo, 0));
          const g = ctx.createLinearGradient(0, t, 0, base);
          g.addColorStop(0, c + "40"); g.addColorStop(1, c + "00");
          ctx.fillStyle = g; ctx.beginPath();
          ctx.moveTo(X(s.data[0][0]), base);
          for (const [ts, v] of s.data) ctx.lineTo(X(ts), Y(v));
          ctx.lineTo(X(s.data[s.data.length - 1][0]), base); ctx.fill();
        }
      }
      if (!this.spark && hoverT != null && hoverT >= this.start && hoverT <= this.end) {
        const x = Math.round(X(hoverT)) + 0.5;
        ctx.strokeStyle = css("--axis"); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, t); ctx.lineTo(x, t + ph); ctx.stroke();
        for (const s of vis) {
          const p = nearest(s.data, hoverT, gap); if (!p) continue;
          ctx.fillStyle = color(s.color); ctx.strokeStyle = css("--surface"); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      }
    }
    onMove(e) {
      if (!this.geo) return;
      const rect = this.canvas.getBoundingClientRect(); const x = e.clientX - rect.left;
      const { l, pw } = this.geo;
      if (x < l || x > l + pw) { tip().hidden = true; return; }
      hoverT = this.start + ((x - l) / pw) * (this.end - this.start);
      all.forEach((c) => c.draw());
      const gap = Math.max(30, ((this.end - this.start) / 300) * 3);
      const rows = this.series.filter((s) => !this.hidden.has(s.id)).map((s) => ({ s, p: nearest(s.data, hoverT, gap) })).filter((r) => r.p);
      const T = tip();
      if (!rows.length) { T.hidden = true; return; }
      T.innerHTML = `<div class="t">${new Date(hoverT * 1000).toLocaleString(LANG, { hour: "2-digit", minute: "2-digit", second: "2-digit", day: "numeric", month: "short" })}</div>` +
        rows.map(({ s, p }) => `<div class="r"><i style="background:${color(s.color)}"></i><span>${esc(s.label)}</span><b>${this.fmt(p[1])}</b></div>`).join("");
      T.hidden = false;
      const tw = T.offsetWidth, th = T.offsetHeight;
      let left = e.clientX + 16, top = e.clientY + 16;
      if (left + tw > innerWidth - 8) left = e.clientX - tw - 16;
      if (top + th > innerHeight - 8) top = e.clientY - th - 16;
      T.style.left = left + "px"; T.style.top = top + "px";
    }
  }

  function nearest(data, ts, gap) {
    if (!data.length) return null;
    let lo = 0, hi = data.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (data[m][0] < ts) lo = m; else hi = m; }
    const p = Math.abs(data[lo][0] - ts) < Math.abs(data[hi][0] - ts) ? data[lo] : data[hi];
    return Math.abs(p[0] - ts) <= gap ? p : null;
  }

  function niceScale(lo, hi, unit) {
    const raw = (hi - lo) / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    let step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || 10 * mag;
    if ((unit === "B" || unit === "B/s") && raw > 512) {
      const p = Math.pow(1024, Math.floor(Math.log(raw) / Math.log(1024)));
      step = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512].map((m) => m * p).find((s) => s >= raw) || step;
    }
    return [Math.floor(lo / step) * step, Math.ceil(hi / step) * step, step];
  }

  return { LineChart, redrawAll: () => all.forEach((c) => c.draw()), esc };
})();
