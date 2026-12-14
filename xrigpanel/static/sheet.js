/* Hojas modales (estilo iOS) con pila de navegación, detalle de widget y galería. */
"use strict";
const Sheets = (() => {
  let cur = null;

  /* view = { title, render(body, ctl), update?(), destroy?(), right?: {label, bold, onClick} } */
  function open(view, { wide = false } = {}) {
    close(true);
    const scrim = document.createElement("div"); scrim.className = "scrim";
    const el = document.createElement("section"); el.className = "sheet" + (wide ? " wide" : "");
    el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
    el.innerHTML = `<header class="sheet-head"><div class="l"></div><h2></h2><div class="r"></div></header><div class="sheet-body"></div>`;
    document.body.append(scrim, el);
    cur = { el, scrim, stack: [] };
    scrim.addEventListener("click", () => close());
    requestAnimationFrame(() => { scrim.classList.add("open"); el.classList.add("open"); });
    push(view);
    return ctl;
  }
  function show(back = false) {
    const v = cur.stack[cur.stack.length - 1], prev = cur.stack[cur.stack.length - 2];
    const body = cur.el.querySelector(".sheet-body");
    cur.el.querySelector("h2").textContent = v.title;
    const l = cur.el.querySelector(".sheet-head .l"), r = cur.el.querySelector(".sheet-head .r");
    l.innerHTML = prev ? `<button class="text-btn">${icon("chevronL", 20)}<span>${esc(prev.title)}</span></button>` : "";
    if (prev) l.firstChild.onclick = pop;
    const right = v.right || { label: t("done"), bold: true, onClick: () => close() };
    r.innerHTML = `<button class="text-btn${right.bold ? " bold" : ""}">${esc(right.label)}</button>`;
    r.firstChild.onclick = right.onClick;
    body.innerHTML = ""; body.scrollTop = 0;
    const wrap = document.createElement("div"); wrap.className = "view" + (back ? " back" : "");
    body.appendChild(wrap);
    v.render(wrap, ctl);
  }
  function push(view) { cur.stack[cur.stack.length - 1]?.destroy?.(); cur.stack.push(view); show(); }
  function pop() { const v = cur.stack.pop(); v.destroy?.(); show(true); }
  function close(instant = false) {
    if (!cur) return;
    const c = cur; cur = null;
    c.stack.forEach((v) => v.destroy?.());
    $("#tooltip").hidden = true;
    if (instant) { c.el.remove(); c.scrim.remove(); return; }
    c.el.classList.remove("open"); c.scrim.classList.remove("open");
    setTimeout(() => { c.el.remove(); c.scrim.remove(); }, 380);
  }
  function update() { if (cur) cur.stack[cur.stack.length - 1]?.update?.(); }
  function refresh() { if (cur) show(); }
  const ctl = { push, pop, close, refresh };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && cur) close(); });

  /* ---------------------------------------------------------------- piezas de lista */
  const group = (title, rows, foot = "") =>
    `${title ? `<div class="group-title">${esc(title)}</div>` : ""}<div class="group">${rows}</div>${foot ? `<div class="group-foot">${foot}</div>` : ""}`;
  const row = (label, value = "", { desc = "", nav = false, cls = "", attrs = "", ic = null, tint = "--blue" } = {}) =>
    `<div class="row${nav ? " nav" : ""}${ic ? " has-icon" : ""} ${cls}" ${attrs}>${ic ? `<span class="row-icon" style="background:var(${tint})">${icon(ic, 18)}</span>` : ""}<div class="rl"><div class="t">${label}</div>${desc ? `<div class="d">${desc}</div>` : ""}</div><div class="rv">${value}${nav ? icon("chevronR", 16, "chev") : ""}</div></div>`;
  const sw = (attrs, on, dis = false) => `<label class="switch"><input type="checkbox" ${attrs} ${on ? "checked" : ""} ${dis ? "disabled" : ""}><span></span></label>`;

  /* ---------------------------------------------------------------- controles */
  function controlHTML(d, c) {
    const dis = c.root && !S.state.helper;
    const lab = esc(t("c_" + c.label, c.label_arg));
    if (c.type === "range") {
      const v = c.value ?? c.min, p = ((v - c.min) / (c.max - c.min)) * 100, cv = Curve.active(d, c);
      return `<div class="row stack" data-ctrl="${esc(c.id)}"><div class="ctl">
        <div class="ctl-head"><span class="l">${lab}${c.default ? ` · ${t("default_")} ${FMT.value(c.default, c.unit)}` : ""} <span data-cbadge>${Curve.badge(d, c)}</span></span><span class="v" data-out>${FMT.value(+v, c.unit)}</span></div>
        <input type="range" class="slider" min="${c.min}" max="${c.max}" step="${c.step || 1}" value="${v}" style="--p:${p}%" ${dis || cv || (c.auto && c.is_auto) ? "disabled" : ""}>
        <div class="ctl-row">${c.auto && !cv ? `<span class="chk">${sw('data-auto', c.is_auto, dis)} ${t("auto")}</span>` : ""}<span style="flex:1"></span>
        ${curveBtn(d, c, dis)}${cv ? "" : `<button class="small-btn filled" data-apply ${dis ? "disabled" : ""}>${t("apply")}</button>`}</div>
        ${dis ? `<div class="group-foot" style="margin:0">${esc(t("needs_root"))}</div>` : ""}</div></div>`;
    }
    if (c.type === "select") {
      const opts = c.options || [];
      if (opts.length && opts.length <= 4) return `<div class="row stack" data-ctrl="${esc(c.id)}"><div class="ctl"><div class="ctl-head"><span class="l">${lab}</span></div>
        <div class="seg">${opts.map((o) => `<button type="button" data-v="${esc(o)}" aria-pressed="${o === c.value}">${esc(o)}</button>`).join("")}</div></div></div>`;
      return row(lab, `<select data-sel>${opts.map((o) => `<option ${o === c.value ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`, { attrs: `data-ctrl="${esc(c.id)}"` });
    }
    if (c.type === "buttons") return `<div class="row" data-ctrl="${esc(c.id)}"><div class="rl"><div class="t">${lab}</div></div><div class="rv" style="max-width:none">${(c.options || []).map((o) => `<button class="small-btn ${o === "stop" ? "danger" : ""}" data-v="${esc(o)}" ${dis ? "disabled" : ""}>${esc(t("op_" + o))}</button>`).join("")}</div></div>`;
    return "";
  }
  const curveBtn = (d, c, dis) => Curve.eligible(c) && S.state.curves !== undefined
    ? `<button class="small-btn${Curve.active(d, c) ? " filled" : ""}" data-curve ${dis ? "disabled" : ""}>${icon("chart", 13)} ${t("curve")}</button>` : "";
  function bindControls(box, d) {
    box.querySelectorAll("[data-ctrl]").forEach((el) => {
      const c = d.controls.find((x) => x.id === el.dataset.ctrl); if (!c) return;
      const key = `${d.id}::${c.id}`, touch = () => S.dirty.set(key, Date.now());
      const rng = el.querySelector("input[type=range]"), out = el.querySelector("[data-out]"), auto = el.querySelector("[data-auto]");
      if (rng) rng.addEventListener("input", () => { touch(); out.textContent = FMT.value(+rng.value, c.unit); rng.style.setProperty("--p", `${((rng.value - c.min) / (c.max - c.min)) * 100}%`); });
      if (auto) auto.addEventListener("change", () => { touch(); rng.disabled = auto.checked; });
      el.querySelector("[data-curve]")?.addEventListener("click", () => {
        if (el._ced) { el._ced.el.remove(); el._ced = null; return; }
        el._ced = Curve.editor(d, c, (changed) => { el._ced?.el.remove(); el._ced = null; if (changed) refresh(); });
        el.after(el._ced.el);
      });
      el.querySelector("[data-apply]")?.addEventListener("click", (e) => { S.dirty.delete(key); act(d.id, c.id, auto && auto.checked ? "auto" : +rng.value, e.currentTarget); });
      el.querySelectorAll(".seg button").forEach((b) => b.addEventListener("click", () => {
        touch(); el.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); act(d.id, c.id, b.dataset.v);
      }));
      el.querySelector("[data-sel]")?.addEventListener("change", (e) => { touch(); act(d.id, c.id, e.target.value); });
      el.querySelectorAll(".small-btn[data-v]").forEach((b) => b.addEventListener("click", () => {
        if (b.dataset.v === "stop" && !confirm(t("confirm"))) return; act(d.id, c.id, b.dataset.v, b);
      }));
    });
  }
  function syncControls(box, d) {
    box.querySelectorAll("[data-ctrl]").forEach((el) => {
      const c = d.controls.find((x) => x.id === el.dataset.ctrl); if (!c) return;
      const t0 = S.dirty.get(`${d.id}::${c.id}`); if (t0 && Date.now() - t0 < 10000) return;
      const cb = el.querySelector("[data-cbadge]"); if (cb) cb.innerHTML = Curve.badge(d, c);
      el._ced?.update();
      const rng = el.querySelector("input[type=range]"), auto = el.querySelector("[data-auto]");
      if (rng && c.value != null && document.activeElement !== rng) { rng.value = c.value; rng.style.setProperty("--p", `${((c.value - c.min) / (c.max - c.min)) * 100}%`); el.querySelector("[data-out]").textContent = FMT.value(+c.value, c.unit); }
      if (auto && !auto.disabled) { auto.checked = !!c.is_auto; if (rng) rng.disabled = !!c.is_auto; }
      el.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.v === c.value)));
    });
  }

  function chartsBlock(defs) {
    return defs.map((cd, i) => `<div class="detail-chart"><h4>${esc(cd.title)}</h4><div data-ch="${i}" style="display:flex;flex-direction:column"></div></div>`).join("");
  }
  function mountCharts(wrap, defs) {
    return defs.map((cd, i) => {
      const host = wrap.querySelector(`[data-ch="${i}"]`);
      const ch = new Charts.LineChart(host, { unit: cd.unit, max: cd.max, legend: true });
      ch.canvas.style.height = "170px";
      return { ch, cd };
    });
  }

  /* ---------------------------------------------------------------- detalle */
  /* filas de ventilador con su control integrado (fanN ↔ pwmN) */
  function fanRow(d, sn, c) {
    const dis = c && c.root && !S.state.helper;
    let ctl = "";
    const cv = c && Curve.active(d, c);
    if (c && S.cfg.ui.controls && c.type === "range") {
      const v = c.value ?? c.min, p = ((v - c.min) / (c.max - c.min)) * 100;
      ctl = `<div class="fan-ctl"><input type="range" class="slider" min="${c.min}" max="${c.max}" step="${c.step || 1}" value="${v}" style="--p:${p}%" ${dis || cv || (c.auto && c.is_auto) ? "disabled" : ""}>
        <span class="pct num" data-out>${FMT.value(+v, c.unit)}</span>
        ${c.auto && !cv ? `<span class="chk">${sw("data-auto", c.is_auto, dis)}<span>${t("auto")}</span></span>` : ""}
        ${curveBtn(d, c, dis)}${cv ? "" : `<button class="small-btn filled" data-apply ${dis ? "disabled" : ""}>${t("apply")}</button>`}</div>`;
    }
    return `<div class="fan-row"${c ? ` data-ctrl="${esc(c.id)}"` : ""}>
      <div class="fan-top"><span class="fan-ico" data-spin="${esc(sn.key)}">${icon("fan", 18)}</span><span class="n">${esc(senLabel(d, sn))}</span>${c ? `<span data-cbadge>${Curve.badge(d, c)}</span>` : ""}<span class="rpm num" data-v="${esc(sn.key)}"></span></div>${ctl}</div>`;
  }
  const tile = (d, sn) => `<div class="tile" data-t="${esc(sn.key)}"><span class="l">${esc(senLabel(d, sn))}</span><span class="v num"></span>${sn.kind === "temp" || sn.unit === "%" ? '<i class="bar"><b></b></i>' : ""}</div>`;

  function sections(d) {
    const ok = (sn) => !sn.counter && !sn.idle && !senCfg(d.id, sn.key).hidden;
    const fanCtl = (sn) => { const m = /^fan(\d+)$/.exec(sn.key); return m ? d.controls.find((c) => c.id === `pwm${m[1]}`) : null; };
    const fans = d.sensors.filter((sn) => ok(sn) && sn.kind === "rpm");
    const used = new Set(fans.map((f) => fanCtl(f)?.id).filter(Boolean));
    const pwmShown = new Set([...used]);  // sensores pwmN representados por su ventilador
    const temps = d.sensors.filter((sn) => ok(sn) && sn.kind === "temp");
    const volts = d.sensors.filter((sn) => ok(sn) && sn.unit === "V" && sn.value > 0);
    const other = d.sensors.filter((sn) => ok(sn) && !["rpm", "temp"].includes(sn.kind) && sn.unit !== "V" && !pwmShown.has(sn.key) && !["cpu_modes", "cpu_cores"].includes(sn.chart)
      && !(sn.chart === "fans_pct" && fans.length) && !(d.id === "system:storage" && sn.chart === "disk_io") && sn.chart !== "net");
    const ctls = d.controls.filter((c) => !c.idle && !used.has(c.id));
    const idle = d.controls.filter((c) => c.idle);
    return { fans, fanCtl, temps, volts, other, ctls, idle };
  }

  function detail(desc) {
    if (desc.kind === "chart") return chartDetail(desc);
    if (desc.kind === "cooling") return Cooling.detail();
    if (desc.type) return aiDetail(desc);
    let charts = [];
    const view = {
      title: desc.title(),
      render(wrap) {
        const d = desc.dev(); if (!d) return;
        const kind = devKind(d), sec = sections(d), ctlOn = S.cfg.ui.controls;
        const wide = kind === "gpu" && (d.provider === "nvidia" || (d.extra?.fans || []).length);
        const defs = d.id === "_minor" ? [] : deviceChartDefs(d).filter((cd) => !(cd.unit === "%" && sec.fans.length && cd.series.every((x) => /\/pwm\d+$|_pct$/.test(x.key))));
        const meta = [d.info?.chip, d.info?.hwmon, d.provider, d.id].filter(Boolean);
        const title = (k, n) => `<div class="group-title">${esc(t(k))}${n ? ` <span class="cnt">${n}</span>` : ""}</div>`;
        wrap.innerHTML = `
          <div class="detail-hero" style="--tint:${tintOf(kind)}"><div class="art${wide ? " wide" : ""}">${Draw.art(d, kind)}</div>
            <div style="min-width:0"><div class="sub" style="font-weight:600;color:${tintOf(kind)}">${esc(t("k_" + kind))}</div><div class="hero" data-hero></div><div class="sub" data-sub></div></div></div>
          ${sec.fans.length ? title("sec_fans", sec.fans.length) + `<div class="group fans" data-ctls>${sec.fans.map((f) => fanRow(d, f, sec.fanCtl(f))).join("")}</div>` : ""}
          ${ctlOn && sec.ctls.length ? title("controls") + `<div class="group" data-ctls>${sec.ctls.map((c) => controlHTML(d, c)).join("")}</div>` : ""}
          ${sec.temps.length ? title("sec_temps", sec.temps.length) + `<div class="tiles">${sec.temps.map((x) => tile(d, x)).join("")}</div>` : ""}
          ${(d.extra?.cores || []).length > 1 ? title("sec_cores", d.extra.cores.length) + `<div class="group cores-card" data-cores></div><div class="tiles cores-tiles" data-coretiles></div>` : ""}
          ${sec.other.length ? title("sec_state") + `<div class="tiles">${sec.other.map((x) => tile(d, x)).join("")}</div>` : ""}
          ${chartsBlock(defs)}
          ${sec.volts.length ? `<details class="fold"><summary>${esc(t("sec_volts"))} <span class="cnt">${sec.volts.length}</span></summary><div class="tiles small">${sec.volts.map((x) => tile(d, x)).join("")}</div></details>` : ""}
          ${ctlOn && sec.idle.length ? `<details class="fold"><summary>${esc(t("idle_headers", sec.idle.length))}</summary><div class="group" data-ctls>${sec.idle.map((c) => controlHTML(d, c)).join("")}</div></details>` : ""}
          <div class="meta">${meta.map(esc).join(" · ")}</div>`;
        wrap.querySelectorAll("[data-ctls]").forEach((c) => bindControls(c, d));
        charts = mountCharts(wrap, defs);
        this.wrap = wrap; this.update();
      },
      update() {
        const d = desc.dev(); if (!d || !this.wrap) return;
        const w = this.wrap; const [a, b] = heroOf(d); const m = sensorMap(d);
        w.querySelector("[data-hero]").innerHTML = a ? FMT.hero(a.value, a.unit) : "–";
        w.querySelector("[data-sub]").innerHTML = b ? `${esc(senLabel(d, b))} <b>${FMT.value(b.value, b.unit)}</b>` : a ? esc(senLabel(d, a)) : "";
        w.querySelectorAll("[data-v]").forEach((el) => { const x = m[el.dataset.v]; el.textContent = x ? FMT.value(x.value, x.unit) : "–"; });
        w.querySelectorAll("[data-spin]").forEach((el) => {
          const r = m[el.dataset.spin]?.value || 0;
          el.classList.toggle("on", r > 30); if (r > 30) el.style.setProperty("--dur", `${Math.max(0.25, Math.min(3, 650 / r))}s`);
        });
        w.querySelectorAll("[data-t]").forEach((el) => {
          const x = m[el.dataset.t]; if (!x) return;
          const lv = level(d.id, x);
          el.querySelector(".v").innerHTML = (lv ? icon("warn", 13) : "") + FMT.value(x.value, x.unit);
          el.classList.toggle("warn", lv === "warn"); el.classList.toggle("crit", lv === "crit");
          const bar = el.querySelector(".bar b"); if (!bar) return;
          if (x.kind === "temp") { const th = thresholds(d.id, x.key, "temp"); bar.style.width = `${Math.min(100, (100 * x.value) / (th.crit || 100))}%`; bar.style.background = Draw.heatColor(x.value, th.warn, th.crit); }
          else bar.style.width = `${Math.max(0, Math.min(100, x.value))}%`;
        });
        const cc = w.querySelector("[data-cores]");
        if (cc) {
          cc.innerHTML = Widgets.coresHTML(d, true);
          w.querySelector("[data-coretiles]").innerHTML = d.extra.cores.map((c) => `<div class="tile"><span class="l">${esc(t("core_n", c.id))} · ${c.threads.map((x) => x.id).join("/")}</span><span class="v num">${FMT.value(c.util ?? 0, "%")}</span><span class="l">${c.freq ? FMT.value(c.freq, "MHz") : ""}</span></div>`).join("");
        }
        Draw.update(w.querySelector(".art"), d, m, (k, kind) => thresholds(d.id, k, kind));
        w.querySelectorAll("[data-ctls]").forEach((c) => syncControls(c, d));
        if (S.hist) charts.forEach(({ ch, cd }) => ch.setData(seriesFor(cd), S.hist.start, S.hist.end));
      },
      destroy() { charts.forEach(({ ch }) => ch.destroy()); charts = []; },
    };
    open(view);
  }

  function chartDetail(desc) {
    let ch;
    open({
      title: desc.title(),
      render(wrap) {
        const def = chartDefs().find((x) => x.id === desc.chartId); if (!def) return;
        wrap.innerHTML = `<div class="detail-chart"><div data-h style="display:flex;flex-direction:column"></div></div><div class="group-title">${esc(t("set_sensors"))}</div><div class="group" data-rows></div>`;
        ch = new Charts.LineChart(wrap.querySelector("[data-h]"), { unit: def.unit, max: def.max, legend: true });
        ch.canvas.style.height = "300px";
        this.wrap = wrap; this.update();
      },
      update() {
        const def = chartDefs().find((x) => x.id === desc.chartId); if (!def || !S.hist || !ch) return;
        const ser = seriesFor(def); ch.setData(ser, S.hist.start, S.hist.end);
        this.wrap.querySelector("[data-rows]").innerHTML = ser.filter((s) => s.data.length).map((s) => {
          const last = s.data[s.data.length - 1][1];
          return row(`<span style="display:inline-flex;align-items:center;gap:8px"><i style="width:9px;height:9px;border-radius:50%;background:var(${s.color})"></i>${esc(s.label)}</span>`, `<span class="num" style="color:var(--label);font-weight:500">${FMT.value(last, def.unit)}</span>`);
        }).join("");
      },
      destroy() { ch?.destroy(); },
    }, { wide: true });
  }

  function aiDetail(desc) {
    open({
      title: t("w_ai_status"),
      render(wrap) { this.wrap = wrap; this.sig = null; this.update(); },
      update() {
        const d = (S.state.devices || []).find((x) => x.kind === "llm"); if (!d) return;
        const x = d.extra, ctl = S.cfg.ui.controls;
        const svc = d.controls.find((c) => c.id === "service");
        const energy = Object.entries(S.hist?.deltas || {}).filter(([k]) => k.endsWith("/energy")).reduce((a, [, v]) => a + v, 0);
        const loaded = new Set(x.loaded.map((m) => m.name));
        const html = group("", [
          row(t("ai_service"), `<span style="color:var(${x.up ? "--green" : "--red"})">● </span>${esc(x.service || "–")}`),
          row(t("ai_version"), esc(d.info.version || "–")),
          row("URL", esc(d.info.url || "")),
          row(t("s_disk"), FMT.bytes(x.installed.reduce((a, m) => a + m.size, 0))),
          row(t("energy_range"), energy ? `${FMT.num(energy / 3.6e6, 3)} kWh` : "–"),
        ].join("") + (ctl && svc ? controlHTML(d, svc) : ""))
        + `<div class="group-title">${esc(t("w_ai_loaded"))}</div><div class="group" style="padding:2px 16px">${x.loaded.length ? x.loaded.map((m) => modelRow(m)).join("") : `<div class="row"><div class="rl"><div class="t muted">${t("none_loaded")}</div></div></div>`}</div>`
        + `<div class="group-title">${esc(t("w_ai_installed"))}</div><div class="group">${x.installed.map((m) => row(`${loaded.has(m.name) ? `<span style="color:var(--green)">● </span>` : ""}${esc(m.name)}`, `${FMT.bytes(m.size)}${ctl && !loaded.has(m.name) ? ` <button class="small-btn" data-load="${esc(m.name)}">${t("load")}</button>` : ""}`, { desc: esc([m.family, m.params, m.quant].filter(Boolean).join(" · ")) })).join("")}</div>`;
        if (html === this.sig || this.wrap.contains(document.activeElement) && document.activeElement.classList.contains("ka")) return;
        this.sig = html; this.wrap.innerHTML = html;
        const svcEl = this.wrap.querySelector('[data-ctrl="service"]'); if (svcEl) bindControls(this.wrap, d);
        this.wrap.querySelectorAll("[data-load]").forEach((b) => b.onclick = () => { b.textContent = "…"; act(d.id, "load", { model: b.dataset.load }, b); });
        this.wrap.querySelectorAll("[data-unload]").forEach((b) => b.onclick = () => act(d.id, "unload", { model: b.dataset.unload }, b));
        this.wrap.querySelectorAll("[data-keep]").forEach((b) => b.onclick = () => {
          const v = b.closest(".model-line").querySelector(".ka").value.trim();
          act(d.id, "keep_alive", { model: b.dataset.keep, keep_alive: v }, b);
        });
        function modelRow(m) {
          const g = m.size ? (100 * m.vram) / m.size : 0;
          const exp = m.expires ? (new Date(m.expires).getFullYear() > 2200 ? t("never") : t("expires_in", FMT.seconds(Math.max(0, new Date(m.expires) - Date.now()) / 1000))) : "";
          return `<div class="model-line"><div class="top"><span class="n">${esc(m.name)}</span><span class="muted num" style="font-size:13px">${FMT.bytes(m.size)} · ${FMT.num(g, 0)}% ${t("on_gpu")}</span></div>
            <div class="split"><i class="a" style="width:${g}%"></i><i class="b" style="width:${100 - g}%"></i></div>
            <div class="top"><span class="muted" style="font-size:12.5px">${esc([m.params, m.quant, exp].filter(Boolean).join(" · "))}</span>
            ${ctl ? `<span style="display:flex;gap:6px;align-items:center"><input class="ka" value="${esc(x.default_keep_alive)}" title="keep_alive (5m, 1h, -1)"><button class="small-btn" data-keep="${esc(m.name)}">${t("keep")}</button><button class="small-btn danger" data-unload="${esc(m.name)}">${t("unload")}</button></span>` : ""}</div></div>`;
        }
      },
    });
  }

  /* ---------------------------------------------------------------- galería */
  function gallery() {
    open({
      title: t("add_widget"),
      render(wrap) {
        const used = new Set(Grid.items().map((i) => i.id));
        const avail = Widgets.catalog(S.tab).filter((w) => !used.has(w.id));
        if (!avail.length) { wrap.innerHTML = `<div class="group-foot" style="text-align:center;margin:30px 0">${esc(t("all_added"))}</div>`; return; }
        wrap.innerHTML = `<div class="gallery">${avail.map((w) => `<div class="g-item" data-id="${esc(w.id)}">
          <div class="g-head" style="color:${w.kind === "chart" ? "var(--blue)" : tintOf(w.kind)}">${icon(w.icon, 18)}<span style="color:var(--label)">${esc(w.title())}</span></div>
          <div class="sub">${esc(t("k_" + w.kind))}</div>
          <div class="g-sizes">${w.sizes.map((s) => `<button class="small-btn" data-size="${s}">${esc(t("sizes." + s))}</button>`).join("")}</div></div>`).join("")}</div>`;
        wrap.querySelectorAll("[data-size]").forEach((b) => b.addEventListener("click", () => {
          Grid.add(b.closest("[data-id]").dataset.id, b.dataset.size); refresh();
        }));
      },
    }, { wide: true });
  }

  return { open, close, update, refresh, detail, gallery, group, row, sw };
})();
