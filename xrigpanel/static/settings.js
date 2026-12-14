/* Ajustes: hoja con listas agrupadas. Los cambios se guardan al momento,
   salvo los del servidor, que requieren reinicio. */
"use strict";
const Settings = (() => {
  const { group, row, sw } = Sheets;
  const WALLS = ["graphite", "ocean", "dusk", "forest", "plain"];
  const segHTML = (name, opts, val) => `<div class="seg" data-seg="${name}" style="width:100%">${opts.map(([v, l]) => `<button type="button" data-v="${esc(String(v))}" aria-pressed="${String(val) === String(v)}" style="flex:1">${esc(l)}</button>`).join("")}</div>`;
  const wallsHTML = (val) => `<div class="walls">${WALLS.map((w) => `<div class="wall-wrap"><button class="wall" data-wall="${w}" data-theme="${document.documentElement.dataset.theme}" aria-pressed="${w === val}" aria-label="${esc(t("wall_" + w))}"></button>${esc(t("wall_" + w))}</div>`).join("")}</div>`;
  function bindSeg(wrap, name, fn) {
    wrap.querySelectorAll(`[data-seg="${name}"] button`).forEach((b) => b.addEventListener("click", () => {
      b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); fn(b.dataset.v);
    }));
  }
  const after = () => { App.applyLook(); Grid.reset(); App.renderAll(); };

  function root() {
    return {
      title: t("settings"),
      render(wrap, ctl) {
        const u = S.cfg.ui;
        const llm = (S.state.devices || []).some((d) => d.kind === "llm") || S.state.providers.find((p) => p.name === "ollama")?.detected;
        wrap.innerHTML =
          `<div class="group-title">${esc(t("set_appearance"))}</div><div class="group">
            <div class="row stack"><div class="ctl"><div class="ctl-head"><span class="l">${esc(t("set_theme"))}</span></div>${segHTML("theme", [["auto", t("v_auto")], ["light", t("v_light")], ["dark", t("v_dark")]], u.theme)}</div></div>
            <div class="row stack"><div class="ctl"><div class="ctl-head"><span class="l">${esc(t("set_wall"))}</span></div>${wallsHTML(u.wallpaper)}</div></div>
            <div class="row stack"><div class="ctl"><div class="ctl-head"><span class="l">${esc(t("set_lang"))}</span></div>${segHTML("lang", [["auto", t("v_auto")], ["es", "Español"], ["en", "English"]], u.lang)}</div></div>
            ${row(esc(t("set_title")), `<input type="text" data-title value="${esc(u.title)}" placeholder="${esc((S.state.devices.find((d) => d.id === "system:host") || {}).name || "")}">`)}
          </div>`
          + group(t("set_tabs"), row(esc(t("set_ai_tab")), sw("data-ai", u.ai_tab), { desc: esc(llm ? t("set_ai_tab_d") : t("onb_no_ai")), ic: "llm", tint: "--pink" }))
          + group("", row(esc(t("set_controls")), sw("data-controls", u.controls), { desc: esc(t("set_controls_d")), ic: "sliders", tint: "--gray" }))
          + group(t("set_data"),
            row(esc(t("set_providers")), "", { nav: true, attrs: 'data-go="providers"', ic: "server", tint: "--blue" })
            + row(esc(t("set_devices")), "", { nav: true, attrs: 'data-go="devices"', ic: "cpu", tint: "--green" })
            + row(esc(t("set_sensors")), "", { nav: true, attrs: 'data-go="sensors"', ic: "thermo", tint: "--orange" }))
          + group("", row(esc(t("set_server")), "", { nav: true, attrs: 'data-go="server"', ic: "globe", tint: "--indigo" }))
          + group(t("set_layout"),
            row(esc(t("grid_fill")), sw("data-fill", u.grid_fill !== false), { desc: esc(t("grid_fill_d")) })
            +
            row(esc(t("set_reset_layout")), "", { cls: "action nav", attrs: "data-reset" })
            + row(esc(t("set_rerun")), "", { cls: "action nav", attrs: "data-rerun" }))
          + group(t("set_backup"),
            row(esc(t("set_export")), "", { cls: "action nav", attrs: "data-export" })
            + `<label class="row action nav"><div class="rl"><div class="t">${esc(t("set_import"))}</div></div><input type="file" accept="application/json" hidden data-import></label>`,
            `XRigPanel ${esc(S.state.version || "")}`);
        bindSeg(wrap, "theme", (v) => { saveConfig({ ui: { theme: v } }); App.applyLook(); ctl.refresh(); });
        bindSeg(wrap, "lang", (v) => { saveConfig({ ui: { lang: v } }); setLang(v); after(); ctl.refresh(); });
        wrap.querySelectorAll("[data-wall]").forEach((b) => b.addEventListener("click", () => {
          saveConfig({ ui: { wallpaper: b.dataset.wall } }); App.applyLook();
          wrap.querySelectorAll("[data-wall]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        }));
        wrap.querySelector("[data-title]").addEventListener("change", (e) => { saveConfig({ ui: { title: e.target.value.trim() } }); App.renderTop(); });
        wrap.querySelector("[data-ai]").addEventListener("change", (e) => {
          const on = e.target.checked;
          saveConfig({ ui: { ai_tab: on }, providers: { ollama: { enabled: on ? "auto" : false } } }, { now: true }).then(() => App.poll());
          if (!on && S.tab === "ai") App.setTab("hardware");
          App.renderTabs();
        });
        wrap.querySelector("[data-controls]").addEventListener("change", (e) => { saveConfig({ ui: { controls: e.target.checked } }); after(); });
        wrap.querySelectorAll("[data-go]").forEach((r) => r.addEventListener("click", () => ctl.push(({ providers, devices, sensors, server })[r.dataset.go]())));
        wrap.querySelector("[data-fill]").addEventListener("change", (e) => Grid.setFill(e.target.checked));
        wrap.querySelector("[data-reset]").addEventListener("click", () => {
          if (!confirm(t("reset_layout_q"))) return;
          const cat = Widgets.catalog(S.tab);
          saveConfig({ layout: { [S.tab]: { items: Widgets.preset(S.tab, "balanced", cat), known: cat.map((w) => w.id) } } });
          Grid.reset(); App.renderAll(); ctl.close();
        });
        wrap.querySelector("[data-rerun]").addEventListener("click", () => { ctl.close(); Onboarding.start(); });
        wrap.querySelector("[data-export]").addEventListener("click", exportCfg);
        wrap.querySelector("[data-import]").addEventListener("change", async (e) => {
          const f = e.target.files[0]; if (!f) return;
          try { const c = JSON.parse(await f.text()); await api("/api/config", c); S.cfg = await api("/api/config"); setLang(S.cfg.ui.lang); after(); toast(t("saved")); ctl.refresh(); }
          catch (err) { toast(err.message, true); }
        });
      },
    };
  }

  function providers() {
    return {
      title: t("set_providers"),
      render(wrap) {
        const st = Object.fromEntries((S.state.providers || []).map((p) => [p.name, p]));
        wrap.innerHTML = `<div class="group-foot" style="margin-top:4px">${esc(t("hint_providers"))}</div>` + Object.entries(S.cfg.providers).map(([name, opts]) => {
          const p = st[name] || { title: name, status: "idle" };
          const en = opts.enabled === true ? "true" : opts.enabled === false ? "false" : "auto";
          const color = { ok: "--green", error: "--red", missing: "--gray", off: "--gray" }[p.status] || "--gray";
          const fields = Object.entries(opts).filter(([k]) => k !== "enabled").map(([k, v]) =>
            row(esc(t("f_" + k)), `<input type="text" data-p="${name}" data-k="${k}" ${Array.isArray(v) ? 'data-list="1"' : ""} value="${esc(Array.isArray(v) ? v.join(", ") : v)}">`)).join("");
          return `<div class="group-title" style="display:flex;justify-content:space-between"><span>${esc(p.title)}</span><span style="text-transform:none;color:var(${color})">● ${esc(t("st_" + p.status))}${p.took_ms != null && p.status === "ok" ? ` · ${p.took_ms} ms` : ""}</span></div>
            <div class="group"><div class="row stack"><div class="ctl">${segHTML("en-" + name, [["auto", t("v_auto")], ["true", t("v_on")], ["false", t("v_off")]], en)}</div></div>${fields}</div>
            <div class="group-foot">${esc(p.description || "")}${p.error ? `<br><span style="color:var(--red)">${esc(p.error)}</span>` : ""}</div>`;
        }).join("");
        Object.keys(S.cfg.providers).forEach((name) => bindSeg(wrap, "en-" + name, (v) => {
          saveConfig({ providers: { [name]: { enabled: v === "true" ? true : v === "false" ? false : "auto" } } }, { now: true }).then(() => App.poll());
        }));
        wrap.querySelectorAll("input[data-p]").forEach((i) => i.addEventListener("change", () => {
          const v = i.dataset.list ? i.value.split(",").map((s) => s.trim()).filter(Boolean) : i.value.trim();
          saveConfig({ providers: { [i.dataset.p]: { [i.dataset.k]: v } } }, { now: true }).then(() => App.poll());
        }));
      },
    };
  }

  function devices() {
    return {
      title: t("set_devices"),
      render(wrap, ctl) {
        const list = (S.state.devices || []);
        wrap.innerHTML = group("", list.map((d) => row(esc(devLabel(d)), devCfg(d.id).hidden ? esc(t("f_hidden")) : esc(t("k_" + devKind(d))),
          { nav: true, attrs: `data-dev="${esc(d.id)}"`, ic: KIND_ICON[devKind(d)] || "gauge", tint: KIND_TINT[devKind(d)] || "--blue", desc: d.label !== d.name ? esc(d.name) : "" })).join(""));
        wrap.querySelectorAll("[data-dev]").forEach((r) => r.addEventListener("click", () => ctl.push(deviceEdit(r.dataset.dev))));
      },
    };
  }
  function deviceEdit(id) {
    const d = devById(id);
    return {
      title: devLabel(d),
      render(wrap) {
        const c = devCfg(id);
        wrap.innerHTML = group("", row(esc(t("f_name")), `<input type="text" data-l value="${esc(c.label || "")}" placeholder="${esc(d.name)}">`)
          + row(esc(t("f_kind")), `<select data-k><option value="">${esc(t("k_" + d.kind))} · ${esc(t("v_auto"))}</option>${Draw.KINDS.map((k) => `<option value="${k}" ${c.kind === k ? "selected" : ""}>${esc(t("k_" + k))}</option>`).join("")}</select>`)
          + row(esc(t("f_hidden")), sw("data-h", c.hidden)), `<span style="font-family:ui-monospace,monospace">${esc(id)}</span>`);
        const save = (patch) => {
          const cur = { ...devCfg(id), ...patch };
          Object.keys(cur).forEach((k) => (cur[k] === "" || cur[k] === false) && delete cur[k]);
          const all = { ...(S.cfg.devices || {}) }; if (Object.keys(cur).length) all[id] = cur; else delete all[id];
          S.cfg.devices = all; saveConfig({ devices: all }); App.renderAll();
        };
        wrap.querySelector("[data-l]").addEventListener("change", (e) => save({ label: e.target.value.trim() }));
        wrap.querySelector("[data-k]").addEventListener("change", (e) => save({ kind: e.target.value }));
        wrap.querySelector("[data-h]").addEventListener("change", (e) => save({ hidden: e.target.checked }));
      },
    };
  }

  function sensors() {
    return {
      title: t("set_sensors"),
      render(wrap, ctl) {
        wrap.innerHTML = `<div class="group-foot" style="margin-top:4px">${esc(t("hint_sensors"))}</div>` + group("", (S.state.devices || []).filter((d) => d.sensors.length).map((d) =>
          row(esc(devLabel(d)), String(d.sensors.length), { nav: true, attrs: `data-dev="${esc(d.id)}"`, ic: KIND_ICON[devKind(d)] || "gauge", tint: KIND_TINT[devKind(d)] || "--blue" })).join(""));
        wrap.querySelectorAll("[data-dev]").forEach((r) => r.addEventListener("click", () => ctl.push(sensorEdit(r.dataset.dev))));
      },
    };
  }
  function sensorEdit(id) {
    const d = devById(id);
    return {
      title: devLabel(d),
      render(wrap) {
        wrap.innerHTML = d.sensors.map((s) => {
          const k = `${id}/${s.key}`, c = (S.cfg.sensors || {})[k] || {}, th = thresholds(id, s.key, s.kind);
          const hasTh = s.kind === "temp" || s.unit === "%";
          return `<div class="group-title">${esc(senLabel(d, s))} · ${FMT.value(s.value, s.unit)}</div><div class="group" data-s="${esc(k)}">
            ${row(esc(t("f_name")), `<input type="text" data-f="label" value="${esc(c.label || "")}" placeholder="${esc(s.label || senLabel(d, s))}">`)}
            ${row(esc(t("f_hidden")), sw('data-f="hidden"', c.hidden))}
            ${hasTh ? row(esc(t("f_warn")), `<input type="number" data-f="warn" value="${c.warn ?? ""}" placeholder="${th.warn ?? ""}">`) + row(esc(t("f_crit")), `<input type="number" data-f="crit" value="${c.crit ?? ""}" placeholder="${th.crit ?? ""}">`) : ""}</div>`;
        }).join("");
        wrap.querySelectorAll("[data-f]").forEach((i) => i.addEventListener("change", () => {
          const k = i.closest("[data-s]").dataset.s, f = i.dataset.f;
          let v = i.type === "checkbox" ? i.checked : i.value.trim();
          if (i.type === "number" && v !== "") v = +v;
          const cur = { ...((S.cfg.sensors || {})[k] || {}), [f]: v };
          Object.keys(cur).forEach((x) => (cur[x] === "" || cur[x] === false) && delete cur[x]);
          const all = { ...(S.cfg.sensors || {}) }; if (Object.keys(cur).length) all[k] = cur; else delete all[k];
          S.cfg.sensors = all; saveConfig({ sensors: all }); App.renderAll();
        }));
      },
    };
  }

  function server() {
    let draft;
    return {
      title: t("set_server"),
      right: { label: t("apply"), bold: true, onClick: async () => {
        try {
          const old = S.cfg.server;
          const r = await api("/api/config", { server: draft });
          if (draft.token && draft.token !== "********") { S.token = draft.token; localStorage.setItem("xrigpanel_token", draft.token); }
          S.cfg = await api("/api/config").catch(() => S.cfg);
          App.schedule();
          if (r.restart) {
            toast(t("restarting"));
            const host = ["0.0.0.0", "::"].includes(draft.bind) ? location.hostname : draft.bind;
            setTimeout(() => { location.href = `${location.protocol}//${host}:${draft.port}/`; }, 2500);
          } else toast(t("saved"));
          Sheets.close();
        } catch (e) { toast(e.message, true); }
      } },
      render(wrap) {
        draft = { ...S.cfg.server };
        const inp = (k, type = "text", extra = "") => `<input type="${type}" data-k="${k}" value="${esc(draft[k])}" ${extra}>`;
        wrap.innerHTML = group("",
          row(esc(t("f_bind")), inp("bind", "text", 'list="binds"') + '<datalist id="binds"><option value="127.0.0.1"><option value="0.0.0.0"></datalist>')
          + row(esc(t("f_port")), inp("port", "number"))
          + row(esc(t("f_token")), inp("token", "password") + `<button class="small-btn" data-gen>${esc(t("generate"))}</button>`), esc(t("hint_server")))
          + group("", row(esc(t("f_interval")), inp("interval", "number", 'step="0.5" min="0.5"')) + row(esc(t("f_retention")), inp("retention_hours", "number", 'min="1"')));
        wrap.querySelectorAll("[data-k]").forEach((i) => i.addEventListener("input", () => { draft[i.dataset.k] = i.type === "number" ? +i.value : i.value.trim(); }));
        wrap.querySelector("[data-gen]").addEventListener("click", () => {
          const a = new Uint8Array(18); crypto.getRandomValues(a);
          const tok = btoa(String.fromCharCode(...a)).replace(/[+/=]/g, "");
          const i = wrap.querySelector('[data-k="token"]'); i.type = "text"; i.value = tok; draft.token = tok;
        });
      },
    };
  }

  function exportCfg() {
    const blob = new Blob([JSON.stringify(S.cfg, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "xrigpanel-config.json"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  return { open: (sub) => { const c = Sheets.open(root()); if (sub) c.push(({ providers, devices, sensors, server })[sub]()); } };
})();
