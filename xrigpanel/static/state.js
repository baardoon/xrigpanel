/* Estado compartido, API y utilidades. */
"use strict";
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = Charts.esc;
const RANGES = [[300, "5m"], [900, "15m"], [3600, "1h"], [21600, "6h"], [86400, "24h"], [172800, "48h"]];
const SIZES = { s: [1, 1], m: [2, 1], l: [2, 2], xl: [4, 2] };
const KIND_TINT = { cooling: "--teal", gpu: "--green", cpu: "--blue", pump: "--teal", aio: "--teal", fan: "--indigo", fanhub: "--indigo",
  board: "--indigo", memory: "--orange", drive: "--gray", network: "--blue", system: "--gray", sensor: "--orange", psu: "--yellow", llm: "--pink" };

const S = {
  cfg: null, state: { devices: [], providers: [] }, hist: null, range: 3600, tab: "hardware",
  token: localStorage.getItem("xrigpanel_token") || localStorage.getItem("rigpanel_token") || "", editing: false, dirty: new Map(),
};

/* ---------------------------------------------------------------- API */
async function api(path, body) {
  const opt = { headers: {} };
  if (S.token) opt.headers["X-Token"] = S.token;
  if (body !== undefined) { opt.method = "POST"; opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body); }
  const r = await fetch(path, opt);
  if (r.status === 401) {
    const tok = prompt(t("token_prompt"));
    if (tok) { S.token = tok; localStorage.setItem("xrigpanel_token", tok); return api(path, body); }
    throw new Error("401");
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok && body !== undefined) throw new Error(j.msg || r.statusText);
  return j;
}

function toast(msg, err = false) {
  const el = $("#toast");
  el.innerHTML = `${icon(err ? "warn" : "check", 16)}<span>${esc(msg)}</span>`;
  el.className = "toast glass show" + (err ? " err" : "");
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove("show"), err ? 5000 : 2200);
}

async function act(device, control, value, btn) {
  if (btn) btn.disabled = true;
  try {
    const r = await api("/api/action", { device, control, value });
    toast(r.msg || "OK");
    setTimeout(() => App.poll(), 500);
  } catch (e) {
    toast(e.message === "helper_missing" ? t("needs_root") : e.message, true);
  } finally { if (btn) btn.disabled = false; }
}

/* Guarda cambios parciales de configuración, agrupándolos */
let pendingCfg = null, cfgTimer = null;
function saveConfig(patch, { now = false } = {}) {
  pendingCfg = deepMerge(pendingCfg || {}, patch);
  S.cfg = deepMerge(S.cfg, patch);
  clearTimeout(cfgTimer);
  const run = async () => {
    const body = pendingCfg; pendingCfg = null;
    try { await api("/api/config", body); } catch (e) { toast(e.message, true); }
  };
  if (now) return run();
  cfgTimer = setTimeout(run, 500);
}
/* si se recarga o cierra la página antes de que se envíe, mandarlo igualmente */
addEventListener("pagehide", () => {
  if (!pendingCfg) return;
  clearTimeout(cfgTimer);
  const headers = { "Content-Type": "application/json" };
  if (S.token) headers["X-Token"] = S.token;
  fetch("/api/config", { method: "POST", headers, body: JSON.stringify(pendingCfg), keepalive: true }).catch(() => {});
  pendingCfg = null;
});
function deepMerge(a, b) {
  const out = Array.isArray(a) ? [...a] : { ...(a || {}) };
  for (const [k, v] of Object.entries(b || {})) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) && typeof out[k] === "object" && !Array.isArray(out[k]) ? deepMerge(out[k], v) : v;
  }
  return out;
}

/* ---------------------------------------------------------------- ajustes por dispositivo/sensor */
const devCfg = (id) => (S.cfg.devices || {})[id] || {};
const senCfg = (dev, key) => (S.cfg.sensors || {})[dev === "_minor" ? key : `${dev}/${key}`] || {};
const devKind = (d) => devCfg(d.id).kind || d.kind;
const devLabel = (d) => devCfg(d.id).label || d.name;
const devById = (id) => (S.state.devices || []).find((d) => d.id === id);
function senLabel(d, s) {
  const c = senCfg(d.id, s.key).label;
  if (c) return c;
  if (s.label) return s.label;
  const base = s.key.replace(/:.*/, "");
  return hasT("s_" + base) ? t("s_" + base) : s.key;
}
function thresholds(devId, key, kind) {
  const c = senCfg(devId, key);
  const dev = devById(devId);
  let warn = null, crit = null;
  if (kind === "temp") {
    const k = dev ? devKind(dev) : "";
    if (key === "liquid" || k === "pump" || k === "aio") [warn, crit] = [45, 55];
    else if (k === "gpu") [warn, crit] = [80, 88];
    else if (k === "drive") [warn, crit] = [65, 75];
    else [warn, crit] = [80, 92];
  }
  if (key.startsWith("fs:")) [warn, crit] = [85, 95];
  if (c.warn !== undefined && c.warn !== "") warn = +c.warn;
  if (c.crit !== undefined && c.crit !== "") crit = +c.crit;
  return { warn, crit };
}
function level(devId, s) {
  const th = thresholds(devId, s.key, s.kind);
  if (th.crit != null && s.value >= th.crit) return "crit";
  if (th.warn != null && s.value >= th.warn) return "warn";
  return "";
}
const sensorMap = (d) => Object.fromEntries(d.sensors.map((s) => [s.key, s]));
const tintOf = (kind) => `var(${KIND_TINT[kind] || "--blue"})`;

/* sensores que se muestran como filas (los que van solo a gráficas se omiten) */
const CHART_ONLY = new Set(["disk_io", "net", "cpu_modes", "model_mem", "gpu_util", "fans_pct", "fs"]);
function rowSensors(d) {
  const kind = devKind(d);
  if (kind === "network" && d.id === "system:net") {
    const sum = (p) => d.sensors.filter((s) => s.key.startsWith(p)).reduce((a, s) => a + s.value, 0);
    return [{ key: "rx", label: "↓", value: sum("rx:"), unit: "B/s", kind: "bps" }, { key: "tx", label: "↑", value: sum("tx:"), unit: "B/s", kind: "bps" }];
  }
  if (d.id === "system:storage") return d.sensors.filter((s) => s.key.startsWith("fs:") && !senCfg(d.id, s.key).hidden);
  return d.sensors.filter((s) => !s.hidden_card && !CHART_ONLY.has(s.chart) && !senCfg(d.id, s.key).hidden);
}
/* cifra principal y secundaria de cada tipo */
function heroOf(d) {
  const m = sensorMap(d), kind = devKind(d), rows = rowSensors(d);
  const pick = (...ks) => ks.map((k) => m[k]).find(Boolean);
  let a, b;
  switch (kind) {
    case "gpu": a = pick("util") || rows[0]; b = pick("temp") || rows.find((s) => s.kind === "temp"); break;
    case "cpu": a = pick("util"); b = pick("temp"); break;
    case "pump": case "aio": a = pick("liquid") || rows.find((s) => s.kind === "temp"); b = pick("rpm", "pump_rpm"); break;
    case "fan": a = pick("rpm") || rows.find((s) => s.kind === "rpm"); b = null; break;
    case "memory": a = pick("util"); b = pick("used"); break;
    case "system": a = pick("uptime"); break;
    default: a = rows.find((s) => s.kind === "temp") || rows[0]; b = rows.find((s) => s !== a);
  }
  a = a || rows[0]; if (b === a) b = null;
  return [a, b];
}

/* ---------------------------------------------------------------- gráficas */
function chartDefs() {
  const devs = (S.state.devices || []).filter((d) => !devCfg(d.id).hidden);
  const defs = [];
  const sk = (d, s) => `${d.id}/${s.key}`;
  const vis = (d, s) => !senCfg(d.id, s.key).hidden && !s.idle;
  const name = (d, s) => `${devLabel(d)} · ${senLabel(d, s)}`;
  const nv = devs.filter((d) => d.provider === "nvidia");
  nv.forEach((g) => {
    const suf = nv.length > 1 ? ` · ${devLabel(g)}` : "";
    defs.push({ id: `gpu_util:${g.id}`, tab: "hardware", title: t("ch_gpu_util") + suf, unit: "%", max: 100, icon: "gpu", tint: "--green", dev: g.id,
      series: g.sensors.filter((s) => ["util", "memutil", "tensor", "dram"].includes(s.key)).map((s) => ({ key: sk(g, s), label: senLabel(g, s) })) });
    const v = g.sensors.find((s) => s.key === "vram");
    if (v) defs.push({ id: `vram:${g.id}`, tab: "hardware", title: t("ch_vram") + suf, unit: "B", icon: "memory", tint: "--green", dev: g.id,
      series: [{ key: sk(g, v), label: t("s_used") }, ...(v.max ? [{ constant: v.max, label: t("s_total"), dashed: true }] : [])] });
  });
  const collect = (pred) => {
    const out = [];
    devs.forEach((d) => d.sensors.forEach((s) => { if (vis(d, s) && pred(d, s)) out.push({ key: sk(d, s), label: name(d, s), dashed: s.key === "power_limit" }); }));
    return out;
  };
  defs.push({ id: "temps", tab: "hardware", title: t("ch_temps"), unit: "C", icon: "thermo", tint: "--orange", series: collect((d, s) => s.kind === "temp") });
  defs.push({ id: "power", tab: "hardware", title: t("ch_power"), unit: "W", icon: "bolt", tint: "--yellow", series: collect((d, s) => s.kind === "power") });
  defs.push({ id: "fans_rpm", tab: "hardware", title: t("ch_fans_rpm"), unit: "RPM", icon: "fan", tint: "--indigo", series: collect((d, s) => s.kind === "rpm") });
  defs.push({ id: "fans_pct", tab: "hardware", title: t("ch_fans_pct"), unit: "%", max: 100, icon: "fan", tint: "--indigo", series: collect((d, s) => s.chart === "fans_pct") });
  defs.push({ id: "clocks", tab: "hardware", title: t("ch_clocks"), unit: "MHz", icon: "gauge", tint: "--blue", series: collect((d, s) => s.kind === "clock") });
  const cpu = devs.find((d) => d.id === "system:cpu");
  if (cpu) defs.push({ id: "cpu", tab: "hardware", title: t("ch_cpu"), unit: "%", icon: "cpu", tint: "--blue", dev: cpu.id,
    series: cpu.sensors.filter((s) => s.key.startsWith("mode_") && !/nice|steal/.test(s.key)).map((s) => ({ key: sk(cpu, s), label: s.key.slice(5) })) });
  if (cpu) {
    const cs = cpu.sensors.filter((s) => s.chart === "cpu_cores");
    if (cs.length > 1 && cs.length <= 8) defs.push({ id: "cpu_cores", tab: "hardware", title: t("ch_cpu_cores"), unit: "%", max: 100, icon: "cpu", tint: "--blue", dev: cpu.id,
      series: cs.map((s) => ({ key: sk(cpu, s), label: t("core_n", s.key.slice(4)) })) });
  }
  if (devs.find((d) => d.id === "system:mem")) defs.push({ id: "mem", tab: "hardware", title: t("ch_mem"), unit: "B", icon: "memory", tint: "--orange", dev: "system:mem",
    series: [{ key: "system:mem/used", label: t("s_used") }, { key: "system:mem/cache", label: t("s_cache") }, { key: "system:mem/total", label: t("s_total"), dashed: true }] });
  const net = devs.find((d) => d.id === "system:net");
  if (net) defs.push({ id: "net", tab: "hardware", title: t("ch_net"), unit: "B/s", icon: "network", tint: "--blue", dev: net.id,
    series: net.sensors.filter((s) => vis(net, s)).map((s) => ({ key: sk(net, s), label: s.label, negate: s.negative })) });
  const st = devs.find((d) => d.id === "system:storage");
  if (st) defs.push({ id: "disk_io", tab: "hardware", title: t("ch_disk_io"), unit: "B/s", icon: "disk", tint: "--gray", dev: st.id,
    series: st.sensors.filter((s) => s.chart === "disk_io" && vis(st, s)).map((s) => ({ key: sk(st, s), label: s.label, negate: s.negative })) });
  const llm = devs.find((d) => d.kind === "llm");
  if (llm) {
    const keys = Object.keys(S.hist?.series || {}).filter((k) => k.startsWith(`${llm.id}/vram:`) || k.startsWith(`${llm.id}/ram:`)).sort();
    defs.push({ id: "model_mem", tab: "ai", title: t("ch_model_mem"), unit: "B", icon: "layers", tint: "--pink",
      series: keys.map((k) => ({ key: k, label: `${k.split(":").slice(1).join(":")} · ${k.includes("/vram:") ? "VRAM" : "RAM"}` })), always: true });
    defs.push({ id: "activity", tab: "ai", title: t("ch_activity"), unit: "", icon: "llm", tint: "--pink", series: [{ key: `${llm.id}/loaded`, label: t("s_loaded") }] });
    nv.slice(0, 1).forEach((g) => defs.push({ id: `ai_gpu_util`, tab: "ai", title: t("ch_gpu_util"), unit: "%", max: 100, icon: "gpu", tint: "--green",
      series: g.sensors.filter((s) => ["util", "tensor", "dram"].includes(s.key)).map((s) => ({ key: sk(g, s), label: senLabel(g, s) })) }));
  }
  return defs.filter((d) => d.series.length || d.always);
}

/* serie lista para Charts a partir de una definición */
function seriesFor(def) {
  if (!S.hist) return [];
  return def.series.map((s, i) => {
    let data;
    if (s.constant != null) data = [[S.hist.start, s.constant], [S.hist.end, s.constant]];
    else data = (S.hist.series[s.key] || []).map(([ts, v]) => [ts, s.negate ? -v : v]);
    return { id: s.key || s.label, label: s.label, color: i < 8 ? `--s${i + 1}` : "--gray", data, dashed: s.dashed };
  });
}

/* gráfica ad hoc de un dispositivo: un grupo por unidad */
function deviceChartDefs(d) {
  const groups = {};
  d.sensors.forEach((s) => {
    if (s.counter || s.idle || s.unit === "" || s.unit === "V" || senCfg(d.id, s.key).hidden || s.chart === "cpu_modes") return;
    if (s.chart === "cpu_cores") { (groups.cores ||= []).push(s); return; }
    (groups[s.unit] ||= []).push(s);
  });
  const order = ["C", "%", "cores", "RPM", "W", "MHz", "B", "B/s", "s"];
  return Object.entries(groups).sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([unit, list]) => ({
    id: `dev:${d.id}:${unit}`, title: unit === "cores" ? t("ch_cpu_cores") : list.length === 1 ? senLabel(d, list[0]) : ({ C: t("s_temp"), "%": t("s_util"), RPM: t("s_rpm"), W: t("s_power"), MHz: t("s_clock"), B: t("ch_mem"), "B/s": t("network") }[unit] || unit),
    unit: unit === "cores" ? "%" : unit, max: unit === "%" || unit === "cores" ? 100 : null,
    series: list.slice(0, 8).map((s) => ({ key: `${d.id}/${s.key}`, label: s.chart === "cpu_cores" ? t("core_n", s.key.slice(4)) : senLabel(d, s), negate: s.negative, dashed: s.key === "power_limit" })),
  }));
}
