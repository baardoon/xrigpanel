.pragma library
// Resume /api/state de XRigPanel en lo poco que enseña el widget.
// Todo lo que llega del servidor se trata como no fiable: se acotan tamaños y tipos.

var MAX_DEVICES = 200
var MAX_NAME = 60

function num(v) { return typeof v === "number" && isFinite(v) ? v : null }
function str(v) { return typeof v === "string" ? v.slice(0, MAX_NAME) : "" }
function sensors(d) { return Array.isArray(d && d.sensors) ? d.sensors.slice(0, 400) : [] }
function find(d, key) { var ss = sensors(d); for (var i = 0; i < ss.length; i++) if (ss[i] && ss[i].key === key) return ss[i]; return null }
function val(d, key) { var s = find(d, key); return s ? num(s.value) : null }

function devKind(d, cfg) {
  var o = cfg && cfg.devices && cfg.devices[d.id]
  return (o && typeof o.kind === "string" && o.kind) || str(d.kind)
}
function devName(d, cfg) {
  var o = cfg && cfg.devices && cfg.devices[d.id]
  return str((o && o.label) || d.name || d.id)
}

// Mismos umbrales por defecto que el panel, con los cambios del usuario encima.
function thresholds(cfg, id, key, kind) {
  var w = 80, c = 92
  if (key === "liquid" || kind === "pump" || kind === "aio") { w = 45; c = 55 }
  else if (kind === "gpu") { w = 80; c = 88 }
  var o = cfg && cfg.sensors && cfg.sensors[id + "/" + key]
  if (o && num(o.warn) !== null) w = o.warn
  if (o && num(o.crit) !== null) c = o.crit
  return { warn: w, crit: c }
}
function level(v, th) { return v === null ? "" : v >= th.crit ? "crit" : v >= th.warn ? "warn" : "" }
function worse(a, b) { return a === "crit" || b === "crit" ? "crit" : a === "warn" || b === "warn" ? "warn" : "" }
function avg(list) { return list.length ? list.reduce(function (a, b) { return a + b }, 0) / list.length : null }

function summarize(state, cfg) {
  var out = { ok: false, cpu: null, gpu: null, cooling: null, llm: null, alert: "" }
  if (!state || !Array.isArray(state.devices)) return out
  out.ok = true
  var devs = state.devices.slice(0, MAX_DEVICES).filter(function (d) {
    return d && typeof d.id === "string" && !(cfg && cfg.devices && cfg.devices[d.id] && cfg.devices[d.id].hidden)
  })

  var cpu = devs.filter(function (d) { return devKind(d, cfg) === "cpu" })[0]
  if (cpu) {
    var ct = val(cpu, "temp")
    out.cpu = { name: devName(cpu, cfg), util: val(cpu, "util"), temp: ct, level: level(ct, thresholds(cfg, cpu.id, "temp", "cpu")) }
    out.alert = worse(out.alert, out.cpu.level)
  }

  var gpu = devs.filter(function (d) { return d.provider === "nvidia" })[0]
    || devs.filter(function (d) { return devKind(d, cfg) === "gpu" && val(d, "temp") !== null })[0]
  if (gpu) {
    var gt = val(gpu, "temp"), vr = find(gpu, "vram")
    out.gpu = { name: devName(gpu, cfg), util: val(gpu, "util"), temp: gt, power: val(gpu, "power"),
                vram: vr ? num(vr.value) : null, vramMax: vr ? num(vr.max) : null,
                level: level(gt, thresholds(cfg, gpu.id, "temp", "gpu")) }
    out.alert = worse(out.alert, out.gpu.level)
  }

  var pump = devs.filter(function (d) { var k = devKind(d, cfg); return k === "pump" || k === "aio" })[0]
  var fanRpm = function (d) { var s = sensors(d).filter(function (x) { return x && x.kind === "rpm" })[0]; return s ? num(s.value) : null }
  var caseRpm = []
  devs.filter(function (d) { return devKind(d, cfg) === "board" }).forEach(function (d) {
    sensors(d).forEach(function (s) {
      if (s && s.kind === "rpm" && !s.idle && !/cpu|pump|aio|opt/i.test(String(s.label || "")) && num(s.value) !== null) caseRpm.push(s.value)
    })
  })
  if (pump) {
    var hub = pump.id.split(":").slice(0, 2).join(":") + ":"
    var fans = devs.filter(function (d) { return devKind(d, cfg) === "fan" && d.id.indexOf(hub) === 0 })
    var rad = fans.map(fanRpm).filter(function (v) { return v !== null })
    sensors(pump).forEach(function (s) { if (s && /^fan\d*_rpm$/.test(s.key) && num(s.value) !== null) rad.push(s.value) })
    var liq = find(pump, "liquid") || sensors(pump).filter(function (s) { return s && s.kind === "temp" })[0]
    var lt = liq ? num(liq.value) : null
    var pr = val(pump, "rpm"); if (pr === null) pr = val(pump, "pump_rpm")
    out.cooling = { name: devName(pump, cfg), liquid: lt, pump: pr, radiator: avg(rad), radiatorCount: rad.length,
                    caseFans: avg(caseRpm), level: level(lt, thresholds(cfg, pump.id, liq ? liq.key : "liquid", "pump")) }
    out.alert = worse(out.alert, out.cooling.level)
  } else if (caseRpm.length) {
    out.cooling = { name: "", liquid: null, pump: null, radiator: null, radiatorCount: 0, caseFans: avg(caseRpm), level: "" }
  }

  var llm = devs.filter(function (d) { return d.kind === "llm" })[0]
  var aiOn = !(cfg && cfg.ui && cfg.ui.ai_tab === false)
  if (llm && aiOn) {
    var x = llm.extra || {}
    var loaded = Array.isArray(x.loaded) ? x.loaded.slice(0, 8).map(function (m) { return str(m && m.name) }).filter(Boolean) : []
    out.llm = { up: x.up === true, version: str(llm.info && llm.info.version), loaded: loaded }
  }
  return out
}

// URL del panel a partir de su config (bind 0.0.0.0 también escucha en localhost).
function baseUrl(cfg) {
  var s = (cfg && cfg.server) || {}
  var port = num(s.port) !== null && s.port > 0 && s.port < 65536 ? Math.round(s.port) : 8787
  var host = typeof s.bind === "string" && /^[0-9.]+$/.test(s.bind) && s.bind !== "0.0.0.0" ? s.bind : "127.0.0.1"
  return "http://" + host + ":" + port
}
function token(cfg) {
  var t = cfg && cfg.server && cfg.server.token
  return typeof t === "string" && /^[\x21-\x7e]{1,200}$/.test(t) ? t : ""
}
