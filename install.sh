#!/usr/bin/env bash
# Instalador de XRigPanel.
#   ./install.sh               servicio de usuario (systemd --user), sin root
#   sudo ./install.sh --helper helper root para controles (potencia, ventiladores, servicios)
#   ./install.sh --uninstall   quita el servicio de usuario
#   sudo ./install.sh --uninstall-helper
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
UNIT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"

case "${1:-}" in
  --helper)
    [[ $EUID -eq 0 ]] || { echo "Ejecuta: sudo $0 --helper  (o: pkexec $0 --helper)"; exit 1; }
    USER_NAME="${SUDO_USER:-}"
    if [[ -z "$USER_NAME" && -n "${PKEXEC_UID:-}" ]]; then USER_NAME="$(id -nu "$PKEXEC_UID")"; fi
    [[ -n "$USER_NAME" && "$USER_NAME" != root ]] || { echo "Ejecuta con sudo o pkexec desde tu usuario normal"; exit 1; }
    install -o root -g root -m 0755 "$DIR/helper/xrigpanel-helper" /usr/local/bin/xrigpanel-helper
    install -d -o root -g root -m 0755 /etc/xrigpanel
    # nombre antiguo (rigpanel): conservar la lista de servicios y quitar helper y sudoers viejos
    if [[ -f /etc/rigpanel/services && ! -f /etc/xrigpanel/services ]]; then install -m 0644 /etc/rigpanel/services /etc/xrigpanel/services; fi
    rm -f /usr/local/bin/rigpanel-helper /etc/sudoers.d/rigpanel
    if [[ ! -f /etc/xrigpanel/services ]]; then
      echo "# Servicios que XRigPanel puede iniciar/parar/reiniciar (uno por línea)" > /etc/xrigpanel/services
      systemctl list-unit-files ollama.service >/dev/null 2>&1 && echo "ollama" >> /etc/xrigpanel/services
      chmod 0644 /etc/xrigpanel/services
    fi
    TMP="$(mktemp)"
    echo "$USER_NAME ALL=(root) NOPASSWD: /usr/local/bin/xrigpanel-helper" > "$TMP"
    visudo -cf "$TMP" >/dev/null
    install -o root -g root -m 0440 "$TMP" /etc/sudoers.d/xrigpanel
    rm -f "$TMP"
    echo "Helper instalado para '$USER_NAME'. Servicios permitidos: /etc/xrigpanel/services"
    ;;
  --uninstall-helper)
    [[ $EUID -eq 0 ]] || { echo "Ejecuta: sudo $0 --uninstall-helper"; exit 1; }
    rm -f /usr/local/bin/xrigpanel-helper /etc/sudoers.d/xrigpanel
    echo "Helper eliminado (se conserva /etc/xrigpanel)."
    ;;
  --uninstall)
    systemctl --user disable --now xrigpanel.service 2>/dev/null || true
    rm -f "$UNIT_DIR/xrigpanel.service"
    systemctl --user daemon-reload
    echo "Servicio eliminado. Config y datos en ~/.config/xrigpanel y ~/.local/share/xrigpanel."
    ;;
  "")
    [[ $EUID -ne 0 ]] || { echo "Instala el servicio como usuario normal (sin sudo)."; exit 1; }
    command -v python3 >/dev/null || { echo "Falta python3"; exit 1; }
    mkdir -p "$UNIT_DIR"
    if [[ -f "$UNIT_DIR/rigpanel.service" ]]; then  # nombre antiguo
      systemctl --user disable --now rigpanel.service 2>/dev/null || true
      rm -f "$UNIT_DIR/rigpanel.service"
    fi
    sed "s|@DIR@|$DIR|g" "$DIR/systemd/xrigpanel.service" > "$UNIT_DIR/xrigpanel.service"
    systemctl --user daemon-reload
    systemctl --user enable --now xrigpanel.service
    PORT=$(python3 -I -c "import json,os;p=os.path.expanduser('~/.config/xrigpanel/config.json');print(json.load(open(p))['server']['port'] if os.path.exists(p) else 8787)" 2>/dev/null || echo 8787)
    echo "XRigPanel en marcha: http://127.0.0.1:$PORT"
    echo "Para los controles que necesitan root: sudo $0 --helper"
    echo "Para que arranque sin iniciar sesión: sudo loginctl enable-linger $USER"
    ;;
  *) sed -n '2,6p' "$0"; exit 1 ;;
esac
