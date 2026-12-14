/* Rejilla de widgets: disposición, modo edición, arrastrar, redimensionar y quitar.
 *
 * Cada widget se coloca en una celda concreta (columna, fila) calculada aquí, no por
 * el flujo automático de CSS, así lo que se ve y lo que se arrastra siempre coinciden.
 * Dos modos (ui.grid_fill):
 *   true  → rellenar huecos: los widgets se empaquetan en orden, sin dejar espacios.
 *   false → colocación libre: cada widget guarda su posición (por nº de columnas) y
 *           los huecos se respetan; solo se empuja hacia abajo lo que estorba.
 */
"use strict";
const Grid = (() => {
  let host;
  const inst = new Map(); // id -> { el, widget, size, sig }
  let cols = 4, cellW = 170, cellH = 170, gap = 16;
  let cat = [];
  let act = null; // interacción en curso: { type: "drag" | "resize", ... }
  let placed = new Map(); // id -> [x, y] de la última disposición aplicada

  const fill = () => S.cfg.ui.grid_fill !== false;
  const items = (tab = S.tab) => ((S.cfg.layout || {})[tab] || {}).items || [];
  function setItems(list, tab = S.tab) {
    const known = ((S.cfg.layout || {})[tab] || {}).known || [];
    saveConfig({ layout: { [tab]: { items: list, known } } });
  }
  function spans(size) { const [w, h] = SIZES[size] || [1, 1]; return [Math.min(w, cols), h]; }

  function measure() {
    const width = host.clientWidth;
    gap = width < 560 ? 12 : 16;
    cols = Math.max(2, Math.min(8, Math.floor((width + gap) / (150 + gap))));
    if (cols % 2 && cols > 2) cols -= 1; // número par: los widgets 2×N encajan sin huecos
    cellW = (width - gap * (cols - 1)) / cols;
    cellH = Math.min(cellW, 190);
    host.style.setProperty("--cols", cols);
    host.style.setProperty("--cell", `${cellH}px`);
    host.style.setProperty("--gap", `${gap}px`);
    document.documentElement.style.setProperty("--cell", `${cellH}px`);
  }

  /* ---------------------------------------------------------------- motor de colocación */
  function engine() {
    const occ = new Set();
    const key = (x, y) => y * 64 + x;
    const fits = (x, y, w, h) => {
      if (x < 0 || y < 0 || x + w > cols) return false;
      for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) if (occ.has(key(c, r))) return false;
      return true;
    };
    const take = (x, y, w, h) => { for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) occ.add(key(c, r)); };
    const firstFit = (w, h, fromY = 0) => {
      for (let y = fromY; y < 500; y++) for (let x = 0; x <= cols - w; x++) if (fits(x, y, w, h)) return [x, y];
      return [0, 500];
    };
    return { fits, take, firstFit };
  }
  const savedPos = (it) => { const p = it.pos && it.pos[cols]; return Array.isArray(p) && p.length === 2 ? p : null; };

  /* list: elementos visibles; pin: { id, x, y } (el que se arrastra o redimensiona) */
  function layout(list, pin = null) {
    const E = engine(), pos = new Map();
    const dims = (it) => spans(it.size);
    if (pin) {
      const it = list.find((i) => i.id === pin.id);
      if (it) { const [w, h] = dims(it); const x = Math.max(0, Math.min(cols - w, pin.x)); E.take(x, pin.y, w, h); pos.set(it.id, [x, pin.y]); }
    }
    const rest = list.filter((i) => !pos.has(i.id));
    if (fill()) {
      rest.forEach((it) => { const [w, h] = dims(it); const p = E.firstFit(w, h); E.take(p[0], p[1], w, h); pos.set(it.id, p); });
      return pos;
    }
    // colocación libre: primero los que tienen sitio guardado (de arriba abajo), empujando hacia abajo si chocan
    const withPos = rest.filter(savedPos).sort((a, b) => savedPos(a)[1] - savedPos(b)[1] || savedPos(a)[0] - savedPos(b)[0]);
    withPos.forEach((it) => {
      const [w, h] = dims(it); let [x, y] = savedPos(it);
      x = Math.max(0, Math.min(cols - w, x));
      while (!E.fits(x, y, w, h)) y++;
      E.take(x, y, w, h); pos.set(it.id, [x, y]);
    });
    // los nuevos (o sin sitio para este ancho) van debajo de todo
    let bottom = 0;
    pos.forEach(([, y], id) => { const it = list.find((i) => i.id === id); bottom = Math.max(bottom, y + dims(it)[1]); });
    rest.filter((i) => !savedPos(i)).forEach((it) => { const [w, h] = dims(it); const p = E.firstFit(w, h, bottom); E.take(p[0], p[1], w, h); pos.set(it.id, p); });
    return pos;
  }

  function place(el, x, y, size) {
    const [w, h] = spans(size);
    el.style.gridColumn = `${x + 1} / span ${w}`;
    el.style.gridRow = `${y + 1} / span ${h}`;
    el.style.setProperty("--w", w); el.style.setProperty("--h", h);
  }
  function apply(list, pos) {
    list.forEach((it) => { const e = inst.get(it.id), p = pos.get(it.id); if (e && p && !e.el.classList.contains("dragging")) place(e.el, p[0], p[1], it.size); });
    placed = pos;
  }

  /* ---------------------------------------------------------------- construir / pintar */
  function sigOf(desc, size) {
    let s = `${desc.id}|${size}|${LANG}|${S.cfg.ui.controls}|${S.state.helper}`;
    if (desc.dev) { const d = desc.dev(); if (d) s += `|${devKind(d)}|${devLabel(d)}|${(d.extra?.fans || []).length}|${d.controls.map((c) => c.id + (c.options || []).join()).join()}|${d.sensors.length}`; }
    if (desc.chartId) s += `|${desc.title()}`;
    return s;
  }

  function build(desc, size) {
    const el = document.createElement("article");
    el.className = "w glass"; el.dataset.id = desc.id; el.dataset.size = size;
    const [w, h] = spans(size);
    el.style.setProperty("--w", w); el.style.setProperty("--h", h);
    const widget = desc.make();
    widget.mount(el, size);
    const del = document.createElement("button");
    del.className = "w-del"; del.type = "button"; del.setAttribute("aria-label", t("remove")); del.innerHTML = icon("minus", 14);
    const rs = document.createElement("button");
    rs.className = "w-size"; rs.type = "button"; rs.setAttribute("aria-label", t("resize")); rs.innerHTML = icon("resize", 15);
    const tag = document.createElement("span"); tag.className = "size-tag";
    el.append(del, rs, tag);
    del.addEventListener("pointerdown", (e) => e.stopPropagation());
    del.addEventListener("click", (e) => { e.stopPropagation(); remove(desc.id); });
    rs.addEventListener("pointerdown", (e) => startResize(e, desc));
    el.addEventListener("pointerdown", (e) => startDrag(e, desc.id));
    el.addEventListener("click", () => { if (!S.editing && !el._dragged) Sheets.detail(desc); el._dragged = false; });
    return { el, widget, size };
  }

  function visible() {
    const byId = new Map(cat.map((w) => [w.id, w]));
    return items().filter((i) => byId.has(i.id));
  }

  function render() {
    if (act) return; // no tocar la rejilla mientras se arrastra o redimensiona
    measure();
    cat = Widgets.catalog(S.tab);
    const byId = new Map(cat.map((w) => [w.id, w]));
    const list = visible();
    const keep = new Set();
    list.forEach((it) => {
      const desc = byId.get(it.id);
      const sig = sigOf(desc, it.size);
      let e = inst.get(it.id);
      if (!e || e.sig !== sig || !host.contains(e.el)) {
        const n = build(desc, it.size); n.sig = sig;
        if (e) { e.widget.destroy?.(); e.el.replaceWith(n.el); } else host.appendChild(n.el);
        e = n; inst.set(it.id, e);
      }
      keep.add(it.id);
    });
    for (const [id, e] of inst) if (!keep.has(id)) { e.widget.destroy?.(); e.el.remove(); inst.delete(id); }
    const pos = layout(list);
    apply(list, pos);
    // orden del DOM = orden visual (lectores de pantalla, tabulador)
    const order = [...list].sort((a, b) => pos.get(a.id)[1] - pos.get(b.id)[1] || pos.get(a.id)[0] - pos.get(b.id)[0]).map((it) => inst.get(it.id).el);
    const now = [...host.children].filter((c) => c.matches(".w[data-id]"));
    if (order.some((el, i) => now[i] !== el)) order.forEach((el) => host.appendChild(el));
    host.querySelector(".empty-tab")?.remove();
    if (!list.length) {
      const em = document.createElement("div"); em.className = "empty-tab glass";
      em.innerHTML = `${icon("grid", 34)}<div><b>${esc(t("no_widgets"))}</b><div class="muted">${esc(t("no_widgets_hint"))}</div></div>`;
      host.appendChild(em);
    }
  }
  function update() { inst.forEach((e) => { try { e.widget.update(); } catch (err) { console.error(err); } }); }
  function reset() { cancel(); inst.forEach((e) => { e.widget.destroy?.(); e.el.remove(); }); inst.clear(); }

  /* guarda la disposición tal y como se ve (en libre: posiciones; en relleno: orden) */
  function persist(list, pos) {
    const sorted = [...list].sort((a, b) => pos.get(a.id)[1] - pos.get(b.id)[1] || pos.get(a.id)[0] - pos.get(b.id)[0]);
    const hidden = items().filter((i) => !list.some((x) => x.id === i.id)); // sin dispositivo ahora mismo: se conservan
    const out = sorted.map((it) => {
      const o = { ...it };
      if (!fill()) o.pos = { ...(it.pos || {}), [cols]: pos.get(it.id) };
      return o;
    });
    setItems([...out, ...hidden]);
  }

  /* ---------------------------------------------------------------- edición */
  function setEditing(on) {
    if (!on) cancel();
    S.editing = on;
    document.body.classList.toggle("editing", on);
    $("#edit-bar").hidden = !on; $("#tabbar").hidden = on || !App.hasAI();
  }
  function remove(id) {
    const e = inst.get(id);
    const list = items().filter((i) => i.id !== id);
    if (!fill()) persist(visible().filter((i) => i.id !== id), placed); // los demás se quedan donde están
    else setItems(list);
    flip(() => { if (e) { e.widget.destroy?.(); e.el.remove(); inst.delete(id); } render(); });
  }
  function add(id, size) {
    const list = items().filter((i) => i.id !== id);
    list.push({ id, size });
    setItems(list); render();
    inst.get(id)?.el.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  /* cambiar de modo sin que nada salte de sitio */
  function setFill(on) {
    const list = visible(), pos = placed;
    if (!on) { S.cfg.ui.grid_fill = false; persist(list, pos); }
    else {
      const sorted = [...list].sort((a, b) => (pos.get(a.id)?.[1] ?? 0) - (pos.get(b.id)?.[1] ?? 0) || (pos.get(a.id)?.[0] ?? 0) - (pos.get(b.id)?.[0] ?? 0));
      const hidden = items().filter((i) => !list.some((x) => x.id === i.id));
      setItems([...sorted, ...hidden]);
    }
    saveConfig({ ui: { grid_fill: on } });
    flip(render);
  }

  /* animación FLIP para que los demás widgets se desplacen con suavidad */
  function flip(mutate) {
    const els = [...host.children].filter((c) => !c.classList.contains("dragging"));
    const first = new Map(els.map((e) => [e, e.getBoundingClientRect()]));
    mutate();
    els.forEach((e) => {
      const f = first.get(e); if (!e.isConnected) return;
      const l = e.getBoundingClientRect(); const dx = f.left - l.left, dy = f.top - l.top;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) e.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 280, easing: "cubic-bezier(0.32, 0.72, 0, 1)" });
    });
  }

  /* ---------------------------------------------------------------- interacción común */
  function listen() {
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("blur", onCancel);
  }
  function unlisten() {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("blur", onCancel);
  }
  function onMove(e) { if (!act || e.pointerId !== act.pid) return; e.preventDefault(); act.type === "drag" ? dragMove(e) : resizeMove(e); }
  function onUp(e) { if (act && e.pointerId === act.pid) finish(true); }
  function onCancel() { if (act) finish(false); }
  function onKey(e) { if (act && e.key === "Escape") { e.stopPropagation(); e.preventDefault(); finish(false); } }
  function cancel() { if (act) finish(false); }

  function finish(commit) {
    const a = act; act = null; unlisten();
    stopScroll();
    if (a.type === "drag" && a.started) {
      a.el._dragged = true;
      a.el.classList.remove("dragging");
      Object.assign(a.el.style, { width: "", height: "", left: "", top: "" });
      a.ph?.remove();
      if (commit && a.pos) persist(a.list, a.pos);
    }
    if (a.type === "resize") {
      $$(".w.resizing", host).forEach((x) => x.classList.remove("resizing"));
      if (commit) persist(a.list, a.pos || placed);
      else { // deshacer: volver a construir con el tamaño original
        const e = inst.get(a.id);
        if (e && e.size !== a.orig) { const n = build(a.desc, a.orig); n.sig = sigOf(a.desc, a.orig); e.widget.destroy?.(); e.el.replaceWith(n.el); inst.set(a.id, n); }
      }
    }
    flip(render);
  }

  /* ---------------------------------------------------------------- arrastrar */
  function startDrag(e, id) {
    if (!S.editing || act || e.button > 0) return;
    const ent = inst.get(id); if (!ent) return;
    act = { type: "drag", id, el: ent.el, pid: e.pointerId, sx: e.clientX, sy: e.clientY, started: false, list: visible().map((i) => ({ ...i })) };
    listen();
  }
  function dragMove(e) {
    const a = act;
    if (!a.started) {
      if (Math.hypot(e.clientX - a.sx, e.clientY - a.sy) < 6) return;
      a.started = true;
      const r = a.el.getBoundingClientRect();
      a.ox = e.clientX - r.left; a.oy = e.clientY - r.top;
      const it = a.list.find((i) => i.id === a.id);
      const ph = document.createElement("div"); ph.className = "w placeholder";
      const p = placed.get(a.id) || [0, 0];
      place(ph, p[0], p[1], it.size);
      host.appendChild(ph); a.ph = ph; a.cell = p.join(",");
      a.el.classList.add("dragging");
      Object.assign(a.el.style, { width: `${r.width}px`, height: `${r.height}px`, left: `${r.left}px`, top: `${r.top}px` });
    }
    a.el.style.left = `${e.clientX - a.ox}px`; a.el.style.top = `${e.clientY - a.oy}px`;
    autoScroll(e.clientY);
    target(e.clientX, e.clientY);
  }
  function target(px, py) {
    const a = act; if (!a || !a.started) return;
    a.px = px; a.py = py;
    const it = a.list.find((i) => i.id === a.id);
    const [w] = spans(it.size);
    const hr = host.getBoundingClientRect();
    const cx = Math.max(0, Math.min(cols - w, Math.round((px - a.ox - hr.left) / (cellW + gap))));
    const cy = Math.max(0, Math.round((py - a.oy - hr.top) / (cellH + gap)));
    const k = `${cx},${cy}`;
    if (k === a.cell) return;
    a.cell = k;
    let pos;
    if (fill()) {
      // relleno: reordenar. Se prueba cada hueco de la lista y se elige el que deja
      // el widget más cerca de donde está el puntero (así los demás solo se corren un puesto).
      const others = a.list.filter((i) => i.id !== a.id);
      let best = null, bd = Infinity;
      for (let n = 0; n <= others.length; n++) {
        const cand = [...others.slice(0, n), it, ...others.slice(n)];
        const p = layout(cand), [x, y] = p.get(a.id);
        const d = Math.abs(x - cx) + Math.abs(y - cy) * 1.1 + n * 1e-3;
        if (d < bd) { bd = d; best = { cand, p }; }
      }
      a.list = best.cand; pos = best.p;
    } else pos = layout(a.list, { id: a.id, x: cx, y: cy });
    a.pos = pos;
    flip(() => { apply(a.list, pos); const p = pos.get(a.id); place(a.ph, p[0], p[1], it.size); });
  }

  /* auto-desplazamiento cerca de los bordes, también si el puntero se queda quieto */
  let scrollRaf = 0, scrollV = 0;
  function autoScroll(y) {
    scrollV = y < 80 ? -Math.ceil((80 - y) / 6) : y > innerHeight - 100 ? Math.ceil((y - innerHeight + 100) / 6) : 0;
    if (scrollV && !scrollRaf) {
      const step = () => {
        if (!act || !scrollV) { scrollRaf = 0; return; }
        scrollBy(0, scrollV);
        if (act.type === "drag" && act.px != null) target(act.px, act.py);
        scrollRaf = requestAnimationFrame(step);
      };
      scrollRaf = requestAnimationFrame(step);
    }
  }
  function stopScroll() { scrollV = 0; if (scrollRaf) cancelAnimationFrame(scrollRaf); scrollRaf = 0; }

  /* ---------------------------------------------------------------- redimensionar */
  function startResize(e, desc) {
    if (!S.editing || act) return;
    e.stopPropagation(); e.preventDefault();
    const ent = inst.get(desc.id); if (!ent) return;
    const r = ent.el.getBoundingClientRect();
    act = { type: "resize", id: desc.id, desc, pid: e.pointerId, sx: e.clientX, sy: e.clientY, w0: r.width, h0: r.height,
      orig: ent.size, size: ent.size, list: visible().map((i) => ({ ...i })), at: placed.get(desc.id) || [0, 0] };
    ent.el.classList.add("resizing");
    ent.el.querySelector(".size-tag").textContent = t("sizes." + ent.size);
    listen();
  }
  function resizeMove(e) {
    const a = act;
    const wc = Math.max(1, Math.round((a.w0 + e.clientX - a.sx + gap) / (cellW + gap)));
    const hc = Math.max(1, Math.round((a.h0 + e.clientY - a.sy + gap) / (cellH + gap)));
    let best = a.size, bd = Infinity;
    a.desc.sizes.forEach((s) => { const [sw, sh] = spans(s); const dd = Math.abs(sw - wc) * 1.2 + Math.abs(sh - hc); if (dd < bd) { bd = dd; best = s; } });
    autoScroll(e.clientY);
    if (best === a.size) return;
    a.size = best;
    a.list = a.list.map((i) => (i.id === a.id ? { ...i, size: best } : i));
    // en libre se queda anclado en su esquina; en relleno conserva su orden
    const pos = layout(a.list, fill() ? null : { id: a.id, x: a.at[0], y: a.at[1] });
    a.pos = pos;
    flip(() => {
      const old = inst.get(a.id);
      const n = build(a.desc, best); n.sig = sigOf(a.desc, best); n.el.classList.add("resizing");
      old.widget.destroy?.(); old.el.replaceWith(n.el); inst.set(a.id, n);
      n.el.querySelector(".size-tag").textContent = t("sizes." + best);
      apply(a.list, pos);
    });
  }

  function init(el) {
    host = el;
    new ResizeObserver(() => { if (act) return; const c = cols; measure(); if (c !== cols) render(); }).observe(host);
  }

  return { init, render, update, reset, setEditing, setFill, add, remove, items, setItems, spans, busy: () => !!act, catalog: () => cat };
})();
