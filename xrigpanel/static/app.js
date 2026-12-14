/* XRigPanel — arranque, sondeo, cabecera, pestañas. */
"use strict";
const App = (() => {
  let timer = null, histTimer = null;

  const hasAI = () => S.cfg.ui.ai_tab !== false && (S.state.devices || []).some((d) => d.kind === "llm");

  async function poll() {
    try {
      S.state = await api("/api/state");
      S.offline = false;
      ensureLayout();
      renderAll();
      Sheets.update();
    } catch (e) {
      S.offline = true; renderNotice();
    }
  }
  async function loadHistory() {
    try { S.hist = await api(`/api/history?range=${S.range}&points=300`); Grid.update(); Sheets.update(); } catch (e) { /* reintento en el próximo ciclo */ }
  }
  function schedule() {
    clearInterval(timer); clearInterval(histTimer);
    const iv = Math.max(1, +S.cfg.server.interval || 2) * 1000;
    timer = setInterval(poll, iv);
    histTimer = setInterval(loadHistory, S.range <= 900 ? Math.max(iv, 2000) : 10000);
  }

  /* widgets nuevos (dispositivo enchufado, proveedor activado…) se añaden solos al final */
  function ensureLayout() {
    if (!S.cfg.setup_done) return;
    const patch = {};
    for (const tab of ["hardware", "ai"]) {
      const cat = Widgets.catalog(tab);
      const lay = (S.cfg.layout || {})[tab] || { items: [], known: [] };
      const known = new Set(lay.known || []);
      const fresh = cat.filter((w) => !known.has(w.id));
      if (!fresh.length) continue;
      if (tab === "ai" && !hasAI()) continue;
      patch[tab] = { items: [...(lay.items || []), ...fresh.map((w) => ({ id: w.id, size: w.def }))], known: [...known, ...fresh.map((w) => w.id)] };
    }
    if (Object.keys(patch).length) saveConfig({ layout: patch });
  }

  function renderAll() { renderTop(); renderTabs(); renderNotice(); Grid.render(); Grid.update(); }

  function renderTop() {
    const host = (S.state.devices || []).find((d) => d.id === "system:host");
    const title = S.cfg.ui.title || (host ? host.name : "XRigPanel");
    $("#title").textContent = title; document.title = title;
    const parts = [];
    const now = new Date();
    parts.push(`<span>${esc(now.toLocaleDateString(LANG, { weekday: "long", day: "numeric", month: "long" }))}</span>`);
    const llm = (S.state.devices || []).find((d) => d.kind === "llm");
    if (llm && hasAI()) parts.push(`<span class="st ${llm.extra.up ? "ok" : "bad"}"><i></i>Ollama</span>`);
    const g = (S.state.devices || []).find((d) => d.provider === "nvidia");
    if (g) { const tp = g.sensors.find((s) => s.key === "temp"); if (tp) { const lv = level(g.id, tp); parts.push(`<span class="st ${lv === "crit" ? "bad" : lv ? "warn" : "ok"}"><i></i>GPU ${FMT.value(tp.value, "C")}</span>`); } }
    if (host) { const up = host.sensors.find((s) => s.key === "uptime"); if (up) parts.push(`<span class="st"><i style="background:none;width:auto;height:auto">${icon("power", 13)}</i>${FMT.seconds(up.value)}</span>`); }
    (S.state.providers || []).filter((p) => p.status === "error").forEach((p) => parts.push(`<span class="st bad"><i></i>${esc(p.title)}</span>`));
    $("#eyebrow").innerHTML = parts.join("");
    $("#btn-edit").textContent = t("edit");
  }

  function renderNotice() {
    const n = $("#notice");
    let html = "";
    if (S.offline) html = `${icon("warn", 18)}<span>${esc(t("offline"))}</span>`;
    else if (S.cfg.ui.controls && !S.state.helper && (S.state.devices || []).some((d) => d.controls.some((c) => c.root))) html = `${icon("lock", 18)}<span>${t("helper_missing")}</span>`;
    n.hidden = !html; if (html) n.firstElementChild.innerHTML = html;
  }

  function renderTabs() {
    const ai = hasAI();
    if (!ai && S.tab === "ai") S.tab = "hardware";
    const bar = $("#tabbar");
    bar.hidden = !ai || S.editing;
    bar.innerHTML = [["hardware", "cpu", t("tab_hardware")], ["ai", "llm", t("tab_ai")]].map(([id, ic, label]) =>
      `<button role="tab" data-tab="${id}" aria-selected="${S.tab === id}">${icon(ic, 22)}<span>${esc(label)}</span></button>`).join("");
    bar.querySelectorAll("button").forEach((b) => b.onclick = () => setTab(b.dataset.tab));
    $("#btn-add").innerHTML = `${icon("plus", 18)}<span>${esc(t("add"))}</span>`;
    $("#btn-done").textContent = t("done");
    $("#fill-label").textContent = t("grid_fill");
    $("#fill-toggle").checked = S.cfg.ui.grid_fill !== false;
  }

  function setTab(tab) {
    if (tab === S.tab) return;
    S.tab = tab; location.hash = tab === "ai" ? "#tab:ai" : "";
    Grid.reset(); renderTabs(); Grid.render(); Grid.update();
    window.scrollTo({ top: 0 });
  }

  function renderRange() {
    $("#range").innerHTML = RANGES.map(([v, l]) => `<button type="button" data-r="${v}" aria-pressed="${v === S.range}">${l}</button>`).join("");
    $("#range").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
      S.range = +b.dataset.r; renderRange(); schedule(); loadHistory();
      saveConfig({ ui: { range: S.range } });
    }));
  }

  function applyLook() {
    const th = S.cfg.ui.theme;
    const dark = th === "dark" || (th === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.dataset.wall = S.cfg.ui.wallpaper || "graphite";
    document.querySelector('meta[name="theme-color"]').content = dark ? "#000000" : "#f2f2f7";
    Charts.redrawAll();
  }

  async function init() {
    S.cfg = await api("/api/config");
    setLang(S.cfg.ui.lang); applyLook();
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyLook);
    S.range = +S.cfg.ui.range || 3600;
    if (location.hash === "#tab:ai") S.tab = "ai";
    Grid.init($("#grid"));
    renderRange();
    $("#btn-edit").addEventListener("click", () => Grid.setEditing(true));
    $("#btn-done").addEventListener("click", () => Grid.setEditing(false));
    $("#btn-add").addEventListener("click", () => Sheets.gallery());
    $("#fill-toggle").addEventListener("change", (e) => Grid.setFill(e.target.checked));
    $("#btn-settings").addEventListener("click", () => Settings.open());
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && S.editing && !document.querySelector(".sheet")) Grid.setEditing(false); });
    await poll();
    await loadHistory();
    schedule();
    if (!S.cfg.setup_done || location.hash.startsWith("#onboarding")) Onboarding.start(+(location.hash.split(":")[1] || 0));
    else if (location.hash === "#edit") Grid.setEditing(true);
    else if (location.hash.startsWith("#settings")) Settings.open(location.hash.split(":")[1]);
    else if (location.hash.startsWith("#detail:")) { const id = decodeURIComponent(location.hash.slice(8)); const w = Grid.catalog().find((x) => x.id === id); if (w) Sheets.detail(w); }
  }

  return { init, poll, renderAll, renderTop, renderTabs, setTab, applyLook, schedule, hasAI };
})();

App.init().catch((e) => { const n = $("#notice"); n.hidden = false; n.firstElementChild.textContent = `${t("offline")}: ${e.message}`; });

/* instalable como app (PWA): Chrome solo lo permite en contexto seguro (localhost o HTTPS) */
if ("serviceWorker" in navigator && window.isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {});
