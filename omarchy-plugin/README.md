# XRigPanel for the Omarchy bar

A bar widget for the [Omarchy](https://omarchy.org) shell. It shows the CPU, GPU and liquid temperatures from a running [XRigPanel](../README.md), and turns red when one passes its critical threshold.

- **Click** opens a card with cooling (liquid, pump, radiator and case fans), CPU, GPU (temperature, usage, VRAM, power) and Ollama (status and loaded models).
- **Right or middle click** opens the XRigPanel web page.

It reads the port and token from `~/.config/xrigpanel/config.json` and polls `http://127.0.0.1:<port>/api/state` every 3 seconds. It sends nothing anywhere else, and it uses the warning and critical thresholds you set in XRigPanel.

## Install

```bash
ln -s /path/to/xrigpanel/omarchy-plugin ~/.config/omarchy/plugins/xrigpanel
omarchy bar put xrigpanel --section right
```

Translations: English and Spanish (`i18n/`). Tests: `node tests/rig.test.mjs`.
