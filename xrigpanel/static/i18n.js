/* Textos de la interfaz. Para añadir un idioma, copia el bloque "en" y tradúcelo. */
const I18N = {
  es: {
    tab_hardware: "Equipo", tab_ai: "IA",
    edit: "Editar", done: "Hecho", add: "Añadir", add_widget: "Añadir widget", settings: "Ajustes", close: "Cerrar",
    cancel: "Cancelar", save: "Guardar", back: "Atrás", next: "Continuar", start: "Empezar", finish: "Abrir el panel",
    curve: "Curva", curve_src: "Según", curve_quiet: "Silencio", curve_balanced: "Equilibrado", curve_perf: "Rendimiento",
    curve_hint: "Arrastra los puntos. Doble clic en un hueco añade un punto; en un punto, lo quita.", curve_hyst: "Histéresis al bajar",
    curve_enable: "Activar curva", curve_remove: "Quitar curva", curve_saved: "Curva activada", curve_removed: "Curva quitada; vuelve a automático",
    curve_safety: "Si la temperatura deja de leerse, el ventilador va al 100 %. Al parar XRigPanel o quitar la curva vuelve a automático. Moverlo a mano desactiva la curva.",
    curve_failsafe: "Sin lectura · 100 %", curve_error: "Error al aplicar", curve_no_src: "No hay sensores de temperatura para guiar una curva.",
    apply: "Aplicar", auto: "Auto", default_: "Por defecto", saved: "Guardado", confirm: "¿Seguro?",
    sizes: { s: "Pequeño", m: "Mediano", l: "Grande", xl: "Extragrande" },
    no_widgets: "No hay widgets en esta pestaña.", no_widgets_hint: "Pulsa Editar y luego + para añadir.",
    all_added: "Todos los widgets disponibles ya están en el panel.",
    helper_missing: "Los controles que necesitan root están desactivados. Instala el helper con <code>sudo ./install.sh --helper</code>.",
    needs_root: "Requiere el helper root", offline: "Sin conexión con el servidor", token_prompt: "Este panel está protegido. Introduce el token:",
    st_ok: "Funcionando", st_missing: "No detectado", st_off: "Desactivado", st_error: "Error", st_idle: "—",
    k_cooling: "Refrigeración", remove: "Quitar", resize: "Cambiar tamaño", grid_fill: "Rellenar huecos", grid_fill_d: "Al mover o quitar un widget, los demás se recolocan para no dejar espacios. Desactívalo para colocar cada widget donde quieras.", v_total: "Total", v_cores: "Núcleos", sec_cores: "Núcleos", core_n: "Núcleo {0}", ch_cpu_cores: "Uso por núcleo", sec_fans: "Ventiladores", sec_temps: "Temperaturas", sec_state: "Estado", sec_volts: "Voltajes", radiator: "Radiador", case_fans: "Caja", controls: "Controles", cool_air: "Disipador por aire", fans_n: "Ventiladores ({0})", no_data: "Sin datos", applied_n: "Aplicado a {0} dispositivos", cool_ctl_hint: "El perfil de ventiladores se aplica a la vez a todos los del radiador.", cool_parts: "Componentes", cool_no_fan: "No se ha encontrado ningún sensor de velocidad para el ventilador de la CPU. En placas MSI/ASUS/Gigabyte puede hacer falta un driver de hwmon (nct6687d, nct6775, it87).",
    k_gpu: "GPU", k_cpu: "CPU", k_pump: "Bomba", k_aio: "Refrigeración líquida", k_fan: "Ventilador", k_fanhub: "Hub de ventiladores",
    k_board: "Placa base", k_drive: "Almacenamiento", k_memory: "Memoria", k_system: "Sistema", k_network: "Red",
    k_llm: "Ollama", k_sensor: "Sensor", k_psu: "Fuente", k_chart: "Gráfica",
    s_util: "Uso", s_memutil: "Controlador de memoria", s_tensor: "Tensor cores", s_dram: "Ancho de banda DRAM",
    s_temp: "Temperatura", s_vram: "VRAM", s_power: "Consumo", s_power_limit: "Límite de potencia", s_clock: "Reloj",
    s_memclock: "Reloj de memoria", s_energy: "Energía", s_used: "Usada", s_cache: "Caché", s_total: "Total", s_swap: "Swap",
    s_uptime: "Encendido", s_rpm: "Velocidad", s_liquid: "Líquido", s_pump_rpm: "Bomba", s_pump_pct: "Bomba",
    s_loaded: "Modelos cargados", s_installed: "Modelos instalados", s_disk: "Disco de modelos", s_up: "Ollama",
    c_power_limit: "Límite de potencia", c_fan_speed: "Ventiladores", c_pwm: "PWM {0}", c_pwm_named: "{0}", idle_headers: "Conectores sin ventilador ({0})", c_pump_speed: "Bomba",
    c_speed_profile: "Perfil de velocidad", c_service: "Servicio",
    op_start: "Iniciar", op_stop: "Parar", op_restart: "Reiniciar",
    other_sensors: "Otros sensores", storage: "Almacenamiento", network: "Red",
    w_ai_status: "Ollama", w_ai_loaded: "Modelos cargados", w_ai_installed: "Modelos instalados", w_ai_gpu: "GPU para IA",
    ai_running: "En marcha", ai_down: "Detenido", ai_version: "Versión", ai_service: "Servicio",
    loaded_n: "{0} cargados", installed_n: "{0} instalados", none_loaded: "Ningún modelo en memoria",
    on_gpu: "en GPU", expires_in: "expira en {0}", never: "sin caducidad", unload: "Descargar", load: "Cargar", keep: "Mantener",
    vram_part: "VRAM", ram_part: "RAM", ctx: "contexto", energy_range: "Energía GPU en el rango",
    ch_gpu_util: "Utilización GPU", ch_vram: "VRAM", ch_temps: "Temperaturas", ch_power: "Potencia",
    ch_clocks: "Relojes", ch_fans_rpm: "Ventiladores y bomba", ch_fans_pct: "Ventiladores (%)", ch_cpu: "CPU por modo",
    ch_mem: "Memoria", ch_net: "Red", ch_disk_io: "Disco E/S", ch_model_mem: "Memoria por modelo", ch_activity: "Modelos cargados",
    // ajustes
    set_appearance: "Apariencia", set_theme: "Tema", set_wall: "Fondo", set_lang: "Idioma", set_title: "Título",
    set_tabs: "Pestañas", set_ai_tab: "Pestaña IA", set_ai_tab_d: "Ollama: estado, modelos y memoria",
    set_controls: "Mostrar controles", set_controls_d: "Deslizadores y botones para cambiar el hardware",
    set_data: "Datos", set_providers: "Proveedores", set_devices: "Dispositivos", set_sensors: "Sensores y umbrales",
    set_server: "Servidor", set_layout: "Disposición", set_reset_layout: "Restablecer disposición", set_rerun: "Repetir configuración guiada",
    set_backup: "Copia de seguridad", set_export: "Exportar configuración", set_import: "Importar configuración",
    v_auto: "Automático", v_on: "Activado", v_off: "Desactivado", v_dark: "Oscuro", v_light: "Claro",
    wall_graphite: "Grafito", wall_ocean: "Océano", wall_dusk: "Ocaso", wall_forest: "Bosque", wall_plain: "Liso",
    f_enabled: "Activar", f_url: "URL", f_exporter_url: "Exporter (opcional)", f_skip_chips: "Chips a ignorar", f_binary: "Binario",
    f_service: "Servicio systemd", f_default_keep_alive: "keep_alive por defecto",
    f_bind: "Escuchar en", f_port: "Puerto", f_token: "Token", f_interval: "Intervalo (s)", f_retention: "Retención (h)",
    f_name: "Nombre", f_kind: "Dibujo", f_warn: "Aviso", f_crit: "Crítico", f_hidden: "Oculto",
    hint_providers: "En automático, cada proveedor se activa solo si encuentra su hardware.",
    hint_server: "127.0.0.1 = solo este equipo. Para la red usa 0.0.0.0 y un token de 12+ caracteres. Al aplicar se reinicia el servidor.",
    hint_sensors: "Umbrales en la unidad del sensor. Vacío = valor por defecto.",
    apply_restart: "Aplicar y reiniciar", restarting: "Reiniciando el servidor…", generate: "Generar",
    reset_layout_q: "¿Restablecer la disposición de esta pestaña?",
    // configuración guiada
    onb_welcome: "Tu equipo, de un vistazo",
    onb_welcome_p: "XRigPanel muestra la temperatura, los ventiladores, la refrigeración y la GPU de este equipo, y te deja controlarlos. Vamos a dejarlo a tu gusto en un minuto.",
    onb_hw: "Esto es lo que he encontrado",
    onb_hw_p: "Activa o desactiva cada fuente de datos. Puedes cambiarlo más tarde en Ajustes.",
    onb_ai_p: "Hay un servidor Ollama en este equipo. ¿Quieres una pestaña para la IA?",
    onb_no_ai: "No se ha encontrado Ollama. Si lo instalas más tarde, puedes activar la pestaña IA en Ajustes.",
    onb_dev: "Elige qué mostrar", onb_dev_p: "Ponle nombre a cada dispositivo y apaga los que no te interesen.",
    onb_look: "Apariencia", onb_look_p: "Elige tema, fondo e idioma.",
    onb_layout: "Disposición inicial", onb_layout_p: "Después puedes mover, redimensionar, quitar y añadir widgets con Editar.",
    p_full: "Completa", p_full_d: "Todos los dispositivos y todas las gráficas.",
    p_balanced: "Equilibrada", p_balanced_d: "Lo importante, con las gráficas clave.",
    p_minimal: "Mínima", p_minimal_d: "Solo temperaturas, GPU y refrigeración.",
    onb_done: "Todo listo", onb_done_p: "Toca un widget para ver el detalle y sus controles. Mantén el diseño a tu gusto con Editar.",
    days: "d", hours: "h", minutes: "min",
  },
  en: {
    tab_hardware: "Hardware", tab_ai: "AI",
    edit: "Edit", done: "Done", add: "Add", add_widget: "Add widget", settings: "Settings", close: "Close",
    cancel: "Cancel", save: "Save", back: "Back", next: "Continue", start: "Get started", finish: "Open the panel",
    curve: "Curve", curve_src: "Follows", curve_quiet: "Quiet", curve_balanced: "Balanced", curve_perf: "Performance",
    curve_hint: "Drag the points. Double-click empty space to add a point, or a point to remove it.", curve_hyst: "Hysteresis when falling",
    curve_enable: "Enable curve", curve_remove: "Remove curve", curve_saved: "Curve enabled", curve_removed: "Curve removed; back to automatic",
    curve_safety: "If the temperature can't be read, the fan goes to 100 %. Stopping XRigPanel or removing the curve returns it to automatic. Moving it by hand turns the curve off.",
    curve_failsafe: "No reading · 100 %", curve_error: "Failed to apply", curve_no_src: "There are no temperature sensors to drive a curve.",
    apply: "Apply", auto: "Auto", default_: "Default", saved: "Saved", confirm: "Are you sure?",
    sizes: { s: "Small", m: "Medium", l: "Large", xl: "Extra large" },
    no_widgets: "There are no widgets in this tab.", no_widgets_hint: "Tap Edit, then + to add some.",
    all_added: "Every available widget is already on the panel.",
    helper_missing: "Controls that need root are disabled. Install the helper with <code>sudo ./install.sh --helper</code>.",
    needs_root: "Requires the root helper", offline: "Server unreachable", token_prompt: "This panel is protected. Enter the token:",
    st_ok: "Running", st_missing: "Not detected", st_off: "Disabled", st_error: "Error", st_idle: "—",
    k_cooling: "Cooling", remove: "Remove", resize: "Resize", grid_fill: "Fill gaps", grid_fill_d: "When you move or remove a widget, the others move up to close the gaps. Turn it off to put each widget exactly where you want.", v_total: "Total", v_cores: "Cores", sec_cores: "Cores", core_n: "Core {0}", ch_cpu_cores: "Usage per core", sec_fans: "Fans", sec_temps: "Temperatures", sec_state: "Status", sec_volts: "Voltages", radiator: "Radiator", case_fans: "Case", controls: "Controls", cool_air: "Air cooler", fans_n: "Fans ({0})", no_data: "No data", applied_n: "Applied to {0} devices", cool_ctl_hint: "The fan profile is applied to every radiator fan at once.", cool_parts: "Components", cool_no_fan: "No speed sensor was found for the CPU fan. MSI/ASUS/Gigabyte boards may need a hwmon driver (nct6687d, nct6775, it87).",
    k_gpu: "GPU", k_cpu: "CPU", k_pump: "Pump", k_aio: "Liquid cooler", k_fan: "Fan", k_fanhub: "Fan hub",
    k_board: "Motherboard", k_drive: "Storage", k_memory: "Memory", k_system: "System", k_network: "Network",
    k_llm: "Ollama", k_sensor: "Sensor", k_psu: "PSU", k_chart: "Chart",
    s_util: "Usage", s_memutil: "Memory controller", s_tensor: "Tensor cores", s_dram: "DRAM bandwidth",
    s_temp: "Temperature", s_vram: "VRAM", s_power: "Power", s_power_limit: "Power limit", s_clock: "Clock",
    s_memclock: "Memory clock", s_energy: "Energy", s_used: "Used", s_cache: "Cache", s_total: "Total", s_swap: "Swap",
    s_uptime: "Uptime", s_rpm: "Speed", s_liquid: "Liquid", s_pump_rpm: "Pump", s_pump_pct: "Pump",
    s_loaded: "Loaded models", s_installed: "Installed models", s_disk: "Model disk", s_up: "Ollama",
    c_power_limit: "Power limit", c_fan_speed: "Fans", c_pwm: "PWM {0}", c_pwm_named: "{0}", idle_headers: "Headers with no fan ({0})", c_pump_speed: "Pump",
    c_speed_profile: "Speed profile", c_service: "Service",
    op_start: "Start", op_stop: "Stop", op_restart: "Restart",
    other_sensors: "Other sensors", storage: "Storage", network: "Network",
    w_ai_status: "Ollama", w_ai_loaded: "Loaded models", w_ai_installed: "Installed models", w_ai_gpu: "GPU for AI",
    ai_running: "Running", ai_down: "Stopped", ai_version: "Version", ai_service: "Service",
    loaded_n: "{0} loaded", installed_n: "{0} installed", none_loaded: "No model in memory",
    on_gpu: "on GPU", expires_in: "expires in {0}", never: "no expiry", unload: "Unload", load: "Load", keep: "Keep",
    vram_part: "VRAM", ram_part: "RAM", ctx: "context", energy_range: "GPU energy in range",
    ch_gpu_util: "GPU utilization", ch_vram: "VRAM", ch_temps: "Temperatures", ch_power: "Power",
    ch_clocks: "Clocks", ch_fans_rpm: "Fans & pump", ch_fans_pct: "Fans (%)", ch_cpu: "CPU by mode",
    ch_mem: "Memory", ch_net: "Network", ch_disk_io: "Disk I/O", ch_model_mem: "Memory per model", ch_activity: "Loaded models",
    set_appearance: "Appearance", set_theme: "Theme", set_wall: "Background", set_lang: "Language", set_title: "Title",
    set_tabs: "Tabs", set_ai_tab: "AI tab", set_ai_tab_d: "Ollama: status, models and memory",
    set_controls: "Show controls", set_controls_d: "Sliders and buttons that change the hardware",
    set_data: "Data", set_providers: "Providers", set_devices: "Devices", set_sensors: "Sensors & thresholds",
    set_server: "Server", set_layout: "Layout", set_reset_layout: "Reset layout", set_rerun: "Run guided setup again",
    set_backup: "Backup", set_export: "Export settings", set_import: "Import settings",
    v_auto: "Automatic", v_on: "On", v_off: "Off", v_dark: "Dark", v_light: "Light",
    wall_graphite: "Graphite", wall_ocean: "Ocean", wall_dusk: "Dusk", wall_forest: "Forest", wall_plain: "Plain",
    f_enabled: "Enable", f_url: "URL", f_exporter_url: "Exporter (optional)", f_skip_chips: "Chips to ignore", f_binary: "Binary",
    f_service: "systemd service", f_default_keep_alive: "Default keep_alive",
    f_bind: "Listen on", f_port: "Port", f_token: "Token", f_interval: "Interval (s)", f_retention: "Retention (h)",
    f_name: "Name", f_kind: "Drawing", f_warn: "Warning", f_crit: "Critical", f_hidden: "Hidden",
    hint_providers: "In Automatic mode, a provider turns on only if it finds its hardware.",
    hint_server: "127.0.0.1 = this machine only. For the network use 0.0.0.0 and a 12+ character token. Applying restarts the server.",
    hint_sensors: "Thresholds in the sensor's unit. Empty = default.",
    apply_restart: "Apply and restart", restarting: "Restarting the server…", generate: "Generate",
    reset_layout_q: "Reset this tab's layout?",
    onb_welcome: "Your machine at a glance",
    onb_welcome_p: "XRigPanel shows this machine's temperatures, fans, cooling and GPU, and lets you control them. Let's set it up the way you like in a minute.",
    onb_hw: "Here's what I found",
    onb_hw_p: "Turn each data source on or off. You can change this later in Settings.",
    onb_ai_p: "There is an Ollama server on this machine. Do you want an AI tab?",
    onb_no_ai: "Ollama wasn't found. If you install it later, you can turn on the AI tab in Settings.",
    onb_dev: "Choose what to show", onb_dev_p: "Name each device and turn off the ones you don't care about.",
    onb_look: "Appearance", onb_look_p: "Pick a theme, background and language.",
    onb_layout: "Starting layout", onb_layout_p: "Later you can move, resize, remove and add widgets with Edit.",
    p_full: "Complete", p_full_d: "Every device and every chart.",
    p_balanced: "Balanced", p_balanced_d: "The essentials, with the key charts.",
    p_minimal: "Minimal", p_minimal_d: "Just temperatures, GPU and cooling.",
    onb_done: "All set", onb_done_p: "Tap a widget to see details and controls. Use Edit to arrange things your way.",
    days: "d", hours: "h", minutes: "min",
  },
};

let LANG = "es";
function setLang(l) {
  LANG = l === "auto" ? ((navigator.language || "es").toLowerCase().startsWith("es") ? "es" : "en") : l;
  if (!I18N[LANG]) LANG = "en";
  document.documentElement.lang = LANG;
}
function t(key, ...args) {
  let s = key.split(".").reduce((o, k) => (o == null ? undefined : o[k]), I18N[LANG]);
  if (s === undefined) s = key.split(".").reduce((o, k) => (o == null ? undefined : o[k]), I18N.en);
  if (s === undefined) s = key;
  args.forEach((a, i) => { s = String(s).replace(`{${i}}`, a ?? ""); });
  return s;
}
function hasT(key) { return key in (I18N[LANG] || {}) || key in I18N.en; }

/* Formato de valores */
const FMT = {
  num(v, d = 1) { return Number(v).toLocaleString(LANG, { maximumFractionDigits: d, minimumFractionDigits: 0 }); },
  bytes(v) {
    if (v == null) return "–";
    const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0; let x = Math.abs(v);
    while (x >= 1024 && i < u.length - 1) { x /= 1024; i++; }
    return `${v < 0 ? "-" : ""}${FMT.num(x, x < 10 ? 2 : 1)} ${u[i]}`;
  },
  seconds(v) {
    v = Math.round(v); const d = Math.floor(v / 86400), h = Math.floor((v % 86400) / 3600), m = Math.floor((v % 3600) / 60);
    if (d) return `${d} ${t("days")} ${h} ${t("hours")}`;
    if (h) return `${h} ${t("hours")} ${m} ${t("minutes")}`;
    return `${m} ${t("minutes")}`;
  },
  /* devuelve [número, unidad] para poder pintar la unidad más pequeña */
  parts(v, unit) {
    if (v == null || Number.isNaN(v)) return ["–", ""];
    switch (unit) {
      case "C": return [FMT.num(v, v >= 100 ? 0 : 1), "°C"];
      case "%": return [FMT.num(v, v < 10 ? 1 : 0), "%"];
      case "B": { const s = FMT.bytes(v).split(" "); return [s[0], s[1] || ""]; }
      case "B/s": { const s = FMT.bytes(Math.abs(v)).split(" "); return [s[0], (s[1] || "") + "/s"]; }
      case "s": return [FMT.seconds(v), ""];
      case "W": return [FMT.num(v, v < 10 ? 1 : 0), "W"];
      case "V": return [FMT.num(v, 3), "V"];
      case "J": return v > 3.6e5 ? [FMT.num(v / 3.6e6, 3), "kWh"] : [FMT.num(v, 0), "J"];
      case "RPM": return [FMT.num(v, 0), "rpm"];
      case "MHz": return v >= 1000 ? [FMT.num(v / 1000, 2), "GHz"] : [FMT.num(v, 0), "MHz"];
      case "": return [FMT.num(v, 2), ""];
      default: return [FMT.num(v, 1), unit];
    }
  },
  value(v, unit) { const [n, u] = FMT.parts(v, unit); return u ? `${n} ${u}` : n; },
  hero(v, unit) { const [n, u] = FMT.parts(v, unit); return u ? `${n}<small>${u === "°C" ? "°" : u}</small>` : n; },
};
