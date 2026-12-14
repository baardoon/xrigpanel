/* Curvas de ventilador: editor (temperatura → % de un control) y estado en vivo.
   Config: S.cfg.curves["<dev>::<ctl>"] = {source:"<dev>/<sensor>", points:[[t,p]...], hyst, enabled} */
const Curve = (() => {
  const H = 210, L = 38, R = 12, T = 12, B = 26;
  const PRESETS = {
    liquid: { quiet: [[28, 25], [34, 35], [38, 55], [42, 100]], balanced: [[26, 30], [32, 45], [36, 70], [40, 100]], perf: [[25, 45], [30, 60], [34, 85], [38, 100]] },
    chip:   { quiet: [[40, 25], [60, 35], [75, 60], [85, 100]], balanced: [[35, 30], [55, 45], [70, 75], [80, 100]], perf: [[30, 45], [50, 60], [65, 90], [75, 100]] },
  };

  const curves = () => S.cfg.curves || {};
  const keyOf = (d, c) => `${d.id}::${c.id}`;
  const eligible = (c) => c && c.type === "range" && c.unit === "%";
  const active = (d, c) => { const cv = curves()[keyOf(d, c)]; return cv && cv.enabled !== false ? cv : null; };
  const live = (d, c) => (S.state.curves || {})[keyOf(d, c)] || null;

  /* sensores de temperatura que pueden guiar una curva */
  function sources() {
    const out = [];
    for (const d of S.state.devices || []) {
      if (devCfg(d.id).hidden) continue;
      for (const s of d.sensors) if (s.kind === "temp" && !s.idle && typeof s.value === "number" && !senCfg(d.id, s.key).hidden)
        out.push({ id: `${d.id}/${s.key}`, label: `${devLabel(d)} · ${senLabel(d, s)}`, liquid: s.key === "liquid" || ["pump", "aio"].includes(devKind(d)), value: s.value });
    }
    return out;
  }
  function defaultSource(list) {
    return (list.find((s) => s.liquid) || list.find((s) => /^system:cpu\//.test(s.id)) || list.find((s) => /cpu|tctl|package/i.test(s.label)) || list[0])?.id;
  }
  const family = (src) => (sources().find((s) => s.id === src)?.liquid ? "liquid" : "chip");
  const tempRange = (fam) => (fam === "liquid" ? [20, 60] : [20, 100]);
  const srcValue = (src) => { const [dev, ...k] = src.split("/"); const d = devById(dev); return d?.sensors.find((s) => s.key === k.join("/"))?.value; };

  /* resumen corto para la fila del ventilador */
  function badge(d, c) {
    const cv = active(d, c); if (!cv) return "";
    const st = live(d, c);
    if (st?.failsafe) return `<span class="curve-badge crit">${icon("warn", 12)} ${esc(t("curve_failsafe"))}</span>`;
    if (st?.error) return `<span class="curve-badge warn" title="${esc(st.error)}">${icon("warn", 12)} ${esc(t("curve_error"))}</span>`;
    const tv = st?.temp, tg = st?.target;
    return `<span class="curve-badge">${icon("chart", 12)} ${esc(t("curve"))}${tv != null && tg != null ? ` · ${FMT.value(tv, "°C")} → ${FMT.value(tg, "%")}` : ""}</span>`;
  }

  /* editor; devuelve {el, update} */
  function editor(d, c, onDone) {
    const key = keyOf(d, c), saved = curves()[key];
    const list = sources();
    let src = saved?.source && list.some((s) => s.id === saved.source) ? saved.source : defaultSource(list);
    let fam = family(src);
    let pts = (saved?.points || PRESETS[fam].balanced).map((p) => [...p]);
    let hyst = saved?.hyst ?? 3, drag = -1, W = 320;
    const el = document.createElement("div");
    el.className = "curve-ed";
    if (!list.length) { el.innerHTML = `<div class="group-foot">${esc(t("curve_no_src"))}</div>`; return { el, update() {} }; }
    el.innerHTML = `
      <div class="ce-row"><span class="l">${esc(t("curve_src"))}</span><select data-src>${list.map((s) => `<option value="${esc(s.id)}" ${s.id === src ? "selected" : ""}>${esc(s.label)}</option>`).join("")}</select></div>
      <div class="seg" data-presets>${["quiet", "balanced", "perf"].map((p) => `<button type="button" data-p="${p}" aria-pressed="false">${esc(t("curve_" + p))}</button>`).join("")}</div>
      <svg class="ce-plot" role="img" aria-label="${esc(t("curve"))}"></svg>
      <div class="ce-hint">${esc(t("curve_hint"))}</div>
      <div class="ce-row"><span class="l">${esc(t("curve_hyst"))}</span><span><input type="number" min="0" max="15" step="1" value="${hyst}" data-hyst class="num-in"> °C</span></div>
      <div class="ce-btns">${saved ? `<button class="small-btn danger" data-del>${esc(t("curve_remove"))}</button>` : ""}<span style="flex:1"></span>
        <button class="small-btn" data-cancel>${esc(t("cancel"))}</button><button class="small-btn filled" data-save>${esc(t(active(d, c) ? "save" : "curve_enable"))}</button></div>
      <div class="group-foot" style="margin:6px 0 0">${esc(t("curve_safety"))}</div>`;
    const svg = el.querySelector("svg");
    const xr = () => tempRange(fam);
    const X = (tp) => L + ((tp - xr()[0]) / (xr()[1] - xr()[0])) * (W - L - R);
    const Y = (p) => T + (1 - p / 100) * (H - T - B);
    const fromX = (x) => xr()[0] + ((x - L) / (W - L - R)) * (xr()[1] - xr()[0]);
    const fromY = (y) => (1 - (y - T) / (H - T - B)) * 100;

    function draw() {
      W = Math.max(240, Math.round(svg.clientWidth || 320));
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      const [a, b] = xr(), step = fam === "liquid" ? 10 : 20;
      let g = "";
      for (let v = a; v <= b; v += step) g += `<line class="grid" x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${H - B}"/><text class="ax" x="${X(v)}" y="${H - 8}" text-anchor="middle">${v}°</text>`;
      for (const p of [0, 50, 100]) g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(p)}" y2="${Y(p)}"/><text class="ax" x="${L - 6}" y="${Y(p) + 4}" text-anchor="end">${p}%</text>`;
      const sorted = pts.map((p, i) => [...p, i]);
      const line = [[a, pts[0][1]], ...pts, [b, pts[pts.length - 1][1]]].map((p) => `${X(Math.max(a, Math.min(b, p[0])))},${Y(p[1])}`).join(" ");
      const area = `${X(a)},${Y(0)} ${line} ${X(b)},${Y(0)}`;
      const now = srcValue(src), out = now != null ? Math.round(interp(now)) : null;
      const cur = now != null && now >= a && now <= b ? `<line class="now" x1="${X(now)}" x2="${X(now)}" y1="${T}" y2="${H - B}"/><circle class="now-dot" cx="${X(now)}" cy="${Y(out)}" r="5"/>
        <text class="now-l" x="${W - R - 6}" y="${H - B - 8}" text-anchor="end">${FMT.value(now, "°C")} → ${out}%</text>` : "";
      svg.innerHTML = `${g}<polygon class="area" points="${area}"/><polyline class="ln" points="${line}"/>${cur}
        ${sorted.map(([tp, p, i]) => `<g data-i="${i}" class="pt${i === drag ? " on" : ""}"><circle class="hit" cx="${X(tp)}" cy="${Y(p)}" r="14"/><circle class="dot" cx="${X(tp)}" cy="${Y(p)}" r="6"/><title>${tp} °C → ${p}%</title></g>`).join("")}`;
      el.querySelectorAll("[data-p]").forEach((btn) => btn.setAttribute("aria-pressed", String(JSON.stringify(PRESETS[fam][btn.dataset.p]) === JSON.stringify(pts))));
    }
    function interp(v) {
      if (v <= pts[0][0]) return pts[0][1];
      for (let i = 1; i < pts.length; i++) if (v <= pts[i][0]) { const [t0, p0] = pts[i - 1], [t1, p1] = pts[i]; return p0 + ((p1 - p0) * (v - t0)) / (t1 - t0 || 1); }
      return pts[pts.length - 1][1];
    }
    const svgPt = (e) => { const r = svg.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
    svg.addEventListener("pointerdown", (e) => {
      const g = e.target.closest("[data-i]"); if (!g) return;
      drag = +g.dataset.i; svg.setPointerCapture(e.pointerId); e.preventDefault(); draw();
    });
    svg.addEventListener("pointermove", (e) => {
      if (drag < 0) return;
      const [x, y] = svgPt(e), lo = drag > 0 ? pts[drag - 1][0] + 1 : xr()[0], hi = drag < pts.length - 1 ? pts[drag + 1][0] - 1 : xr()[1];
      pts[drag] = [Math.round(Math.max(lo, Math.min(hi, fromX(x)))), Math.round(Math.max(0, Math.min(100, fromY(y))))];
      draw();
    });
    const end = () => { if (drag >= 0) { drag = -1; draw(); } };
    svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end); svg.addEventListener("lostpointercapture", end);
    svg.addEventListener("dblclick", (e) => {
      const g = e.target.closest("[data-i]");
      if (g) { if (pts.length > 2) pts.splice(+g.dataset.i, 1); }
      else if (pts.length < 8) {
        const [x, y] = svgPt(e), tp = Math.round(fromX(x));
        if (tp > xr()[0] && tp < xr()[1] && !pts.some((p) => p[0] === tp)) { pts.push([tp, Math.round(Math.max(0, Math.min(100, fromY(y))))]); pts.sort((a, b) => a[0] - b[0]); }
      }
      draw();
    });
    el.querySelector("[data-src]").addEventListener("change", (e) => {
      const nf = family(e.target.value); src = e.target.value;
      if (nf !== fam) { fam = nf; pts = PRESETS[fam].balanced.map((p) => [...p]); }
      draw();
    });
    el.querySelectorAll("[data-p]").forEach((b) => b.addEventListener("click", () => { pts = PRESETS[fam][b.dataset.p].map((p) => [...p]); draw(); }));
    el.querySelector("[data-hyst]").addEventListener("change", (e) => { hyst = Math.max(0, Math.min(15, Math.round(+e.target.value || 0))); e.target.value = hyst; });
    el.querySelector("[data-cancel]").addEventListener("click", () => onDone(false));
    el.querySelector("[data-del]")?.addEventListener("click", () => store(key, null).then((ok) => ok && onDone(true)));
    el.querySelector("[data-save]").addEventListener("click", () =>
      store(key, { source: src, points: pts.map((p) => [...p]), hyst, enabled: true }).then((ok) => ok && onDone(true)));
    requestAnimationFrame(draw);
    return { el, update() { if (drag < 0) draw(); } };
  }

  /* curves se guarda entero (así se pueden borrar) */
  async function store(key, value) {
    const all = { ...curves() };
    if (value) all[key] = value; else delete all[key];
    try {
      await api("/api/config", { curves: all });
      S.cfg.curves = all;
      toast(t(value ? "curve_saved" : "curve_removed"));
      setTimeout(() => App.poll(), 400);
      return true;
    } catch (e) { toast(e.message, true); return false; }
  }

  return { eligible, active, badge, editor, store, keyOf };
})();
