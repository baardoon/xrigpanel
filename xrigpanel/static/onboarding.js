/* Configuración guiada de la primera visita (repetible desde Ajustes). */
"use strict";
const Onboarding = (() => {
  let el, step, draft;
  const STEPS = ["welcome", "hardware", "devices", "look", "layout", "done"];
  const PRESET_MOCK = {
    full: ["l", "m", "s", "s", "s", "m", "l", "m", "m", "s", "s"],
    balanced: ["l", "m", "s", "s", "l", "m", "m"],
    minimal: ["m", "s", "s", "m"],
  };

  function start(at = 0) {
    const provs = Object.fromEntries((S.state.providers || []).map((p) => [p.name, p]));
    draft = {
      lang: S.cfg.ui.lang, theme: S.cfg.ui.theme, wallpaper: S.cfg.ui.wallpaper,
      providers: Object.fromEntries(Object.keys(S.cfg.providers).map((n) => [n, S.cfg.providers[n].enabled !== false && (provs[n]?.detected ?? true)])),
      ai: hasLLM(), preset: "balanced",
      devices: Object.fromEntries((S.state.devices || []).filter((d) => d.kind !== "llm").map((d) => [d.id, { show: true, label: devCfg(d.id).label || "" }])),
    };
    step = 0;
    el?.remove();
    el = document.createElement("div"); el.className = "onb";
    el.innerHTML = `<div class="onb-card glass"><div class="onb-body"></div><div class="onb-foot"><button class="text-btn" data-back></button><div class="dots">${STEPS.map(() => "<i></i>").join("")}</div><button class="pill-btn prominent" data-next></button></div></div>`;
    document.body.appendChild(el);
    el.querySelector("[data-back]").addEventListener("click", () => go(step - 1));
    el.querySelector("[data-next]").addEventListener("click", () => (step === STEPS.length - 1 ? finish() : go(step + 1)));
    go(at);
  }
  const hasLLM = () => (S.state.providers || []).some((p) => p.name === "ollama" && p.detected);

  function go(n) {
    step = Math.max(0, Math.min(STEPS.length - 1, n));
    const body = el.querySelector(".onb-body");
    body.innerHTML = `<div class="view">${render(STEPS[step])}</div>`;
    body.scrollTop = 0;
    bind(STEPS[step], body);
    el.querySelectorAll(".dots i").forEach((d, i) => d.classList.toggle("on", i === step));
    const back = el.querySelector("[data-back]");
    back.innerHTML = step ? `${icon("chevronL", 18)}${esc(t("back"))}` : ""; back.disabled = !step;
    el.querySelector("[data-next]").textContent = step === 0 ? t("start") : step === STEPS.length - 1 ? t("finish") : t("next");
  }

  function render(s) {
    const { group, row, sw } = Sheets;
    if (s === "welcome") return `<div class="big-icon">${icon("gauge", 40)}</div><h2>${esc(t("onb_welcome"))}</h2><p class="lead">${esc(t("onb_welcome_p"))}</p>
      ${group(t("set_lang"), `<div class="row stack"><div class="seg" data-seg="lang" style="width:100%">${[["auto", t("v_auto")], ["es", "Español"], ["en", "English"]].map(([v, l]) => `<button data-v="${v}" aria-pressed="${draft.lang === v}" style="flex:1">${esc(l)}</button>`).join("")}</div></div>`)}`;
    if (s === "hardware") {
      const provs = S.state.providers || [];
      const rows = provs.filter((p) => p.name !== "ollama").map((p) => row(esc(p.title), sw(`data-prov="${p.name}"`, draft.providers[p.name], !p.detected && p.name !== "system"),
        { desc: esc(p.detected ? p.description : t("st_missing")), ic: { system: "cpu", nvidia: "gpu", hwmon: "board", liquidctl: "drop", openlinkhub: "fan" }[p.name] || "server",
          tint: p.detected ? "--green" : "--gray" })).join("");
      const ai = hasLLM() ? group(t("tab_ai"), row(esc(t("set_ai_tab")), sw("data-ai", draft.ai), { desc: esc(t("onb_ai_p")), ic: "llm", tint: "--pink" }))
        : `<div class="group-foot" style="margin-top:18px">${esc(t("onb_no_ai"))}</div>`;
      return `<h2>${esc(t("onb_hw"))}</h2><p class="lead">${esc(t("onb_hw_p"))}</p>${group("", rows)}${ai}`;
    }
    if (s === "devices") {
      const ORDER = ["gpu", "aio", "pump", "fan", "fanhub", "cpu", "memory", "board", "drive", "network", "psu", "system", "sensor"];
      const rank = (d) => { const i = ORDER.indexOf(devKind(d)); return i < 0 ? 99 : i; };
      const list = (S.state.devices || []).filter((d) => d.kind !== "llm" && draft.providers[d.provider] !== false)
        .map((d, i) => [d, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([d]) => d);
      return `<h2>${esc(t("onb_dev"))}</h2><p class="lead">${esc(t("onb_dev_p"))}</p>` + group("", list.map((d) => {
        const kind = devKind(d), dv = draft.devices[d.id] || { show: true, label: "" };
        const [a] = heroOf(d);
        return `<div class="row has-icon"><span class="row-icon" style="background:var(${KIND_TINT[kind] || "--blue"})">${icon(KIND_ICON[kind] || "gauge", 18)}</span>
          <div class="rl"><input type="text" data-label="${esc(d.id)}" value="${esc(dv.label)}" placeholder="${esc(d.name)}" class="name-input">
          <div class="d">${esc(t("k_" + kind))}${a ? " · " + FMT.value(a.value, a.unit) : ""}</div></div>${sw(`data-show="${esc(d.id)}"`, dv.show)}</div>`;
      }).join(""));
    }
    if (s === "look") {
      return `<h2>${esc(t("onb_look"))}</h2><p class="lead">${esc(t("onb_look_p"))}</p>
        ${group(t("set_theme"), `<div class="row stack"><div class="seg" data-seg="theme" style="width:100%">${[["auto", t("v_auto")], ["light", t("v_light")], ["dark", t("v_dark")]].map(([v, l]) => `<button data-v="${v}" aria-pressed="${draft.theme === v}" style="flex:1">${esc(l)}</button>`).join("")}</div></div>`)}
        ${group(t("set_wall"), `<div class="row stack"><div class="walls">${["graphite", "ocean", "dusk", "forest", "plain"].map((w) => `<div class="wall-wrap"><button class="wall" data-wall="${w}" data-theme="${document.documentElement.dataset.theme}" aria-pressed="${draft.wallpaper === w}"></button>${esc(t("wall_" + w))}</div>`).join("")}</div></div>`)}`;
    }
    if (s === "layout") {
      return `<h2>${esc(t("onb_layout"))}</h2><p class="lead">${esc(t("onb_layout_p"))}</p><div class="presets">${["full", "balanced", "minimal"].map((p) => `
        <button class="preset" data-preset="${p}" aria-pressed="${draft.preset === p}"><div class="mock">${PRESET_MOCK[p].map((sz) => { const [w, h] = SIZES[sz]; return `<i style="grid-column:span ${Math.min(w, 4)};grid-row:span ${h}"></i>`; }).join("")}</div>
        <b>${esc(t("p_" + p))}</b><span>${esc(t("p_" + p + "_d"))}</span></button>`).join("")}</div>`;
    }
    return `<div class="big-icon" style="background:var(--green);box-shadow:0 10px 24px rgba(52,199,89,.3)">${icon("check", 40)}</div><h2>${esc(t("onb_done"))}</h2><p class="lead">${esc(t("onb_done_p"))}</p>`;
  }

  function bind(s, body) {
    body.querySelectorAll("[data-seg] button").forEach((b) => b.addEventListener("click", () => {
      const k = b.parentElement.dataset.seg; draft[k] = b.dataset.v;
      b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      if (k === "lang") { setLang(b.dataset.v); go(step); }
      if (k === "theme") { S.cfg.ui.theme = b.dataset.v; App.applyLook(); go(step); }
    }));
    body.querySelectorAll("[data-prov]").forEach((i) => i.addEventListener("change", () => { draft.providers[i.dataset.prov] = i.checked; }));
    body.querySelector("[data-ai]")?.addEventListener("change", (e) => { draft.ai = e.target.checked; });
    body.querySelectorAll("[data-show]").forEach((i) => i.addEventListener("change", () => { (draft.devices[i.dataset.show] ||= { label: "" }).show = i.checked; }));
    body.querySelectorAll("[data-label]").forEach((i) => i.addEventListener("input", () => { (draft.devices[i.dataset.label] ||= { show: true }).label = i.value.trim(); }));
    body.querySelectorAll("[data-wall]").forEach((b) => b.addEventListener("click", () => {
      draft.wallpaper = b.dataset.wall; S.cfg.ui.wallpaper = b.dataset.wall; App.applyLook();
      body.querySelectorAll("[data-wall]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    }));
    body.querySelectorAll("[data-preset]").forEach((b) => b.addEventListener("click", () => {
      draft.preset = b.dataset.preset;
      body.querySelectorAll("[data-preset]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    }));
  }

  async function finish() {
    const devices = { ...(S.cfg.devices || {}) };
    Object.entries(draft.devices).forEach(([id, v]) => {
      const cur = { ...(devices[id] || {}) };
      if (v.label) cur.label = v.label; else delete cur.label;
      if (Object.keys(cur).length) devices[id] = cur; else delete devices[id];
    });
    const providers = {};
    Object.entries(draft.providers).forEach(([n, on]) => { if (n !== "ollama") providers[n] = { enabled: on ? (S.cfg.providers[n].enabled === true ? true : "auto") : false }; });
    providers.ollama = { enabled: draft.ai ? "auto" : false };
    // aplicar en local para calcular el catálogo con los nombres nuevos
    S.cfg = deepMerge(S.cfg, { devices, ui: { lang: draft.lang, theme: draft.theme, wallpaper: draft.wallpaper, ai_tab: draft.ai }, providers });
    S.cfg.devices = devices;
    const shown = (w) => !w.devId || w.devId === "_minor" || w.kind === "llm" || (draft.devices[w.devId]?.show ?? true);
    const layout = {};
    for (const tab of ["hardware", "ai"]) {
      const cat = Widgets.catalog(tab).filter((w) => !w.devId || draft.providers[devById(w.devId)?.provider] !== false || w.devId === "_minor" || w.kind === "llm");
      layout[tab] = { items: tab === "ai" && !draft.ai ? [] : Widgets.preset(tab, draft.preset, cat, shown), known: Widgets.catalog(tab).map((w) => w.id) };
    }
    try {
      await api("/api/config", { ui: S.cfg.ui, providers, devices, layout, setup_done: true });
      S.cfg = await api("/api/config");
    } catch (e) { toast(e.message, true); return; }
    el.classList.add("closing"); el.style.transition = "opacity .35s"; el.style.opacity = "0";
    setTimeout(() => { el.remove(); el = null; }, 350);
    setLang(S.cfg.ui.lang); App.applyLook(); App.setTab("hardware"); Grid.reset(); await App.poll();
  }

  return { start };
})();
