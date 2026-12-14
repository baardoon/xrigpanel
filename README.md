# XRigPanel

Panel web autoalojado para **vigilar y controlar el hardware de tu PC y un servidor Ollama local**: GPU, CPU, RAM, discos, red, refrigeración líquida, ventiladores y los modelos de IA cargados. Cada dispositivo tiene su propio dibujo animado: las aspas giran a las RPM reales y los colores siguen la temperatura. Todo se configura desde la propia página.

*[Read in English](README.en.md)*

- **Widgets que colocas a tu gusto.** La página es una cuadrícula de widgets de cristal en cuatro tamaños (pequeño, mediano, grande y extragrande). Pulsa *Editar* para arrastrarlos a otro orden, redimensionarlos desde la esquina, quitarlos o añadir otros. Por defecto los demás se recolocan para no dejar huecos; si desactivas *Rellenar huecos*, cada widget se queda donde lo pongas. Toca un widget para abrir su ficha con todos los sensores, sus controles y sus gráficas.
- **Configuración guiada.** En la primera visita, un asistente corto pregunta el idioma, qué fuentes de datos usar, qué dispositivos mostrar y cómo llamarlos, el tema y el fondo, y una disposición inicial. Se puede repetir desde Ajustes.
- **Un único panel de refrigeración.** La bomba, el radiador y sus ventiladores, la temperatura del líquido y la CPU se dibujan como un circuito: el líquido avanza a la velocidad de la bomba y el lado caliente se vuelve más cálido según sube la temperatura. Los perfiles de bomba y radiador se cambian ahí mismo. Sin refrigeración líquida, muestra un disipador de torre.
- **Pestaña de IA que se puede apagar.** Todo lo de Ollama vive en su propia pestaña, que se desactiva en Ajustes (esto también apaga el proveedor de Ollama).
- **Sin dependencias.** Biblioteca estándar de Python 3 y HTML/JS sin más. Sin compilación, sin CDN, sin Grafana ni Prometheus.
- **Detecta el hardware solo.** Cada fuente de datos es un *proveedor* que solo se activa si encuentra su hardware.
- **Se configura desde la web.** Puedes activar proveedores, cambiar URLs, renombrar, ocultar y reordenar dispositivos, cambiar el dibujo de cada uno, fijar umbrales de aviso y críticos, y elegir idioma (es/en), tema, intervalo de muestreo y retención. La configuración se importa y exporta en JSON.
- **Curvas de ventilador.** Cualquier ventilador o bomba cuya velocidad controle XRigPanel puede seguir la temperatura que elijas (el líquido, la CPU, la GPU…) según una curva que dibujas arrastrando puntos, con perfiles e histéresis. Si el sensor deja de leerse, el ventilador va al 100 %; al parar XRigPanel o quitar la curva, vuelve a automático.
- **Widget para la barra de Omarchy.** Un plugin opcional para el shell de [Omarchy](https://omarchy.org) muestra en la barra las temperaturas de CPU, GPU y líquido, con una tarjeta de refrigeración, GPU y Ollama (ver [`omarchy-plugin/`](omarchy-plugin/)).
- **Instalable como app.** En Chrome, Edge o cualquier navegador Chromium, abre el panel y elige *Instalar XRigPanel* (el icono al final de la barra de direcciones): tendrá su propia ventana e icono en el lanzador. Los navegadores solo lo permiten en `localhost` o con HTTPS, así que desde otro equipo de la red hace falta ponerlo antes detrás de un proxy inverso con HTTPS.
- **Controles.** Límite de potencia y ventiladores de la GPU, ventiladores PWM de la placa, bomba y ventiladores de liquidctl, perfiles de velocidad de OpenLinkHub, cargar/descargar modelos y keep_alive de Ollama, e iniciar/parar/reiniciar su servicio.
- **Historial** en SQLite (48 h por defecto), con gráficas de 5 min a 48 h, cursor sincronizado y tooltips.

## Proveedores

| Proveedor | Hardware | Lee | Controla |
|---|---|---|---|
| `system` | Cualquier Linux | CPU (por modo, temperatura, frecuencia, por núcleo), RAM, sistemas de archivos, E/S de disco, red, tiempo encendido | – |
| `nvidia` | GPUs NVIDIA (NVML, viene con el driver) | uso, VRAM, temperatura, consumo, relojes, ventilador %/RPM, energía | límite de potencia, ventilador* |
| `hwmon` | Todo lo que aparezca en `/sys/class/hwmon`: Super-I/O de la placa (nct67xx, it87…), amdgpu, corsair-cpro, NVMe… | temperaturas, ventiladores, PWM, consumo, voltajes | ventiladores PWM* |
| `liquidctl` | AIOs y hubs compatibles con [liquidctl](https://github.com/liquidctl/liquidctl) (NZXT Kraken, Corsair Hydro/Commander…) | temperatura del líquido, velocidad de bomba y ventiladores | % de bomba y ventiladores |
| `openlinkhub` | Corsair iCUE LINK y otros hubs/AIOs de Corsair mediante [OpenLinkHub](https://github.com/jurkovic-nikola/OpenLinkHub) | bomba, ventiladores, temperatura del líquido | perfil de velocidad por canal |
| `ollama` | [Ollama](https://ollama.com) | versión, modelos instalados y cargados, reparto VRAM/RAM | cargar, descargar, keep_alive, servicio* |

\* necesita el helper root opcional (ver más abajo).

Si tienes en marcha un [nvidia_gpu_exporter](https://github.com/utkuozdemir/nvidia_gpu_exporter), el proveedor `nvidia` lee además de él la actividad de los tensor cores y el ancho de banda de la memoria. Es opcional.

## Instalación

```bash
git clone https://github.com/baardoon/xrigpanel && cd xrigpanel
./install.sh                 # servicio systemd de usuario, corre con tu usuario
sudo ./install.sh --helper   # opcional: activa los controles que necesitan root
```

Abre <http://127.0.0.1:8787>. Para probarlo sin instalar nada: `python3 -m xrigpanel`.

Requisitos: Linux, Python ≥ 3.9 y systemd (solo para el servicio). Cada proveedor necesita además su propio software: el driver de NVIDIA, `liquidctl` con sus reglas udev, u OpenLinkHub u Ollama en marcha.

### Ventiladores de la placa base

Muchas placas necesitan un driver externo para que sus ventiladores aparezcan en hwmon, por ejemplo `nct6687d-dkms` en placas MSI AM5 o `it87` en Gigabyte. En cuanto `sensors` muestre los ventiladores, XRigPanel los encontrará.

### Corsair iCUE LINK

Instala [OpenLinkHub](https://github.com/jurkovic-nikola/OpenLinkHub) (en Arch está en AUR como `openlinkhub-bin`). XRigPanel lee y controla los perfiles a través de su API en `127.0.0.1:27003`.

## Curvas de ventilador

Abre un ventilador en la ficha de su dispositivo y pulsa *Curva*. Elige qué temperatura debe seguir, parte de un perfil (*Silencio*, *Equilibrado*, *Rendimiento*) y arrastra los puntos; doble clic añade o quita uno. La curva se ejecuta en el servidor, así que funciona con la página cerrada.

- Sube la velocidad al momento y solo la baja cuando la temperatura ha caído lo que marque la histéresis (3 °C por defecto), para que los ventiladores no suban y bajen sin parar.
- Si el sensor de origen deja de leerse unos segundos, el ventilador va al 100 %.
- Al quitar la curva o parar XRigPanel, el ventilador vuelve a automático. Mover su control a mano desactiva la curva.

Las curvas funcionan con los controles que admiten un porcentaje: conectores PWM de la placa y ventiladores NVIDIA (ambos con el helper root), y bombas y ventiladores de liquidctl. Los dispositivos de OpenLinkHub siguen usando sus propios perfiles. Las curvas se guardan en la clave `curves` de la configuración.

## Plugin de Omarchy

[`omarchy-plugin/`](omarchy-plugin/) es un widget para la barra del shell de Omarchy. Enlázalo en tus plugins y ponlo en la barra:

```bash
ln -s "$PWD/omarchy-plugin" ~/.config/omarchy/plugins/xrigpanel
omarchy bar put xrigpanel --section right
```

Lee el puerto y el token de la propia configuración de XRigPanel y solo se conecta a `127.0.0.1`.

## Seguridad

- Por defecto solo escucha en `127.0.0.1`. Para escuchar en la red local hay que poner un token de al menos 12 caracteres (Ajustes → Servidor). La página lo pide una vez.
- Las peticiones POST exigen `Content-Type: application/json` y un `Origin` del mismo sitio, lo que bloquea el CSRF básico.
- Las acciones privilegiadas pasan por `/usr/local/bin/xrigpanel-helper`, propiedad de root e invocado con `sudo -n`. Solo acepta estas órdenes y valida cada argumento:
  - `nvidia-power`: rechaza valores fuera del mínimo y máximo del driver.
  - `nvidia-fan`: velocidad del ventilador entre 30 y 100 %.
  - `hwmon-pwm`: la ruta tiene que estar bajo `/sys/devices`.
  - `service`: solo unidades listadas en `/etc/xrigpanel/services`.
- El límite de potencia de la GPU y los ajustes manuales de ventiladores **no son persistentes**: el driver los restablece al reiniciar.

## Configuración

La configuración está en `~/.config/xrigpanel/config.json` y el historial en `~/.local/share/xrigpanel/history.db`. Puedes cambiar ambas rutas con `XRIGPANEL_CONFIG` y `XRIGPANEL_DATA`. Ver [`config.example.json`](config.example.json).

## Desarrollo

```bash
python3 -m xrigpanel                      # ejecutar desde el repositorio
python3 -m unittest discover tests        # pruebas del servidor
node omarchy-plugin/tests/rig.test.mjs    # pruebas del plugin
```

## Añadir un proveedor

1. Crea `xrigpanel/providers/tuyo.py` con una subclase de `core.Provider` que implemente `detect()`, `collect(dt)` y, si quieres, `act()`.
2. Devuelve dispositivos en el formato común descrito en `xrigpanel/core.py`, con un `kind` que la interfaz sepa dibujar: `gpu`, `cpu`, `pump`, `aio`, `fan`, `fanhub`, `board`, `drive`, `memory`, `network`, `psu`, `system`, `sensor` o `llm`.
3. Regístralo en `xrigpanel/providers/__init__.py` y añade sus valores por defecto a `config.DEFAULTS["providers"]`.

La interfaz pinta sensores, gráficas y controles (`range`, `select`, `buttons`) de forma genérica, así que no hace falta tocarla.

## Licencia

MIT
