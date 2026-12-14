/* Catálogo de widgets y su presentación según el tamaño (s, m, l, xl). */
"use strict";
const Widgets = (() => {
  const SZ = {
    gpu: ["s", "m", "l", "xl"], cpu: ["s", "m", "l", "xl"], pump: ["s", "m", "l", "xl"], aio: ["s", "m", "l", "xl"],
    fan: ["s", "m", "l"], memory: ["s", "m", "l"], drive: ["s", "m", "l"], network: ["s", "m", "l"], system: ["s", "m"],
    sensor: ["s", "m", "l"], board: ["s", "m", "l", "xl"], fanhub: ["s", "m", "l"], psu: ["s", "m", "l"],
  };
  const DEF = { gpu: "l", cpu: "m", pump: "m", aio: "l", fan: "s", memory: "s", drive: "m", network: "s", system: "s", sensor: "s", board: "m", fanhub: "s", psu: "s" };

  const head = (ic, title, tint, extra = "") =>
    `<div class="w-head" style="--tint:${tint}">${icon(ic, 17)}<span class="t">${esc(title)}</span>${extra}</div>`;

  function ring(pct, label, size = 100, stroke = 9) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct || 0));
    return `<div class="ring" style="width:100%;height:100%">
      <svg viewBox="0 0 ${size} ${size}"><circle class="track" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="${stroke}"/>
      <circle class="val" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p / 100)}"/></svg>
      <div class="lbl">${label}</div></div>`;
  }
  function setRing(el, pct) {
    const v = el && el.querySelector(".val"); if (!v) return;
    const c = parseFloat(v.getAttribute("stroke-dasharray"));
    v.setAttribute("stroke-dashoffset", c * (1 - Math.max(0, Math.min(100, pct || 0)) / 100));
  }
  const pctOf = (s) => (!s ? null : s.unit === "%" ? s.value : s.max ? (100 * s.value) / s.max : null);
  const lvlCls = (devId, s) => { const l = s ? level(devId, s) : ""; return l ? ` lvl-${l}` : ""; };
  const lvlIco = (devId, s) => (s && level(devId, s) ? `<span class="badge-lvl">${icon("warn", 14)}</span>` : "");

  function mrow(d, s) {
    const lv = level(d.id, s);
    const extra = s.max && s.unit !== "%" && s.unit !== "MHz" ? `<span class="muted"> / ${FMT.value(s.max, s.unit)}</span>` : "";
    return `<div class="mrow"><span class="l">${esc(senLabel(d, s))}</span><span class="v${lv ? " lvl-" + lv : ""}">${lv ? icon("warn", 13).replace("<svg", '<svg style="display:inline;vertical-align:-2px;margin-right:3px"') : ""}${FMT.value(s.value, s.unit)}${extra}</span></div>`;
  }

  /* barras verticales por núcleo físico; con threads=true, una barrita por hilo */
  function coresHTML(d, threads) {
    const cores = d.extra?.cores || [];
    const col = (u) => (u >= 90 ? "var(--red)" : u >= 70 ? "var(--orange)" : "var(--blue)");
    return `<div class="cores" style="--n:${cores.length}">${cores.map((c) => {
      const bars = threads && c.threads.length > 1
        ? c.threads.map((th) => `<i style="--u:${th.util ?? 0}%;--c:${col(th.util ?? 0)}"></i>`).join("")
        : `<i style="--u:${c.util ?? 0}%;--c:${col(c.util ?? 0)}"></i>`;
      return `<div class="core" title="${esc(t("core_n", c.id))} · ${FMT.value(c.util ?? 0, "%")}${c.freq ? " · " + FMT.value(c.freq, "MHz") : ""}"><span class="cv num">${c.util != null ? Math.round(c.util) : "–"}</span><div class="cb">${bars}</div><span class="cl">${c.id}</span></div>`;
    }).join("")}</div>`;
  }

  /* ------------------------------------------------------------ dispositivos */
  class DeviceWidget {
    constructor(desc) { this.desc = desc; }
    mount(el, size) {
      this.el = el; this.size = size;
      const d = this.desc.dev(); if (!d) return;
      const kind = devKind(d), tint = tintOf(kind);
      const wide = kind === "gpu" && (d.provider === "nvidia" || (d.extra?.fans || []).length);
      const ringMode = size === "s" && ["gpu", "memory", "drive"].includes(kind) && heroOf(d)[0]?.unit === "%";
      const art = ringMode ? `<div class="art ring-host" style="--tint:${tint}">${ring(0, "")}</div>` : `<div class="art${wide && size !== "s" ? " wide" : ""}">${Draw.art(d, kind)}</div>`;
      el.style.setProperty("--tint", tint);
      const hasCores = kind === "cpu" && (d.extra?.cores || []).length > 1 && size !== "s";
      this.cores = hasCores && S.cfg.ui.cpu_view === "cores";
      const right = size === "s" ? "" : hasCores
        ? `<div class="seg mini-seg" data-view>${[["total", t("v_total")], ["cores", t("v_cores")]].map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${(this.cores ? "cores" : "total") === v}">${esc(l)}</button>`).join("")}</div>`
        : `<span class="k">${esc(t("k_" + kind))}</span>`;
      const hd = head(KIND_ICON[kind] || "gauge", devLabel(d), tint, right);
      let body;
      if (size === "s") body = `<div class="w-body lay-s">${art}<div class="hero" data-hero></div><div class="sub" data-sub></div></div>`;
      else if (size === "m" && this.cores) body = `<div class="w-body lay-mc"><div class="mc-top"><div class="hero" data-hero></div><div class="sub" data-sub></div></div><div data-rows></div></div>`;
      else if (size === "m") body = `<div class="w-body lay-m">${art}<div class="side"><div class="hero" data-hero></div><div class="sub" data-sub></div><div data-rows></div></div></div>`;
      else {
        const left = `<div class="top-row">${art}<div><div class="hero" data-hero></div><div class="sub" data-sub></div></div></div><div class="rows" data-rows></div><div data-ctl></div>`;
        body = size === "l" ? `<div class="w-body lay-l">${left}</div>`
          : `<div class="w-body lay-xl"><div class="col lay-l">${left}</div><div class="chart-slot"><div class="chart-host"></div></div></div>`;
      }
      el.innerHTML = hd + body;
      this.ringMode = ringMode;
      el.querySelectorAll("[data-view] button").forEach((b) => b.addEventListener("click", (e) => {
        e.stopPropagation(); if (S.editing) return;
        saveConfig({ ui: { cpu_view: b.dataset.v } });
        this.destroy(); this.mount(el, size);
      }));
      if (size === "xl") {
        const cd = deviceChartDefs(d)[0];
        if (cd) { this.cdef = cd; this.chart = new Charts.LineChart(el.querySelector(".chart-host"), { unit: cd.unit, max: cd.max, legend: true }); }
      }
      if (size === "l" || size === "xl") this.mountControls(d);
      this.update();
    }
    mountControls(d) {
      const box = this.el.querySelector("[data-ctl]"); if (!box || !S.cfg.ui.controls) return;
      const sel = d.controls.filter((c) => c.type === "select" && (c.options || []).length && c.options.length <= 4);
      box.innerHTML = sel.map((c) => `<div class="ctl" data-c="${esc(c.id)}"><div class="seg" role="group">${c.options.map((o) => `<button type="button" data-v="${esc(o)}" aria-pressed="${o === c.value}">${esc(o)}</button>`).join("")}</div></div>`).join("");
      box.querySelectorAll("button").forEach((b) => b.addEventListener("click", (e) => {
        e.stopPropagation(); if (S.editing) return;
        const cid = b.closest("[data-c]").dataset.c;
        b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        S.dirty.set(`${d.id}::${cid}`, Date.now());
        act(d.id, cid, b.dataset.v);
      }));
    }
    update() {
      const d = this.desc.dev(); if (!d || !this.el) return;
      const [a, b] = heroOf(d);
      const el = this.el;
      const hero = el.querySelector("[data-hero]"), sub = el.querySelector("[data-sub]");
      if (this.ringMode) {
        const p = pctOf(a);
        setRing(el.querySelector(".ring-host"), p);
        el.querySelector(".ring .lbl").innerHTML = `<span style="font-size:15px">${p != null ? Math.round(p) + "%" : ""}</span>`;
      }
      const ambiguous = ["sensor", "drive", "board", "fanhub", "psu"].includes(devKind(d));
      if (hero) {
        hero.innerHTML = a ? lvlIco(d.id, a) + FMT.hero(a.value, a.unit) : "–";
        const len = a ? hero.textContent.length : 0;
        hero.className = "hero" + lvlCls(d.id, a) + (len > 8 ? " xlong" : len > 6 ? " long" : "");
      }
      if (sub) {
        sub.innerHTML = b && !ambiguous ? `${esc(senLabel(d, b))} <b class="${lvlCls(d.id, b)}">${FMT.value(b.value, b.unit)}</b>`
          : a ? esc(senLabel(d, a)) : "";
      }
      const rowsEl = el.querySelector("[data-rows]");
      if (rowsEl && this.cores) {
        rowsEl.innerHTML = coresHTML(d, this.size !== "m");
        rowsEl.classList.add("cores-host");
      } else if (rowsEl) {
        const rows = rowSensors(d).filter((s) => s !== a && (ambiguous || s !== b));
        const max = this.size === "m" ? 2 : Math.max(2, Math.floor((el.clientHeight - 210) / 31));
        rowsEl.innerHTML = rows.slice(0, max).map((s) => mrow(d, s)).join("");
      }
      const art = el.querySelector(".art:not(.ring-host)");
      if (art) Draw.update(art, d, sensorMap(d), (k, kind) => thresholds(d.id, k, kind));
      // controles: no pisar lo que el usuario acaba de tocar
      el.querySelectorAll("[data-c]").forEach((box) => {
        const c = d.controls.find((x) => x.id === box.dataset.c); if (!c) return;
        const t0 = S.dirty.get(`${d.id}::${c.id}`); if (t0 && Date.now() - t0 < 8000) return;
        box.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.v === c.value)));
      });
      if (this.chart && S.hist) { const cd = deviceChartDefs(d).find((x) => x.unit === this.cdef.unit) || this.cdef; this.chart.setData(seriesFor(cd), S.hist.start, S.hist.end); }
    }
    destroy() { this.chart?.destroy(); }
  }

  /* ------------------------------------------------------------ gráficas */
  class ChartWidget {
    constructor(desc) { this.desc = desc; }
    def() { return chartDefs().find((x) => x.id === this.desc.chartId); }
    mount(el, size) {
      this.el = el; this.size = size;
      const def = this.def(); if (!def) return;
      const tint = `var(${def.tint})`;
      el.style.setProperty("--tint", tint);
      if (size === "s") {
        el.innerHTML = head(def.icon, def.title, tint) + `<div class="w-body" style="flex-direction:column;justify-content:flex-end;gap:4px"><div class="hero" data-hero style="font-size:28px"></div><div class="sub" data-sub></div><div class="chart-host" style="height:46%;flex:none"></div></div>`;
        this.chart = new Charts.LineChart(el.querySelector(".chart-host"), { unit: def.unit, spark: true });
      } else {
        el.innerHTML = head(def.icon, def.title, tint, `<span class="k" data-now></span>`) + `<div class="chart-host"></div>`;
        this.chart = new Charts.LineChart(el.querySelector(".chart-host"), { unit: def.unit, max: def.max, legend: size !== "m" || def.series.length <= 4 });
      }
      this.update();
    }
    update() {
      const def = this.def(); if (!def || !this.chart || !S.hist) return;
      const ser = seriesFor(def);
      if (this.size === "s") {
        const first = ser.find((s) => s.data.length && !s.dashed);
        this.chart.setData(first ? [first] : [], S.hist.start, S.hist.end);
        const last = first ? first.data[first.data.length - 1][1] : null;
        this.el.querySelector("[data-hero]").innerHTML = last != null ? FMT.hero(last, def.unit) : "–";
        this.el.querySelector("[data-sub]").textContent = first ? first.label : "";
      } else {
        this.chart.unit = def.unit;
        this.chart.setData(ser, S.hist.start, S.hist.end);
      }
    }
    destroy() { this.chart?.destroy(); }
  }

  /* ------------------------------------------------------------ IA (Ollama) */
  const llmDev = () => (S.state.devices || []).find((d) => d.kind === "llm");
  const gpuDev = () => (S.state.devices || []).find((d) => d.provider === "nvidia") || (S.state.devices || []).find((d) => devKind(d) === "gpu");
  function rel(iso) {
    if (!iso) return "";
    const d = new Date(iso); if (d.getFullYear() > 2200) return t("never");
    const ms = d - Date.now(); return ms > 0 ? t("expires_in", FMT.seconds(ms / 1000)) : "";
  }
  function modelLine(m, withBtn) {
    const g = m.size ? (100 * m.vram) / m.size : 0;
    return `<div class="model-line"><div class="top"><span class="n">${esc(m.name)}</span><span class="muted num" style="font-size:13px;white-space:nowrap">${FMT.bytes(m.size)} · ${FMT.num(g, 0)}% ${t("on_gpu")}</span></div>
      <div class="split" title="${FMT.bytes(m.vram)} VRAM · ${FMT.bytes(m.size - m.vram)} RAM"><i class="a" style="width:${g}%"></i><i class="b" style="width:${100 - g}%"></i></div>
      <div class="top"><span class="muted" style="font-size:12.5px">${esc([m.params, m.quant, m.ctx ? `${FMT.num(m.ctx, 0)} ${t("ctx")}` : ""].filter(Boolean).join(" · "))}</span>
      ${withBtn ? `<button class="small-btn danger" data-unload="${esc(m.name)}">${t("unload")}</button>` : `<span class="muted" style="font-size:12.5px">${esc(rel(m.expires))}</span>`}</div></div>`;
  }
  function bindLLM(el, d) {
    el.querySelectorAll("[data-unload]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); if (!S.editing) act(d.id, "unload", { model: b.dataset.unload }, b); }));
    el.querySelectorAll("[data-load]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); if (!S.editing) { b.textContent = "…"; act(d.id, "load", { model: b.dataset.load }, b); } }));
  }

  class AIWidget {
    constructor(desc) { this.desc = desc; }
    mount(el, size) {
      this.el = el; this.size = size; this.sig = null;
      const tint = "var(--pink)"; el.style.setProperty("--tint", tint);
      el.innerHTML = head(this.desc.icon, this.desc.title(), tint, size === "s" ? "" : `<span class="k" data-k></span>`) + `<div class="w-body" data-b style="flex-direction:column"></div>`;
      if (this.desc.type === "ai:gpu" && size === "l") this.spark = true;
      this.update();
    }
    update() {
      const d = llmDev(), x = d?.extra; const b = this.el.querySelector("[data-b]"), k = this.el.querySelector("[data-k]");
      const size = this.size; let html = "";
      if (this.desc.type === "ai:status") {
        const up = !!x?.up;
        const dot = `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:var(${up ? "--green" : "--red"});margin-right:8px;vertical-align:4px"></span>`;
        const st = `<div class="hero" style="font-size:${size === "s" ? 22 : 28}px">${dot}${up ? t("ai_running") : t("ai_down")}</div>`;
        if (size === "s") html = `<div style="margin-top:auto">${st}<div class="sub">${esc(d?.info?.version ? "v" + d.info.version : "")}</div><div class="sub">${t("loaded_n", x?.loaded.length ?? 0)}</div></div>`;
        else {
          const mini = [[t("ai_version"), d?.info?.version || "–"], [t("s_loaded"), x?.loaded.length ?? 0], [t("s_installed"), x?.installed.length ?? 0], [t("s_disk"), FMT.bytes((x?.installed || []).reduce((a, m) => a + m.size, 0))]];
          html = `<div style="margin:auto 0">${st}<div class="sub" style="margin-top:4px">${t("ai_service")}: <b>${esc(x?.service || "–")}</b></div></div>
            <div style="display:grid;grid-template-columns:repeat(${size === "m" ? 4 : 2},1fr);gap:10px;margin-top:10px">${mini.map(([l, v]) => `<div class="mini"><span class="l">${esc(l)}</span><span class="v">${esc(v)}</span></div>`).join("")}</div>
            ${size === "l" ? `<div style="margin-top:10px;overflow:hidden">${(x?.loaded || []).map((m) => modelLine(m, false)).join("") || `<div class="sub">${t("none_loaded")}</div>`}</div>` : ""}`;
        }
        if (k) k.textContent = "";
      } else if (this.desc.type === "ai:loaded") {
        const list = x?.loaded || [];
        if (k) k.textContent = t("loaded_n", list.length);
        const max = size === "m" ? 1 : size === "l" ? 3 : 4;
        html = list.length ? `<div style="overflow:hidden">${list.slice(0, max).map((m) => modelLine(m, size !== "m" && S.cfg.ui.controls)).join("")}</div>`
          : `<div style="margin:auto;text-align:center" class="sub">${t("none_loaded")}</div>`;
        if (list.length) html = `<div class="legend" style="margin:6px 0 2px"><span><i style="background:var(--s1)"></i> ${t("vram_part")}</span><span><i style="background:var(--s2)"></i> ${t("ram_part")}</span></div>` + html;
      } else if (this.desc.type === "ai:installed") {
        const list = x?.installed || []; const loaded = new Set((x?.loaded || []).map((m) => m.name));
        if (k) k.textContent = t("installed_n", list.length);
        const max = size === "m" ? 2 : size === "l" ? 6 : 6;
        html = `<div style="overflow:hidden;margin-top:6px">${list.slice(0, max).map((m) => `<div class="mrow" style="align-items:center"><span class="l" style="color:var(--label)">${loaded.has(m.name) ? `<span style="color:var(--green)">●</span> ` : ""}<b style="font-weight:600">${esc(m.name)}</b> <span class="muted">${esc([m.params, m.quant].filter(Boolean).join(" · "))}</span></span>
          <span class="v" style="display:flex;gap:8px;align-items:center">${FMT.bytes(m.size)}${size !== "m" && S.cfg.ui.controls && !loaded.has(m.name) ? `<button class="small-btn" data-load="${esc(m.name)}">${t("load")}</button>` : ""}</span></div>`).join("")}</div>`;
      } else if (this.desc.type === "ai:gpu") {
        const g = gpuDev();
        if (!g) { b.innerHTML = ""; return; }
        const m = sensorMap(g); const v = m.vram, u = m.util, tp = m.temp, pw = m.power;
        const vp = pctOf(v);
        if (k) k.textContent = devLabel(g);
        const ringH = `<div style="width:${size === "s" ? "58%" : "112px"};aspect-ratio:1;${size === "s" ? "position:absolute;top:-6px;right:-6px" : "flex:none"};--tint:var(--green)">${ring(vp, `<span style="font-size:${size === "s" ? 13 : 16}px">${vp != null ? Math.round(vp) + "%" : ""}<br><span class="muted" style="font-size:11px;font-weight:500">VRAM</span></span>`)}</div>`;
        if (size === "s") html = `${ringH}<div style="margin-top:auto"><div class="hero" style="font-size:28px">${u ? FMT.hero(u.value, "%") : "–"}</div><div class="sub">${t("s_util")} · ${tp ? FMT.value(tp.value, "C") : ""}</div></div>`;
        else html = `<div style="display:flex;gap:16px;align-items:center;margin:auto 0;width:100%">${ringH}<div style="flex:1;min-width:0">${[v, u, tp, pw].filter(Boolean).map((s) => mrow(g, s)).join("")}</div></div>${size === "l" ? `<div class="chart-host" style="flex:1;min-height:60px;margin-top:8px"></div>` : ""}`;
      }
      const sig = html;
      if (sig !== this.sig) {
        this.sig = sig; this.chart?.destroy(); this.chart = null;
        b.innerHTML = html; if (d) bindLLM(b, d);
        if (this.spark && b.querySelector(".chart-host")) this.chart = new Charts.LineChart(b.querySelector(".chart-host"), { unit: "%", spark: true });
      }
      if (this.chart && S.hist) { const g = gpuDev(); if (g) this.chart.setData([{ id: "u", label: "util", color: "--green", data: (S.hist.series[`${g.id}/util`] || []) }], S.hist.start, S.hist.end); }
    }
    destroy() { this.chart?.destroy(); }
  }

  /* ------------------------------------------------------------ catálogo */
  function minorDevice() {
    const minor = (S.state.devices || []).filter((d) => devKind(d) === "sensor" && !devCfg(d.id).kind && !devCfg(d.id).hidden && d.sensors.length <= 2 && !d.controls.length && d.provider === "hwmon");
    if (minor.length < 2) return null;
    const sensors = [];
    minor.forEach((d) => d.sensors.forEach((s) => { if (!senCfg(d.id, s.key).hidden && !s.hidden_card) sensors.push({ ...s, key: `${d.id}/${s.key}`, label: `${devLabel(d)}${d.sensors.length > 1 ? " · " + senLabel(d, s) : ""}` }); }));
    sensors.sort((a, b) => (b.kind === "temp") - (a.kind === "temp") || b.value - a.value);
    return { dev: { id: "_minor", kind: "sensor", name: t("other_sensors"), provider: "hwmon", info: {}, sensors, controls: [], extra: {} }, members: minor.map((d) => d.id) };
  }

  function catalog(tab) {
    const out = [];
    if (tab === "hardware") {
      const mi = minorDevice();
      const skip = new Set(mi ? mi.members : []);
      (S.state.devices || []).forEach((d) => {
        if (d.kind === "llm" || devCfg(d.id).hidden || skip.has(d.id)) return;
        const kind = devKind(d);
        out.push({ id: `dev:${d.id}`, tab, kind, title: () => devLabel(devById(d.id) || d), icon: KIND_ICON[kind] || "gauge",
          sizes: SZ[kind] || ["s", "m", "l"], def: DEF[kind] || "s", dev: () => devById(d.id), devId: d.id, make() { return new DeviceWidget(this); } });
      });
      if (mi) out.push({ id: "dev:_minor", tab, kind: "sensor", title: () => t("other_sensors"), icon: "thermo", sizes: ["m", "l"], def: "m",
        dev: () => minorDevice()?.dev, devId: "_minor", make() { return new DeviceWidget(this); } });
    }
    if (tab === "hardware" && Cooling.available()) {
      out.unshift({ id: "cooling", tab, kind: "cooling", title: () => t("k_cooling"), icon: Cooling.model().mode === "liquid" ? "drop" : "fan",
        sizes: ["s", "m", "l", "xl"], def: "l", make() { return new Cooling.CoolingWidget(this); } });
    }
    if (tab === "ai" && (S.state.devices || []).some((d) => d.kind === "llm")) {
      [["ai:status", "w_ai_status", "llm", ["s", "m", "l"], "m"], ["ai:loaded", "w_ai_loaded", "layers", ["m", "l", "xl"], "l"],
       ["ai:installed", "w_ai_installed", "stack", ["m", "l", "xl"], "l"], ["ai:gpu", "w_ai_gpu", "gpu", ["s", "m", "l"], "m"]].forEach(([id, tk, ic, sizes, def]) => {
        if (id === "ai:gpu" && !gpuDev()) return;
        out.push({ id, tab, type: id, kind: "llm", title: () => t(tk), icon: ic, sizes, def, devId: llmDev()?.id, make() { return new AIWidget(this); } });
      });
    }
    chartDefs().filter((c) => c.tab === tab).forEach((c) => {
      out.push({ id: `chart:${c.id}`, tab, kind: "chart", chartId: c.id, title: () => (chartDefs().find((x) => x.id === c.id) || c).title, icon: c.icon,
        sizes: ["s", "m", "l", "xl"], def: c.id === "temps" ? "l" : "m", make() { return new ChartWidget(this); } });
    });
    return out;
  }

  /* disposiciones iniciales */
  function preset(tab, name, cat, include = () => true) {
    const items = [];
    const add = (id, size) => { const w = cat.find((x) => x.id === id); if (w && include(w) && !items.some((i) => i.id === id)) items.push({ id, size: w.sizes.includes(size) ? size : w.def }); };
    const cov = tab === "hardware" && cat.some((w) => w.id === "cooling") ? Cooling.covered() : new Set();
    const byKind = (k) => cat.filter((w) => w.kind === k && !cov.has(w.devId));
    if (tab === "hardware") {
      const gpus = byKind("gpu"), big = gpus.filter((w) => { const d = w.dev(); return d && (d.provider === "nvidia" || (d.extra?.fans || []).length); });
      if (name === "minimal") {
        big.forEach((w) => add(w.id, "m"));
        add("cooling", "m");
        [...byKind("pump"), ...byKind("aio")].forEach((w) => add(w.id, "s"));
        byKind("cpu").forEach((w) => add(w.id, "s"));
        add("chart:temps", "m");
      } else {
        big.forEach((w) => add(w.id, "l"));
        add("cooling", "l");
        [...byKind("pump"), ...byKind("aio")].forEach((w) => add(w.id, "m"));
        byKind("fan").forEach((w) => add(w.id, "s"));
        byKind("cpu").forEach((w) => add(w.id, name === "full" ? "m" : "s"));
        byKind("memory").forEach((w) => add(w.id, "s"));
        add("chart:temps", "l");
        if (name === "full") {
          ["board", "fanhub", "drive", "network", "system", "psu"].forEach((k) => byKind(k).forEach((w) => add(w.id, w.def)));
          gpus.filter((w) => !big.includes(w)).forEach((w) => add(w.id, "s"));
          byKind("sensor").forEach((w) => add(w.id, w.def));
          cat.filter((w) => w.kind === "chart").forEach((w) => add(w.id, "m"));
        } else {
          byKind("network").forEach((w) => add(w.id, "s"));
          byKind("drive").forEach((w) => add(w.id, "s"));
          ["chart:fans_rpm", "chart:power"].forEach((id) => add(id, "m"));
          cat.filter((w) => w.id.startsWith("chart:gpu_util")).forEach((w) => add(w.id, "m"));
        }
      }
    } else {
      if (name === "minimal") { add("ai:status", "s"); add("ai:gpu", "s"); add("ai:loaded", "m"); }
      else {
        add("ai:status", "m"); add("ai:gpu", "m"); add("ai:loaded", "l"); add("ai:installed", "l");
        if (name === "full") { add("chart:model_mem", "l"); add("chart:ai_gpu_util", "m"); add("chart:activity", "m"); }
        else add("chart:model_mem", "m");
      }
    }
    return items;
  }

  return { catalog, preset, ring, coresHTML };
})();
