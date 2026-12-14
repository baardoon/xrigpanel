/* Dibujos SVG por tipo de dispositivo.
 * Cada dibujo se genera una vez y luego se actualiza con updateArt():
 *   .rotor[data-rpm="clave"]   gira según las RPM (o % si data-pct)
 *   [data-heat="clave"]        color según temperatura
 *   [data-level="clave"]       rellena según % (atributo data-max opcional = clave del máximo)
 *   [data-text="clave"]        texto con el valor formateado
 *   .flow                      animación del líquido (según la bomba)
 */
const Draw = (() => {
  let N = 0;
  const uid = (p) => `${p}${++N}`;
  const blades = (cx, cy, r, n = 7) => {
    let d = "";
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = a + 0.55, c = a + 0.95;
      const p = (ang, rr) => `${(cx + Math.cos(ang) * rr).toFixed(1)},${(cy + Math.sin(ang) * rr).toFixed(1)}`;
      d += `M${p(a, r * 0.28)} Q${p(b, r * 0.75)} ${p(c, r * 0.98)} Q${p(a + 0.5, r * 0.62)} ${p(a + 0.25, r * 0.28)}Z `;
    }
    return d;
  };

  const fan = (cx, cy, r, key, opts = {}) => `
    <g>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--dark-part)"/>
      ${opts.ring ? `<circle cx="${cx}" cy="${cy}" r="${r - 1.5}" fill="none" stroke="var(--accent)" stroke-width="2.2" opacity=".85"/>` : ""}
      <g class="rotor stopped" data-rpm="${key}" ${opts.pct ? `data-pct="${opts.pct}"` : ""}>
        <path d="${blades(cx, cy, r * 0.92, opts.n || 7)}" fill="var(--metal-2)"/>
        <circle cx="${cx}" cy="${cy}" r="${r * 0.28}" fill="var(--metal)"/>
      </g>
      <circle cx="${cx}" cy="${cy}" r="${r * 0.12}" fill="var(--dark-part)"/>
    </g>`;

  const gpu = (dev) => {
    const fans = (dev.extra && dev.extra.fans) || [];
    if (dev.provider !== "nvidia" && !fans.length) return igpu(dev);
    const g = uid("gpu");
    const n = Math.max(fans.length || 2, 1);
    const x0 = 34, x1 = 282, fw = (x1 - x0) / n, r = Math.min(fw / 2 - 7, 44);
    let f = "";
    for (let i = 0; i < n; i++) {
      const key = fans[i] && fans[i].rpm != null ? `fan${i}_rpm` : `fan${i}_pct`;
      const cx = x0 + fw * i + fw / 2, cy = 70;
      f += `<g>
        <circle cx="${cx}" cy="${cy}" r="${r + 5}" fill="#0b0c0f"/>
        <circle cx="${cx}" cy="${cy}" r="${r + 4.5}" fill="none" stroke="url(#${g}ring)" stroke-width="1.6"/>
        <g class="rotor stopped" data-rpm="${key}" ${fans[i] && fans[i].rpm == null ? 'data-pct="1"' : ""}>
          <path d="${blades(cx, cy, r * 0.97, 11)}" fill="url(#${g}blade)" stroke="#0b0c0f" stroke-width=".6"/>
        </g>
        <circle cx="${cx}" cy="${cy}" r="${r * 0.3}" fill="url(#${g}hub)"/>
        <circle cx="${cx}" cy="${cy}" r="${r * 0.3}" fill="none" stroke="#000" stroke-opacity=".35"/>
        <circle cx="${cx}" cy="${cy}" r="${r * 0.12}" fill="#2a2d33"/>
      </g>`;
    }
    const fingers = Array.from({ length: 34 }, (_, i) => `<rect x="${66 + i * 4.3 + (i > 7 ? 5 : 0)}" y="127" width="2.6" height="9" rx=".6"/>`).join("");
    const vents = Array.from({ length: 6 }, (_, i) => `<rect x="8" y="${30 + i * 15}" width="5" height="10" rx="2" fill="#0d0e11" opacity=".7"/>`).join("");
    return `<svg viewBox="0 0 300 150" role="img" aria-label="GPU">
      <defs>
        <linearGradient id="${g}body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4e57"/><stop offset=".12" stop-color="#2f3238"/><stop offset="1" stop-color="#17181c"/></linearGradient>
        <linearGradient id="${g}brk" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d9dce1"/><stop offset="1" stop-color="#8b9099"/></linearGradient>
        <linearGradient id="${g}blade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b616b"/><stop offset="1" stop-color="#2c3037"/></linearGradient>
        <linearGradient id="${g}ring" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9aa1ab"/><stop offset="1" stop-color="#3b3f46"/></linearGradient>
        <radialGradient id="${g}hub" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#6d737d"/><stop offset="1" stop-color="#25282d"/></radialGradient>
        <filter id="${g}glow" x="-10%" y="-200%" width="120%" height="500%"><feGaussianBlur stdDeviation="3"/></filter>
      </defs>
      <rect x="4" y="14" width="12" height="118" rx="2.5" fill="url(#${g}brk)"/>${vents}
      <g fill="#d4af37">${fingers}</g>
      <rect x="16" y="18" width="280" height="110" rx="16" fill="url(#${g}body)"/>
      <path d="M16 46 L40 18 M296 100 L272 128" stroke="#fff" stroke-opacity=".07" stroke-width="10"/>
      <rect x="16.5" y="18.5" width="279" height="109" rx="15.5" fill="none" stroke="#fff" stroke-opacity=".09"/>
      <rect x="232" y="9" width="30" height="10" rx="2.5" fill="#1b1c20" stroke="#3d4148"/>
      ${f}
      <rect x="40" y="119" width="200" height="3.5" rx="1.75" data-heat="temp" fill="var(--good)" filter="url(#${g}glow)" opacity=".9"/>
      <rect x="40" y="119" width="200" height="3" rx="1.5" data-heat="temp" fill="var(--good)"/>
      <text x="284" y="124" text-anchor="end" font-size="10.5" font-weight="700" fill="#e9ebef" data-text="temp">–</text>
    </svg>`;
  };

  const igpu = (dev) => `<svg viewBox="0 0 120 120" role="img" aria-label="GPU">
      <rect x="14" y="14" width="92" height="92" rx="10" fill="#1d2a24"/>
      <rect x="28" y="28" width="64" height="64" rx="6" fill="var(--dark-part)"/>
      ${[0, 1, 2, 3].map((i) => `<rect x="${34 + (i % 2) * 28}" y="${34 + Math.floor(i / 2) * 28}" width="24" height="24" rx="3" fill="var(--metal-2)" opacity=".5"/>`).join("")}
      <rect x="28" y="28" width="64" height="64" rx="6" data-heat="${tempKey(dev)}" fill="var(--good)" opacity=".25"/>
      <text x="60" y="64" text-anchor="middle" font-size="12" font-weight="700" fill="#fff" data-text="${tempKey(dev)}" data-short="1">–</text>
    </svg>`;

  const cpu = () => {
    const g = uid("cpu");
    let pads = "";
    for (let k = 0; k < 15; k++) {
      const p = 19 + k * 5.6;
      pads += `<rect x="${p}" y="13.5" width="2.4" height="1.4" rx=".4"/><rect x="${p}" y="105.1" width="2.4" height="1.4" rx=".4"/>`;
      pads += `<rect x="13.5" y="${p}" width="1.4" height="2.4" rx=".4"/><rect x="105.1" y="${p}" width="1.4" height="2.4" rx=".4"/>`;
    }
    let caps = "";
    for (let k = 0; k < 5; k++) {
      caps += `<rect x="18.5" y="${45 + k * 6.4}" width="5" height="3.2" rx=".6" fill="#b48c3c"/><rect x="96.5" y="${45 + k * 6.4}" width="5" height="3.2" rx=".6" fill="#b48c3c"/>`;
    }
    const ihs = "M32 22 H88 Q98 22 98 32 V40 H92 V80 H98 V88 Q98 98 88 98 H32 Q22 98 22 88 V80 H28 V40 H22 V32 Q22 22 32 22 Z";
    return `<svg viewBox="0 0 120 120" role="img" aria-label="CPU">
      <defs>
        <linearGradient id="${g}m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6f7f9"/><stop offset=".42" stop-color="#c4c8cf"/><stop offset=".5" stop-color="#e3e5e9"/><stop offset=".58" stop-color="#bcc1c8"/><stop offset="1" stop-color="#8e949d"/></linearGradient>
        <linearGradient id="${g}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22704a"/><stop offset="1" stop-color="#0f3d27"/></linearGradient>
        <pattern id="${g}br" width="120" height="1.6" patternUnits="userSpaceOnUse"><rect width="120" height=".5" fill="#fff" opacity=".18"/></pattern>
        <filter id="${g}glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4.5"/></filter>
        <filter id="${g}sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="1.2" stdDeviation="1.2" flood-opacity=".35"/></filter>
      </defs>
      <rect x="14" y="14" width="92" height="92" rx="10" data-heat="temp" fill="var(--good)" opacity=".6" filter="url(#${g}glow)"/>
      <rect x="12" y="12" width="96" height="96" rx="8" fill="url(#${g}s)"/>
      <rect x="12.5" y="12.5" width="95" height="95" rx="7.5" fill="none" stroke="#fff" stroke-opacity=".12"/>
      <g fill="#d9b44a" opacity=".85">${pads}</g>
      ${caps}
      <path d="M14 106 h7 l-7 -7z" fill="#d9b44a"/>
      <path d="${ihs}" fill="url(#${g}m)" filter="url(#${g}sh)"/>
      <path d="${ihs}" fill="url(#${g}br)"/>
      <path d="${ihs}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width=".8"/>
      <text x="60" y="61" text-anchor="middle" font-size="17" font-weight="700" fill="#24272c" data-text="util">–</text>
      <text x="60" y="76" text-anchor="middle" font-size="10" font-weight="600" fill="#5a6069" data-text="temp">–</text>
    </svg>`;
  };

  const pump = (dev) => `<svg viewBox="0 0 120 120" role="img" aria-label="Pump">
      <path class="flow stopped" d="M14 112 C 14 80, 30 70, 42 64" stroke="var(--liquid)" stroke-width="5" fill="none" stroke-linecap="round" opacity=".9"/>
      <path class="flow stopped" d="M106 112 C 106 80, 90 70, 78 64" stroke="var(--liquid)" stroke-width="5" fill="none" stroke-linecap="round" opacity=".9"/>
      <path d="M14 112 C 14 80, 30 70, 42 64 M106 112 C 106 80, 90 70, 78 64" stroke="var(--dark-part)" stroke-width="9" fill="none" stroke-linecap="round" opacity=".35"/>
      <circle cx="60" cy="56" r="46" fill="var(--dark-part)"/>
      <circle cx="60" cy="56" r="42" fill="none" stroke-width="4" data-heat="${tempKey(dev)}" data-heatattr="stroke" stroke="var(--liquid)"/>
      <circle cx="60" cy="56" r="34" fill="var(--surface-2)"/>
      <g class="rotor stopped" data-rpm="rpm">
        <path d="${blades(60, 56, 30, 6)}" fill="var(--liquid)" opacity=".75"/>
      </g>
      <circle cx="60" cy="56" r="12" fill="var(--dark-part)"/>
      <text x="60" y="60" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" data-text="${tempKey(dev)}" data-short="1">–</text>
    </svg>`;

  const aio = (dev) => {
    const fanKeys = (dev.sensors || []).filter((s) => /^fan\d*_rpm$/.test(s.key)).map((s) => s.key);
    const keys = fanKeys.length ? fanKeys : ["fan_rpm"];
    const n = Math.min(keys.length, 3) || 2;
    let f = "";
    for (let i = 0; i < n; i++) f += fan(150 + i * 50 - (n - 1) * 25, 40, 21, keys[i] || keys[0]);
    return `<svg viewBox="0 0 220 130" role="img" aria-label="AIO">
      <rect x="${150 - n * 25 - 6}" y="12" width="${n * 50 + 12}" height="56" rx="6" fill="var(--metal)"/>
      ${f}
      <path class="flow stopped" d="M60 88 C 90 100, 100 90, 110 70" stroke="var(--liquid)" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path class="flow stopped" d="M60 100 C 100 120, 130 100, 140 70" stroke="var(--liquid)" stroke-width="5" fill="none" stroke-linecap="round"/>
      <circle cx="44" cy="92" r="32" fill="var(--dark-part)"/>
      <circle cx="44" cy="92" r="28" fill="none" stroke-width="4" data-heat="liquid" data-heatattr="stroke" stroke="var(--liquid)"/>
      <g class="rotor stopped" data-rpm="pump_rpm"><path d="${blades(44, 92, 20, 6)}" fill="var(--liquid)" opacity=".75"/></g>
      <circle cx="44" cy="92" r="9" fill="var(--dark-part)"/>
      <text x="44" y="96" text-anchor="middle" font-size="9" font-weight="700" fill="#fff" data-text="liquid" data-short="1">–</text>
    </svg>`;
  };

  const tempKey = (dev) => {
    const s = (dev.sensors || []).find((x) => x.kind === "temp");
    return s ? s.key : "temp";
  };

  const fanArt = (dev) => {
    const rpm = (dev.sensors || []).find((s) => s.kind === "rpm");
    const key = rpm ? rpm.key : "rpm";
    return `<svg viewBox="0 0 120 120" role="img" aria-label="Fan">
      <rect x="4" y="4" width="112" height="112" rx="14" fill="var(--metal)"/>
      ${[[14, 14], [106, 14], [14, 106], [106, 106]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="var(--surface-2)"/>`).join("")}
      ${fan(60, 60, 50, key, { ring: dev.provider === "openlinkhub", n: 9 })}
    </svg>`;
  };

  const board = (dev) => {
    const fans = (dev.sensors || []).filter((s) => s.kind === "rpm");
    let headers = "";
    fans.slice(0, 8).forEach((s, i) => {
      const x = 16 + (i % 4) * 24, y = i < 4 ? 98 : 108;
      headers += `<g><rect x="${x}" y="${y - 6}" width="16" height="7" rx="2" fill="var(--dark-part)"/>
        <circle class="hdr" cx="${x + 8}" cy="${y - 2.5}" r="2.2" data-on="${s.key}" fill="var(--text-2)"/></g>`;
    });
    return `<svg viewBox="0 0 120 120" role="img" aria-label="Motherboard">
      <rect x="4" y="4" width="112" height="112" rx="6" fill="#1d2a24"/>
      <rect x="18" y="16" width="36" height="36" rx="3" fill="var(--metal)" stroke="var(--metal-2)"/>
      ${[0, 1, 2, 3].map((i) => `<rect x="${66 + i * 9}" y="12" width="5" height="46" rx="1.5" fill="var(--dark-part)"/>`).join("")}
      <rect x="12" y="64" width="80" height="6" rx="2" fill="var(--dark-part)"/>
      <rect x="12" y="78" width="80" height="4" rx="2" fill="var(--dark-part)" opacity=".7"/>
      <rect x="98" y="64" width="12" height="12" rx="2" data-heat="${tempKey(dev)}" fill="var(--good)"/>
      ${headers}
    </svg>`;
  };

  const drive = (dev) => {
    const g = uid("nv"), tk = tempKey(dev);
    const fingers = Array.from({ length: 11 }, (_, k) => `<rect x="${103}" y="${49.2 + k * 2.2 + (k > 6 ? 1.6 : 0)}" width="6" height="1.3" rx=".3"/>`).join("");
    return `<svg viewBox="0 0 120 120" role="img" aria-label="NVMe">
      <defs>
        <linearGradient id="${g}pcb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2d33"/><stop offset="1" stop-color="#121317"/></linearGradient>
        <linearGradient id="${g}chip" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b3f47"/><stop offset="1" stop-color="#1b1d22"/></linearGradient>
        <linearGradient id="${g}lbl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2f333a"/><stop offset="1" stop-color="#23262c"/></linearGradient>
        <filter id="${g}sh" x="-20%" y="-60%" width="140%" height="220%"><feDropShadow dx="0" dy="5" stdDeviation="4" flood-opacity=".38"/></filter>
        <filter id="${g}glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4"/></filter>
      </defs>
      <g transform="rotate(-22 60 60)">
        <g filter="url(#${g}sh)">
          <path d="M14 46 H104 V74 H14 A3 3 0 0 1 11 71 V64 A4 4 0 0 0 11 56 V49 A3 3 0 0 1 14 46Z" fill="url(#${g}pcb)"/>
        </g>
        <path d="M14 46 H104 V74 H14 A3 3 0 0 1 11 71 V64 A4 4 0 0 0 11 56 V49 A3 3 0 0 1 14 46Z" fill="none" stroke="#8b929c" stroke-opacity=".45" stroke-width=".8"/>
        <path d="M14 46.5 H103.5" stroke="#fff" stroke-opacity=".14"/>
        <g fill="#d9b44a">${fingers}</g>
        <path d="M11 56 A4 4 0 0 1 11 64" fill="none" stroke="#d9b44a" stroke-width="1.6"/>
        <rect x="78" y="50" width="18" height="18" rx="2" fill="url(#${g}chip)"/>
        <rect x="80" y="52" width="14" height="14" rx="1.5" data-heat="${tk}" fill="var(--good)" opacity=".55" filter="url(#${g}glow)"/>
        <rect x="80.5" y="52.5" width="13" height="13" rx="1.2" fill="url(#${g}chip)" opacity=".85"/>
        <rect x="18" y="49" width="56" height="22" rx="2" fill="url(#${g}lbl)"/>
        <rect x="22" y="53" width="26" height="2.2" rx="1.1" fill="#9aa1ab" opacity=".8"/>
        <rect x="22" y="58" width="18" height="1.6" rx=".8" fill="#9aa1ab" opacity=".45"/>
        <rect x="22" y="62" width="22" height="1.6" rx=".8" fill="#9aa1ab" opacity=".45"/>
        <rect x="18" y="68.6" width="56" height="2.4" rx="1" data-heat="${tk}" fill="var(--good)"/>
        <rect x="56" y="52" width="14" height="14" rx="1.5" fill="none" stroke="#9aa1ab" stroke-opacity=".35"/>
      </g>
      <text x="60" y="108" text-anchor="middle" font-size="11" font-weight="600" fill="var(--text-2)" data-text="${tk}"></text>
    </svg>`;
  };

  const memory = () => {
    const g = uid("ram");
    const stick = (x) => {
      const w = 18;
      const pins = Array.from({ length: 7 }, (_, k) => `<rect x="${x + 1.6 + k * 2.3 + (k > 3 ? 0.8 : 0)}" y="103" width="1.4" height="5" rx=".3"/>`).join("");
      return `<g>
        <rect x="${x}" y="88" width="${w}" height="16" rx="1.5" fill="#1d5b3a"/>
        <g fill="#d9b44a">${pins}</g>
        <rect x="${x - 1}" y="18" width="${w + 2}" height="74" rx="3.5" fill="url(#${g}hs)"/>
        <path d="M${x + 2} 30 l${w - 4} 8 M${x + 2} 46 l${w - 4} 8 M${x + 2} 62 l${w - 4} 8" stroke="#fff" stroke-opacity=".08" stroke-width="2"/>
        <rect x="${x + 2.5}" y="24" width="${w - 5}" height="64" rx="2" fill="#0d0e11" opacity=".55"/>
        <rect x="${x + 2.5}" y="24" width="${w - 5}" height="64" rx="2" fill="url(#${g}fill)" data-level="util" style="transform-origin: 0 88px; transform-box: view-box"/>
        <rect x="${x - 1}" y="11" width="${w + 2}" height="8" rx="3" fill="url(#${g}rgb)" filter="url(#${g}glow)" opacity=".85"/>
        <rect x="${x - 1}" y="11" width="${w + 2}" height="8" rx="3" fill="url(#${g}rgb)"/>
        <rect x="${x - .5}" y="18.5" width="${w + 1}" height="73" rx="3" fill="none" stroke="#fff" stroke-opacity=".1"/>
      </g>`;
    };
    return `<svg viewBox="0 0 120 120" role="img" aria-label="RAM">
      <defs>
        <linearGradient id="${g}hs" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3a3e46"/><stop offset=".5" stop-color="#2a2d33"/><stop offset="1" stop-color="#1a1c20"/></linearGradient>
        <linearGradient id="${g}fill" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="var(--s1)"/><stop offset="1" stop-color="var(--s7)"/></linearGradient>
        <linearGradient id="${g}rgb" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="var(--s7)"/><stop offset=".5" stop-color="var(--s1)"/><stop offset="1" stop-color="var(--s3)"/></linearGradient>
        <filter id="${g}glow" x="-40%" y="-150%" width="180%" height="400%"><feGaussianBlur stdDeviation="3"/></filter>
      </defs>
      ${[13, 37, 61, 85].map(stick).join("")}
    </svg>`;
  };

  const network = () => `<svg viewBox="0 0 120 120" role="img" aria-label="Network">
      <rect x="18" y="30" width="84" height="60" rx="8" fill="var(--metal)"/>
      <rect x="40" y="46" width="40" height="30" rx="3" fill="var(--dark-part)"/>
      <path d="M48 76 v-8 h4 v-6 h16 v6 h4 v8z" fill="var(--surface-2)"/>
    </svg>`;

  const system = () => `<svg viewBox="0 0 120 120" role="img" aria-label="System">
      <rect x="30" y="10" width="60" height="100" rx="6" fill="var(--metal)"/>
      <rect x="38" y="20" width="44" height="6" rx="2" fill="var(--dark-part)"/>
      <rect x="38" y="32" width="44" height="6" rx="2" fill="var(--dark-part)"/>
      <circle cx="60" cy="90" r="7" fill="none" stroke="var(--good)" stroke-width="2.5"/>
      <path d="M60 82 v6" stroke="var(--good)" stroke-width="2.5" stroke-linecap="round"/>
    </svg>`;

  const sensorArt = (dev) => `<svg viewBox="0 0 120 120" role="img" aria-label="Sensor">
      <rect x="50" y="12" width="20" height="74" rx="10" fill="var(--surface-2)" stroke="var(--metal-2)" stroke-width="2"/>
      <circle cx="60" cy="94" r="16" data-heat="${tempKey(dev)}" fill="var(--good)"/>
      <rect x="56" y="30" width="8" height="64" rx="4" data-heat="${tempKey(dev)}" data-level="${tempKey(dev)}" data-levelmax="100" fill="var(--good)" style="transform-origin: 0 94px; transform-box: view-box"/>
    </svg>`;

  const fanhub = (dev) => `<svg viewBox="0 0 120 120" role="img" aria-label="Hub">
      <rect x="14" y="30" width="92" height="60" rx="8" fill="var(--dark-part)"/>
      ${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${24 + i * 13}" y="72" width="9" height="9" rx="2" fill="var(--metal-2)"/>`).join("")}
      <rect x="24" y="40" width="72" height="4" rx="2" fill="var(--accent)" opacity=".8"/>
    </svg>`;

  const psu = (dev) => `<svg viewBox="0 0 120 120" role="img" aria-label="PSU">
      <rect x="8" y="20" width="104" height="80" rx="6" fill="var(--metal)"/>
      ${fan(60, 60, 32, (dev.sensors.find((s) => s.kind === "rpm") || {}).key || "fan1")}
    </svg>`;

  const llm = () => `<svg viewBox="0 0 120 120" role="img" aria-label="LLM">
      <rect x="20" y="20" width="80" height="80" rx="18" fill="var(--surface-2)" stroke="var(--metal-2)" stroke-width="2"/>
      <circle cx="46" cy="56" r="7" fill="var(--text)"/><circle cx="74" cy="56" r="7" fill="var(--text)"/>
      <path d="M44 78 q16 10 32 0" stroke="var(--text)" stroke-width="4" fill="none" stroke-linecap="round"/>
    </svg>`;

  const BY_KIND = { gpu, cpu, pump, aio, fan: fanArt, board, drive, memory, network, system, sensor: sensorArt, fanhub, psu, llm };
  const KINDS = Object.keys(BY_KIND);

  function art(dev, kind) { return (BY_KIND[kind] || sensorArt)(dev); }

  /* color por temperatura (umbral aviso/crítico) */
  function heatColor(v, warn = 70, crit = 85) {
    if (v == null) return "var(--metal-2)";
    if (v >= crit) return "var(--critical)";
    if (v >= warn) return "var(--serious)";
    if (v >= warn - 10) return "var(--warning)";
    return v < 35 ? "var(--liquid)" : "var(--good)";
  }

  function update(root, dev, sens, thresholds) {
    const val = (k) => (sens[k] ? sens[k].value : null);
    root.querySelectorAll(".rotor").forEach((el) => {
      let v = val(el.dataset.rpm);
      if (el.dataset.pct) v = v != null ? v * 25 : null;
      if (v == null && el.dataset.rpm.endsWith("_rpm")) {
        const pk = el.dataset.rpm.replace("_rpm", "_pct");
        if (val(pk) != null) v = val(pk) * 25;
      }
      const dur = v > 30 ? Math.max(0.22, Math.min(4, 650 / v)) : 0;
      const prev = parseFloat(el.dataset.dur || "0");
      if (!dur) el.classList.add("stopped");
      else {
        el.classList.remove("stopped");
        if (!prev || Math.abs(prev - dur) / prev > 0.12) { el.style.setProperty("--dur", `${dur}s`); el.dataset.dur = dur; }
      }
    });
    const pumpRpm = val("rpm") ?? val("pump_rpm");
    root.querySelectorAll(".flow").forEach((el) => {
      if (pumpRpm > 100) { el.classList.remove("stopped"); el.style.setProperty("--fdur", `${Math.max(0.5, 3000 / pumpRpm)}s`); }
      else el.classList.add("stopped");
    });
    root.querySelectorAll("[data-heat]").forEach((el) => {
      const k = el.dataset.heat; const th = thresholds(k, "temp");
      const c = heatColor(val(k), th.warn, th.crit);
      el.setAttribute(el.dataset.heatattr || "fill", c);
    });
    root.querySelectorAll("[data-level]").forEach((el) => {
      const s = sens[el.dataset.level]; if (!s) return;
      let pct = s.unit === "%" ? s.value : (s.max ? (100 * s.value) / s.max : (100 * s.value) / (+el.dataset.levelmax || 100));
      pct = Math.max(0, Math.min(100, pct || 0));
      el.style.transform = `scaleY(${pct / 100})`;
    });
    root.querySelectorAll("[data-text]").forEach((el) => {
      const s = sens[el.dataset.text];
      if (!s) { el.textContent = ""; return; }
      el.textContent = el.dataset.short && s.unit === "C" ? `${Math.round(s.value)}°` : FMT.value(s.value, s.unit, s.kind);
    });
    root.querySelectorAll(".hdr").forEach((el) => {
      el.setAttribute("fill", val(el.dataset.on) > 0 ? "var(--good)" : "var(--text-2)");
    });
  }

  return { art, update, KINDS, heatColor };
})();
