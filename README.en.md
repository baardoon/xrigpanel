# XRigPanel

A self-hosted web panel to **monitor and control your PC hardware and a local Ollama server**: GPU, CPU, RAM, disks, network, liquid cooling, fans, and loaded LLM models. Each device gets its own animated drawing: fan blades spin at the real RPM, and colours follow the temperature. Everything can be configured from the page itself.

*[Leer en español](README.md)*

- **Widgets you arrange yourself.** The page is a grid of glass widgets in four sizes (small, medium, large, extra large). Press *Edit* to drag them into a new order, resize them from the corner, remove them or add new ones. By default the others close up any gap; turn off *Fill gaps* to place each widget exactly where you want. Tap a widget to open its detail sheet with every sensor, its controls and its charts.
- **Guided first run.** On the first visit, a short setup asks for the language, which data sources to use, which devices to show and what to call them, the theme and wallpaper, and a starting layout. You can run it again from Settings.
- **One cooling panel.** The pump, the radiator and its fans, the liquid temperature and the CPU are drawn as one loop: the coolant moves at the pump's speed and the hot side gets warmer in colour as the liquid heats up. Pump and radiator fan profiles can be set right there. With no liquid cooler, it shows a tower air cooler instead.
- **AI tab you can switch off.** Everything about Ollama lives in its own tab, which can be turned off in Settings (this also turns the Ollama provider off).
- **No dependencies.** Python 3 standard library plus plain HTML/JS. No build step, no CDN, no Grafana or Prometheus.
- **Auto-detects hardware.** Each data source is a *provider* that turns itself on only if it finds its hardware.
- **Configured from the web UI.** You can enable providers, change URLs, rename/hide/reorder devices, change a device's drawing, set warning/critical thresholds, and pick the language (es/en), theme, sampling interval and retention. Config can be imported and exported as JSON.
- **Fan curves.** Any fan or pump whose speed XRigPanel controls can follow a temperature you choose (the liquid, the CPU, the GPU…) along a curve you drag into shape, with presets and hysteresis. If the sensor stops reading, the fan goes to 100 %; stopping XRigPanel or removing the curve returns it to automatic.
- **Omarchy bar widget.** An optional plugin for the [Omarchy](https://omarchy.org) shell shows the CPU, GPU and liquid temperatures in the bar, with a card for cooling, GPU and Ollama (see [`omarchy-plugin/`](omarchy-plugin/)).
- **Installable app.** In Chrome, Edge or any Chromium browser, open the panel and choose *Install XRigPanel* (the icon at the end of the address bar) to get its own window and launcher icon. Browsers only allow this on `localhost` or over HTTPS, so from another device on the LAN put it behind an HTTPS reverse proxy first.
- **Controls.** GPU power limit and fan speed, motherboard PWM fans, liquidctl pump/fans, OpenLinkHub speed profiles, Ollama load/unload/keep_alive and service start/stop/restart.
- **History** in SQLite (48 h by default), with charts over 5 min to 48 h, a synced crosshair and tooltips.

## Providers

| Provider | Hardware | Reads | Controls |
|---|---|---|---|
| `system` | Any Linux | CPU (by mode, temperature, clock), RAM, filesystems, disk I/O, network, uptime | – |
| `nvidia` | NVIDIA GPUs (NVML, ships with the driver) | usage, VRAM, temperature, power, clocks, fan %/RPM, energy | power limit, fan speed* |
| `hwmon` | Anything in `/sys/class/hwmon`: motherboard Super-I/O (nct67xx, it87…), amdgpu, corsair-cpro, NVMe… | temperatures, fans, PWM, power, voltages | PWM fans* |
| `liquidctl` | AIOs and hubs supported by [liquidctl](https://github.com/liquidctl/liquidctl) (NZXT Kraken, Corsair Hydro/Commander, …) | liquid temperature, pump and fan speeds | pump/fan duty |
| `openlinkhub` | Corsair iCUE LINK and other Corsair hubs/AIOs through [OpenLinkHub](https://github.com/jurkovic-nikola/OpenLinkHub) | pump, fans, liquid temperature | speed profile per channel |
| `ollama` | [Ollama](https://ollama.com) | version, installed and loaded models, VRAM/RAM split | load, unload, keep_alive, service* |

\* needs the optional root helper (see below).

If an [nvidia_gpu_exporter](https://github.com/utkuozdemir/nvidia_gpu_exporter) is running, the `nvidia` provider also reads tensor-core activity and DRAM bandwidth from it. This is optional.

## Install

```bash
git clone https://github.com/baardoon/xrigpanel && cd xrigpanel
./install.sh                 # systemd --user service, runs as your user
sudo ./install.sh --helper   # optional: enables the controls that need root
```

Open <http://127.0.0.1:8787>. To try it without installing, run `python3 -m xrigpanel`.

Requirements: Linux, Python ≥ 3.9 and systemd (only for the service). Each provider also needs its own software: the NVIDIA driver, `liquidctl` with its udev rules, or a running OpenLinkHub or Ollama.

### Motherboard fans

Many motherboards need an out-of-tree driver before their fans appear in hwmon, for example `nct6687d-dkms` on MSI AM5 boards or `it87` on Gigabyte boards. Once `sensors` shows the fans, XRigPanel will find them.

## Security

- By default it listens on `127.0.0.1` only. To listen on the LAN you must set a token of at least 12 characters (Settings → Server). The page asks for it once.
- POST requests require `Content-Type: application/json` and a same-origin `Origin`, which blocks basic CSRF.
- Privileged actions go through `/usr/local/bin/xrigpanel-helper`, which is root-owned and invoked with `sudo -n`. It only accepts these commands, and validates every argument:
  - `nvidia-power`: refuses values outside the driver's min/max.
  - `nvidia-fan`: fan speed between 30 and 100 %.
  - `hwmon-pwm`: the path must be under `/sys/devices`.
  - `service`: only for units listed in `/etc/xrigpanel/services`.
- The GPU power limit and manual fan settings are **not persistent**: the driver resets them on reboot.

## Configuration

The config lives in `~/.config/xrigpanel/config.json` and history in `~/.local/share/xrigpanel/history.db`. You can override both with `XRIGPANEL_CONFIG` and `XRIGPANEL_DATA`. See [`config.example.json`](config.example.json).

## Fan curves

Open a fan in its device sheet and press *Curve*. Pick the temperature it should follow, start from a preset (*Quiet*, *Balanced*, *Performance*) and drag the points; double-click to add or remove one. The curve runs on the server, so it keeps working with the page closed.

- It only raises the speed straight away; it lowers it once the temperature has fallen by the hysteresis (3 °C by default), so fans don't hunt up and down.
- If the source sensor stops reading for a few seconds, the fan goes to 100 %.
- Removing the curve, or stopping XRigPanel, puts the fan back in automatic mode. Moving the fan's slider by hand turns its curve off.

Curves work on controls that take a percentage: motherboard PWM headers and NVIDIA fans (both need the root helper) and liquidctl pumps and fans. OpenLinkHub devices keep their own profiles. Curves are stored under `curves` in the config.

## Omarchy plugin

[`omarchy-plugin/`](omarchy-plugin/) is a bar widget for the Omarchy shell. Link it into your plugins and put it on the bar:

```bash
ln -s "$PWD/omarchy-plugin" ~/.config/omarchy/plugins/xrigpanel
omarchy bar put xrigpanel --section right
```

It reads the port and token from XRigPanel's own config and only talks to `127.0.0.1`.

## Development

```bash
python3 -m xrigpanel                       # run from the checkout
python3 -m unittest discover tests        # server tests
node omarchy-plugin/tests/rig.test.mjs    # plugin tests
```

## Adding a provider

1. Create `xrigpanel/providers/yours.py` with a subclass of `core.Provider` that implements `detect()`, `collect(dt)` and, optionally, `act()`.
2. Return devices in the common format described in `xrigpanel/core.py`, using a `kind` the UI can draw: `gpu`, `cpu`, `pump`, `aio`, `fan`, `fanhub`, `board`, `drive`, `memory`, `network`, `psu`, `system`, `sensor` or `llm`.
3. Register it in `xrigpanel/providers/__init__.py` and add its defaults to `config.DEFAULTS["providers"]`.

The UI renders sensors, charts and controls (`range`, `select`, `buttons`) generically, so it needs no changes.

## License

MIT
