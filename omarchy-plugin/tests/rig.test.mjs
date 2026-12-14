// node tests/rig.test.mjs — prueba Rig.js sin el shell
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const src = readFileSync(new URL("../Rig.js", import.meta.url), "utf8").replace(".pragma library", "");
const Rig = new Function(src + "; return { summarize, baseUrl, token };")();

const state = { devices: [
  { id: "system:cpu", kind: "cpu", name: "<img src=x>CPU", sensors: [{ key: "temp", value: 95, kind: "temp" }, { key: "util", value: 12 }] },
  { id: "nvidia:0", kind: "gpu", provider: "nvidia", name: "GPU", sensors: [{ key: "temp", value: 50 }, { key: "vram", value: 2e9, max: 12e9 }] },
  { id: "olh:A:14", kind: "pump", name: "AIO", sensors: [{ key: "rpm", value: 2300, kind: "rpm" }, { key: "liquid", value: 31, kind: "temp" }] },
  { id: "olh:A:13", kind: "fan", name: "F1", sensors: [{ key: "rpm", value: 800, kind: "rpm" }] },
  { id: "olh:A:15", kind: "fan", name: "F2", sensors: [{ key: "rpm", value: 700, kind: "rpm" }] },
  { id: "hwmon:nct", kind: "board", name: "B", sensors: [{ key: "fan1", label: "CPU Fan", value: 2300, kind: "rpm" }, { key: "fan3", label: "System Fan #1", value: 1200, kind: "rpm" }, { key: "fan4", label: "System Fan #2", value: 0, kind: "rpm", idle: true }] },
  { id: "ollama", kind: "llm", name: "Ollama", info: { version: "1.0" }, extra: { up: true, loaded: [{ name: "qwen3:14b" }] }, sensors: [] },
] };
const r = Rig.summarize(state, { sensors: { "nvidia:0/temp": { warn: 40, crit: 60 } } });
assert.equal(r.cpu.level, "crit");
assert.equal(r.gpu.level, "warn");            // umbral del usuario aplicado
assert.equal(r.alert, "crit");
assert.equal(r.cooling.liquid, 31);
assert.equal(r.cooling.radiator, 750);
assert.equal(r.cooling.radiatorCount, 2);
assert.equal(r.cooling.caseFans, 1200);       // sin CPU Fan ni conectores vacíos
assert.deepEqual(r.llm.loaded, ["qwen3:14b"]);
assert.equal(r.cpu.name, "<img src=x>CPU");    // se muestra tal cual, como texto plano
assert.equal(Rig.summarize(state, { ui: { ai_tab: false } }).llm, null);
assert.equal(Rig.summarize({ nope: 1 }, null).ok, false);
assert.equal(Rig.baseUrl({ server: { bind: "0.0.0.0", port: 8787 } }), "http://127.0.0.1:8787");
assert.equal(Rig.baseUrl({ server: { bind: "evil;rm", port: 99999 } }), "http://127.0.0.1:8787");
assert.equal(Rig.token({ server: { token: "abc def" } }), "");
// todo el texto del widget va en PlainText
const qml = readFileSync(new URL("../BarWidget.qml", import.meta.url), "utf8");
const texts = qml.match(/\n\s*Text \{[\s\S]*?\n\s*\}/g) || [];
assert.ok(texts.length > 0 && texts.every((b) => b.includes("Text.PlainText")), "todos los Text en PlainText");
console.log("ok");
