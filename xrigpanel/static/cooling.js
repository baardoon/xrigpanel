/* Panel de refrigeración: junta bomba, radiador, ventiladores, líquido y CPU
   en un solo widget. Si no hay líquida, dibuja un disipador de aire. */
"use strict";
const Cooling = (() => {
  const rpmOf = (d) => { const m = sensorMap(d); return m.rpm || m.pump_rpm || d.sensors.find((s) => s.kind === "rpm"); };

  /* ---------------------------------------------------------------- modelo */
  function model() {
    const devs = (S.state.devices || []).filter((d) => !devCfg(d.id).hidden && d.kind !== "llm");
    const cpu = devs.find((d) => devKind(d) === "cpu");
    const cpuTemp = cpu ? sensorMap(cpu).temp : null;
    const pumps = devs.filter((d) => ["pump", "aio"].includes(devKind(d)));
    const fanDevs = devs.filter((d) => devKind(d) === "fan");
    const asFan = (d) => ({ dev: d, s: rpmOf(d), label: devLabel(d), ctl: d.controls.find((c) => c.type === "select") || d.controls[0] });

    if (pumps.length) {
      const p = pumps[0], pm = sensorMap(p);
      const liquid = pm.liquid || pumps.map((x) => sensorMap(x).liquid).find(Boolean) || p.sensors.find((s) => s.kind === "temp");
      const pumpRpm = pm.rpm || pm.pump_rpm || p.sensors.find((s) => s.kind === "rpm" && !/^fan/.test(s.key));
      // ventiladores del mismo hub (OpenLinkHub: olh:<serie>:<canal>) o del propio AIO (liquidctl)
      const hub = p.id.split(":").slice(0, 2).join(":") + ":";
      let fans = fanDevs.filter((d) => d.id.startsWith(hub)).map(asFan);
      p.sensors.filter((s) => /^fan\d*_rpm$/.test(s.key)).forEach((s) => fans.push({ dev: p, s, label: senLabel(p, s), ctl: p.controls.find((c) => c.id === s.key.replace("_rpm", "")) }));
      if (!fans.length) fans = fanDevs.map(asFan);
      const m = /(120|140|240|280|360|420|480)/.exec(`${p.name} ${devLabel(p)}`);
      const slots = m ? { 120: 1, 140: 1, 240: 2, 280: 2, 360: 3, 420: 3, 480: 4 }[m[1]] : Math.max(1, Math.min(4, fans.length || 3));
      const res = { mode: "liquid", pump: p, pumps, liquid, pumpRpm, fans, cpu, cpuTemp, slots, big: m ? ["140", "280", "420"].includes(m[1]) : false };
      res.chassis = caseFans(res); return res;
    }
    // aire: ventiladores sueltos, o los de la placa cuyo nombre diga CPU
    let fans = fanDevs.map(asFan);
    if (!fans.length) {
      devs.filter((d) => d.provider === "hwmon" && devKind(d) !== "gpu").forEach((d) => d.sensors.filter((s) => s.kind === "rpm").forEach((s) => fans.push({ dev: d, s, label: senLabel(d, s), ctl: null })));
      const cpuFans = fans.filter((f) => /cpu|pump/i.test(f.s.label || f.s.key));
      fans = cpuFans.length ? cpuFans : fans.slice(0, 1);
    }
    const res = { mode: "air", fans, cpu, cpuTemp }; res.chassis = caseFans(res); return res;
  }
  function caseFans(m) {
    const ids = new Set(m.fans.map((f) => `${f.dev.id}/${f.s?.key}`));
    const out = [];
    (S.state.devices || []).filter((d) => !devCfg(d.id).hidden && devKind(d) === "board").forEach((d) =>
      d.sensors.filter((s) => s.kind === "rpm" && !s.idle && !senCfg(d.id, s.key).hidden && !/cpu|pump|aio|opt/i.test(s.label || "") && !ids.has(`${d.id}/${s.key}`))
        .forEach((s) => out.push({ dev: d, s, label: senLabel(d, s), ctl: d.controls.find((c) => c.id === s.key.replace("fan", "pwm")) })));
    return out;
  }
  const available = () => { const m = model(); return m.mode === "liquid" || !!m.cpu; };
  const avgRpm = (fans) => { const v = fans.map((f) => f.s?.value).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

  /* ---------------------------------------------------------------- dibujos */
  const blades = (cx, cy, r, n = 7) => {
    let d = "";
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = a + 0.55, c = a + 0.95;
      const p = (ang, rr) => `${(cx + Math.cos(ang) * rr).toFixed(1)},${(cy + Math.sin(ang) * rr).toFixed(1)}`;
      d += `M${p(a, r * 0.28)} Q${p(b, r * 0.75)} ${p(c, r * 0.98)} Q${p(a + 0.5, r * 0.62)} ${p(a + 0.25, r * 0.28)}Z `;
    }
    return d;
  };
  const fan = (cx, cy, r, i) => `<g>
      <rect x="${cx - r - 3}" y="${cy - r - 3}" width="${2 * r + 6}" height="${2 * r + 6}" rx="${r * 0.22}" fill="var(--dark-part)"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="#0c0f14"/>
      <circle cx="${cx}" cy="${cy}" r="${r - 1.2}" fill="none" stroke="var(--liquid)" stroke-width="1.6" opacity=".55"/>
      <g class="rotor stopped" data-fan="${i}"><path d="${blades(cx, cy, r * 0.93, 9)}" fill="var(--metal-2)"/><circle cx="${cx}" cy="${cy}" r="${r * 0.27}" fill="var(--metal)"/></g>
      <circle cx="${cx}" cy="${cy}" r="${r * 0.1}" fill="var(--dark-part)"/></g>`;

  function liquidArt(m, uid) {
    const n = m.slots, W = 360;
    const fw = 86, r = 37, tank = 18;
    const rw = n * fw + 2 * tank, x0 = (W - rw) / 2, x1 = x0 + rw;
    const top = 8, h = 88;
    let fans = "";
    for (let i = 0; i < n; i++) fans += fan(x0 + tank + fw * i + fw / 2, top + h / 2, r, i);
    const hot = `M206 160 C 262 160, ${x1 - tank / 2} 150, ${x1 - tank / 2} ${top + h + 2}`;
    const cold = `M${x0 + tank / 2} ${top + h + 2} C ${x0 + tank / 2} 150, 98 160, 154 160`;
    const tube = (d, hotSide) => `<path d="${d}" stroke="var(--dark-part)" stroke-width="13" fill="none" stroke-linecap="round"/>
      <path d="${d}" ${hotSide ? "data-hot " : ""}stroke="var(--liquid)" stroke-width="8" fill="none" stroke-linecap="round"/>
      <path class="cflow" d="${d}" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-dasharray="1.5 13" opacity=".7"/>`;
    return `<svg viewBox="0 0 ${W} 212" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(t("k_cooling"))}">
      <defs>
        <linearGradient id="${uid}g" x1="0" x2="1"><stop offset="0" stop-color="var(--liquid)"/><stop offset="1" data-hotstop stop-color="var(--liquid)"/></linearGradient>
        <pattern id="${uid}f" width="4" height="10" patternUnits="userSpaceOnUse"><rect width="4" height="10" fill="var(--metal)"/><rect width="1.4" height="10" fill="var(--metal-2)"/></pattern>
      </defs>
      ${tube(cold, false)}
      ${tube(hot, true)}
      <rect x="${x0}" y="${top}" width="${rw}" height="${h}" rx="8" fill="url(#${uid}f)"/>
      <rect x="${x0 + tank}" y="${top}" width="${rw - 2 * tank}" height="${h}" fill="url(#${uid}g)" opacity=".28"/>
      <rect x="${x0}" y="${top}" width="${tank}" height="${h}" rx="6" fill="var(--liquid)" opacity=".9"/>
      <rect x="${x1 - tank}" y="${top}" width="${tank}" height="${h}" rx="6" data-hot fill="var(--liquid)" opacity=".9"/>
      <rect x="${x0 + 3}" y="${top + 6}" width="${tank - 6}" height="${h - 12}" rx="3" fill="#000" opacity=".18"/>
      <rect x="${x1 - tank + 3}" y="${top + 6}" width="${tank - 6}" height="${h - 12}" rx="3" fill="#000" opacity=".18"/>
      ${fans}
      <rect x="128" y="186" width="104" height="10" rx="2" fill="#2d6a3e" opacity=".9"/>
      <rect x="140" y="128" width="80" height="62" rx="12" fill="var(--metal-2)"/>
      <rect x="144" y="182" width="72" height="6" rx="2" data-cpuheat fill="var(--good)"/>
      <circle cx="180" cy="157" r="30" fill="var(--dark-part)"/>
      <circle cx="180" cy="157" r="26" fill="#0c0f14"/>
      <g class="rotor stopped" data-pump><path d="${blades(180, 157, 24, 6)}" fill="var(--liquid)" opacity=".8"/></g>
      <circle cx="180" cy="157" r="15" fill="#0c0f14" opacity=".85"/>
      <text x="180" y="161.5" text-anchor="middle" font-size="12.5" font-weight="700" fill="#fff" data-ltext>–</text>
    </svg>`;
  }

  function airArt(m) {
    const fins = Array.from({ length: 17 }, (_, i) => `<rect x="112" y="${14 + i * 7.6}" width="136" height="3.2" rx="1" fill="var(--metal-2)"/>`).join("");
    const pipes = [134, 158, 202, 226].map((x) => `<path d="M${x} 150 L${x} 12" stroke="#b87333" stroke-width="6" stroke-linecap="round" data-pipe/>`).join("");
    const air = [44, 80, 116].map((y) => `<path class="cflow air" d="M262 ${y} L 350 ${y}" stroke="var(--label-3)" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="7 12" fill="none"/>`).join("");
    return `<svg viewBox="0 0 360 212" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(t("k_cooling"))}">
      ${air}
      ${pipes}
      <rect x="108" y="10" width="144" height="136" rx="6" fill="var(--metal)" opacity=".55"/>
      ${fins}
      <rect x="114" y="12" width="132" height="132" rx="18" fill="var(--dark-part)" opacity=".92"/>
      <circle cx="180" cy="78" r="58" fill="#0c0f14"/>
      <g class="rotor stopped" data-fan="0"><path d="${blades(180, 78, 54, 9)}" fill="var(--metal-2)"/><circle cx="180" cy="78" r="15" fill="var(--metal)"/></g>
      <circle cx="180" cy="78" r="5" fill="var(--dark-part)"/>
      <path d="M140 150 C 140 166, 220 166, 220 150" stroke="#b87333" stroke-width="6" fill="none" data-pipe/>
      <rect x="138" y="160" width="84" height="20" rx="4" fill="var(--metal-2)"/>
      <rect x="128" y="182" width="104" height="10" rx="2" fill="#2d6a3e" opacity=".9"/>
      <rect x="146" y="176" width="68" height="6" rx="2" data-cpuheat fill="var(--good)"/>
    </svg>`;
  }

  function spin(el, rpm) {
    const dur = rpm > 30 ? Math.max(0.22, Math.min(4, 650 / rpm)) : 0;
    if (!dur) { el.classList.add("stopped"); return; }
    el.classList.remove("stopped");
    const prev = parseFloat(el.dataset.dur || "0");
    if (!prev || Math.abs(prev - dur) / prev > 0.12) { el.style.setProperty("--dur", `${dur}s`); el.dataset.dur = dur; }
  }
  /* color de la rama caliente: del color del líquido hacia naranja según se acerque al umbral crítico */
  function hotColor(m) {
    if (!m.liquid) return "var(--orange)";
    const th = thresholds(m.pump.id, m.liquid.key, "temp");
    const f = Math.max(0, Math.min(1, (m.liquid.value - 24) / ((th.crit || 55) - 24)));
    return `color-mix(in oklab, var(--critical) ${Math.round(85 * f)}%, var(--orange))`;
  }
  function updateArt(root, m) {
    const svg = root.querySelector("svg"); if (!svg) return;
    const fallback = avgRpm(m.fans);
    svg.querySelectorAll("[data-fan]").forEach((el) => { const f = m.fans[+el.dataset.fan]; spin(el, f ? f.s?.value : fallback); });
    const cpuTh = m.cpu && m.cpuTemp ? thresholds(m.cpu.id, "temp", "temp") : {};
    const heat = m.cpuTemp ? Draw.heatColor(m.cpuTemp.value, cpuTh.warn, cpuTh.crit) : "var(--metal-2)";
    svg.querySelectorAll("[data-cpuheat]").forEach((el) => el.setAttribute("fill", heat));
    if (m.mode === "liquid") {
      const pr = m.pumpRpm?.value;
      const pump = svg.querySelector("[data-pump]"); if (pump) spin(pump, pr ? pr / 3 : 0);
      const hc = hotColor(m);
      svg.querySelectorAll("[data-hot]").forEach((el) => el.style.setProperty(el.tagName === "path" ? "stroke" : "fill", hc));
      const st = svg.querySelector("[data-hotstop]"); if (st) st.style.stopColor = hc;
      svg.querySelector("[data-ltext]").textContent = m.liquid ? `${FMT.num(m.liquid.value, m.liquid.value < 100 ? 1 : 0)}°` : "–";
      const dur = pr > 100 ? Math.max(0.35, Math.min(3, 1400 / pr)) : 0;
      svg.querySelectorAll(".cflow").forEach((el) => { if (dur) { el.classList.remove("stopped"); el.style.setProperty("--fdur", `${dur}s`); } else el.classList.add("stopped"); });
    } else {
      const rpm = avgRpm(m.fans);
      const dur = rpm > 100 ? Math.max(0.35, Math.min(3, 900 / rpm)) : 0;
      svg.querySelectorAll(".cflow").forEach((el) => { if (dur) { el.classList.remove("stopped"); el.style.setProperty("--fdur", `${dur}s`); } else el.classList.add("stopped"); });
      svg.querySelectorAll("[data-pipe]").forEach((el) => el.setAttribute("stroke", m.cpuTemp && m.cpuTemp.value > (cpuTh.warn || 80) - 10 ? heat : "#b87333"));
    }
  }

  /* ---------------------------------------------------------------- cifras y controles */
  function stats(m) {
    const out = [];
    const fv = (s) => (s ? FMT.value(s.value, s.unit) : "–");
    if (m.mode === "liquid") {
      out.push({ l: t("s_liquid"), v: fv(m.liquid), s: m.liquid, d: m.pump });
      out.push({ l: "CPU", v: fv(m.cpuTemp), s: m.cpuTemp, d: m.cpu });
      out.push({ l: t("k_pump"), v: fv(m.pumpRpm) });
    } else {
      out.push({ l: "CPU", v: fv(m.cpuTemp), s: m.cpuTemp, d: m.cpu });
      const u = m.cpu && sensorMap(m.cpu).util; out.push({ l: t("s_util"), v: fv(u) });
    }
    const a = avgRpm(m.fans);
    out.push({ l: m.mode === "liquid" ? t("radiator") : (m.fans.length > 1 ? t("fans_n", m.fans.length) : t("k_fan")), v: a != null ? FMT.value(a, "RPM") : t("no_data") });
    const c = avgRpm(m.chassis || []);
    if (c != null) out.push({ l: t("case_fans"), v: FMT.value(c, "RPM") });
    return out;
  }
  /* controles de perfil comunes: bomba y "todos los ventiladores" */
  function groupControls(m) {
    const out = [];
    if (m.mode === "liquid") {
      const pc = m.pump.controls.find((c) => c.type === "select" && (c.options || []).length);
      if (pc) out.push({ id: "pump", label: t("k_pump"), options: pc.options, value: pc.value, targets: [[m.pump.id, pc.id]] });
    }
    const sel = m.fans.filter((f) => f.ctl && f.ctl.type === "select" && (f.ctl.options || []).length);
    if (sel.length && sel.length === m.fans.length) {
      const common = sel[0].ctl.options.filter((o) => sel.every((f) => f.ctl.options.includes(o)));
      const vals = new Set(sel.map((f) => f.ctl.value));
      if (common.length) out.push({ id: "fans", label: m.fans.length > 1 ? t("fans_n", m.fans.length) : t("k_fan"), options: common, value: vals.size === 1 ? [...vals][0] : null, targets: sel.map((f) => [f.dev.id, f.ctl.id]) });
    }
    return out;
  }
  async function applyGroup(g, v, btn) {
    g.targets.forEach(([d, c]) => S.dirty.set(`${d}::${c}`, Date.now()));
    S.dirty.set(`cool::${g.id}`, Date.now());
    if (g.targets.length === 1) return act(g.targets[0][0], g.targets[0][1], v, btn);
    if (btn) btn.disabled = true;
    try {
      for (const [d, c] of g.targets) await api("/api/action", { device: d, control: c, value: v });
      toast(t("applied_n", g.targets.length));
      setTimeout(() => App.poll(), 500);
    } catch (e) { toast(e.message === "helper_missing" ? t("needs_root") : e.message, true); }
    finally { if (btn) btn.disabled = false; }
  }
  const segRow = (g) => `<div class="cool-ctl" data-g="${g.id}"><span>${esc(g.label)}</span><div class="seg">${g.options.map((o) => `<button type="button" data-v="${esc(o)}" aria-pressed="${o === g.value}">${esc(o)}</button>`).join("")}</div></div>`;
  function bindSegs(box, getModel) {
    box.querySelectorAll("[data-g] button").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation(); if (S.editing) return;
      const g = groupControls(getModel()).find((x) => x.id === b.closest("[data-g]").dataset.g); if (!g) return;
      b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      applyGroup(g, b.dataset.v);
    }));
  }
  function syncSegs(box, m) {
    groupControls(m).forEach((g) => {
      const t0 = S.dirty.get(`cool::${g.id}`); if (t0 && Date.now() - t0 < 8000) return;
      box.querySelectorAll(`[data-g="${g.id}"] button`).forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.v === g.value)));
    });
  }
  function chartDefsFor(m) {
    const k = (d, s) => ({ id: `${d.id}/${s.key}`, key: `${d.id}/${s.key}` });
    const temps = [], rpms = [];
    if (m.liquid) temps.push({ ...k(m.pump, m.liquid), label: t("s_liquid") });
    if (m.cpuTemp) temps.push({ ...k(m.cpu, m.cpuTemp), label: "CPU" });
    if (m.pumpRpm) rpms.push({ ...k(m.pump, m.pumpRpm), label: t("k_pump") });
    [...m.fans, ...(m.chassis || [])].forEach((f) => f.s && rpms.push({ ...k(f.dev, f.s), label: f.label }));
    const defs = [];
    if (temps.length) defs.push({ id: "cool_t", title: t("ch_temps"), unit: "C", series: temps });
    if (rpms.length) defs.push({ id: "cool_r", title: t("ch_fans_rpm"), unit: "RPM", series: rpms });
    return defs;
  }

  /* ---------------------------------------------------------------- widget */
  let uidN = 0;
  class CoolingWidget {
    constructor(desc) { this.desc = desc; }
    mount(el, size) {
      this.el = el; this.size = size; this.uid = `cool${++uidN}`;
      const m = model(); this.mode = m.mode; this.slots = m.slots;
      const tint = "var(--teal)"; el.style.setProperty("--tint", tint);
      const head = `<div class="w-head" style="--tint:${tint}">${icon(m.mode === "liquid" ? "drop" : "fan", 17)}<span class="t">${esc(this.desc.title())}</span>${size === "s" ? "" : `<span class="k">${esc(m.mode === "liquid" ? devLabel(m.pump) : t("cool_air"))}</span>`}</div>`;
      const art = `<div class="cool-art">${m.mode === "liquid" ? liquidArt(m, this.uid) : airArt(m)}</div>`;
      const heroBlock = `<div class="hero" data-hero></div><div class="sub" data-sub></div>`;
      let body;
      if (size === "s") body = `<div class="w-body cool cool-s">${art}<div>${heroBlock}</div></div>`;
      else if (size === "m") body = `<div class="w-body cool cool-m">${art}<div class="side">${heroBlock}<div data-rows></div></div></div>`;
      else {
        const main = `${art}<div class="cool-stats" data-stats></div><div class="cool-ctls" data-ctl></div>`;
        body = size === "l" ? `<div class="w-body cool cool-l">${main}</div>`
          : `<div class="w-body cool cool-xl"><div class="col cool-l">${main}</div><div class="chart-slot cool-charts"></div></div>`;
      }
      el.innerHTML = head + body;
      const ctl = el.querySelector("[data-ctl]");
      if (ctl && S.cfg.ui.controls) { ctl.innerHTML = groupControls(m).map(segRow).join(""); bindSegs(ctl, model); }
      if (size === "xl") {
        const slot = el.querySelector(".cool-charts");
        this.charts = chartDefsFor(m).map((cd) => {
          const host = document.createElement("div"); host.className = "chart-host"; slot.appendChild(host);
          return { ch: new Charts.LineChart(host, { unit: cd.unit, legend: true }), id: cd.id };
        });
      }
      this.update();
    }
    update() {
      const m = model(), el = this.el; if (!el) return;
      if (m.mode !== this.mode || m.slots !== this.slots) { this.destroy(); this.mount(el, this.size); return; }
      updateArt(el.querySelector(".cool-art"), m);
      const main = m.mode === "liquid" ? m.liquid : m.cpuTemp, mainDev = m.mode === "liquid" ? m.pump : m.cpu;
      const hero = el.querySelector("[data-hero]");
      if (hero) {
        const lv = main ? level(mainDev.id, main) : "";
        hero.innerHTML = main ? (lv ? `<span class="badge-lvl">${icon("warn", 14)}</span>` : "") + FMT.hero(main.value, main.unit) : "–";
        hero.className = "hero" + (lv ? ` lvl-${lv}` : "");
        const sub = el.querySelector("[data-sub]");
        const a = avgRpm(m.fans);
        sub.innerHTML = m.mode === "liquid"
          ? `${esc(t("s_liquid"))}${m.pumpRpm && this.size !== "m" ? ` · <b>${FMT.value(m.pumpRpm.value, "RPM")}</b>` : ""}`
          : `CPU${a != null && this.size !== "m" ? ` · <b>${FMT.value(a, "RPM")}</b>` : ""}`;
      }
      const rows = el.querySelector("[data-rows]");
      if (rows) rows.innerHTML = stats(m).slice(1, 3).map((x) => `<div class="mrow"><span class="l">${esc(x.l)}</span><span class="v">${x.v}</span></div>`).join("");
      const st = el.querySelector("[data-stats]");
      const body = el.querySelector(".cool-l");
      if (body) body.classList.toggle("tight", el.clientHeight < 380 && this.size === "l");
      if (st) {
        const n = stats(m).length, wpx = st.clientWidth || el.clientWidth;
        const cols = Math.max(2, Math.min(n, Math.floor((wpx + 8) / 74)));
        st.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
        st.classList.toggle("dense", cols >= 5);
      }
      if (st) st.innerHTML = stats(m).map((x) => {
        const lv = x.s && x.d ? level(x.d.id, x.s) : "";
        return `<div class="mini"><span class="l">${esc(x.l)}</span><span class="v${lv ? " lvl-" + lv : ""}">${x.v}</span></div>`;
      }).join("");
      const ctl = el.querySelector("[data-ctl]"); if (ctl) syncSegs(ctl, m);
      if (this.charts && S.hist) {
        const defs = chartDefsFor(m);
        this.charts.forEach(({ ch, id }) => { const cd = defs.find((x) => x.id === id); if (cd) ch.setData(seriesFor(cd), S.hist.start, S.hist.end); });
      }
    }
    destroy() { (this.charts || []).forEach(({ ch }) => ch.destroy()); this.charts = null; }
  }

  /* ---------------------------------------------------------------- hoja de detalle */
  function detail() {
    let charts = [];
    Sheets.open({
      title: t("k_cooling"),
      render(wrap) {
        const m = model(); this.mode = m.mode;
        const comps = [];
        if (m.mode === "liquid") m.pumps.forEach((p) => comps.push(p));
        const seen = new Set(comps.map((d) => d.id));
        [...m.fans, ...(m.chassis || [])].forEach((f) => { if (!seen.has(f.dev.id)) { seen.add(f.dev.id); comps.push(f.dev); } });
        const defs = chartDefsFor(m);
        const gc = S.cfg.ui.controls ? groupControls(m) : [];
        wrap.innerHTML = `<div class="cool-art cool-detail">${m.mode === "liquid" ? liquidArt(m, "cooldet") : airArt(m)}</div>
          <div class="cool-stats" data-stats style="margin:6px 4px 0"></div>
          ${gc.length ? `<div class="group-title">${esc(t("controls"))}</div><div class="group" style="padding:6px 16px" data-ctl>${gc.map(segRow).join("")}</div><div class="group-foot">${esc(t("cool_ctl_hint"))}</div>` : ""}
          ${defs.map((cd, i) => `<div class="detail-chart"><h4>${esc(cd.title)}</h4><div data-ch="${i}" style="display:flex;flex-direction:column"></div></div>`).join("")}
          ${comps.length ? `<div class="group-title">${esc(t("cool_parts"))}</div><div class="group">${comps.map((d) => { const r = rpmOf(d); return Sheets.row(esc(devLabel(d)), r ? FMT.value(r.value, "RPM") : "", { nav: true, attrs: `data-dev="${esc(d.id)}"`, ic: KIND_ICON[devKind(d)] || "fan", tint: KIND_TINT[devKind(d)] || "--teal", desc: esc(t("k_" + devKind(d))) }); }).join("")}</div>` : ""}
          ${m.mode === "air" && !m.fans.length ? `<div class="group-foot" style="margin-top:14px">${esc(t("cool_no_fan"))}</div>` : ""}`;
        const ctl = wrap.querySelector("[data-ctl]"); if (ctl) bindSegs(ctl, model);
        charts = defs.map((cd, i) => { const ch = new Charts.LineChart(wrap.querySelector(`[data-ch="${i}"]`), { unit: cd.unit, legend: true }); ch.canvas.style.height = "170px"; return { ch, id: cd.id }; });
        wrap.querySelectorAll("[data-dev]").forEach((r) => r.addEventListener("click", () => {
          const id = r.dataset.dev; Sheets.close(true);
          Sheets.detail({ id: `dev:${id}`, kind: devKind(devById(id)), title: () => devLabel(devById(id)), dev: () => devById(id) });
        }));
        this.wrap = wrap; this.update();
      },
      update() {
        const m = model(), w = this.wrap; if (!w) return;
        updateArt(w.querySelector(".cool-art"), m);
        w.querySelector("[data-stats]").innerHTML = stats(m).map((x) => `<div class="mini"><span class="l">${esc(x.l)}</span><span class="v">${x.v}</span></div>`).join("");
        const ctl = w.querySelector("[data-ctl]"); if (ctl) syncSegs(ctl, m);
        if (S.hist) { const defs = chartDefsFor(m); charts.forEach(({ ch, id }) => { const cd = defs.find((x) => x.id === id); if (cd) ch.setData(seriesFor(cd), S.hist.start, S.hist.end); }); }
      },
      destroy() { charts.forEach(({ ch }) => ch.destroy()); charts = []; },
    });
  }

  /* ids de dispositivos que el panel ya representa (para no duplicarlos en las disposiciones iniciales) */
  function covered() {
    const m = model(); const ids = new Set();
    if (m.mode === "liquid") { m.pumps.forEach((p) => ids.add(p.id)); m.fans.forEach((f) => f.dev.kind !== "board" && ids.add(f.dev.id)); }
    else m.fans.forEach((f) => devKind(f.dev) === "fan" && ids.add(f.dev.id));
    return ids;
  }

  return { model, available, CoolingWidget, detail, covered };
})();
