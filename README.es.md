# XRigPanel

Panel web local para **vigilar y controlar el hardware de tu PC y un servidor Ollama**: GPU, CPU, RAM, discos, red, refrigeración líquida, ventiladores y modelos LLM cargados. Cada dispositivo tiene su dibujo animado: las aspas giran a las RPM reales y los colores siguen la temperatura. Todo se configura desde la propia página.

- **Widgets que colocas tú.** La página es una cuadrícula de widgets de cristal en cuatro tamaños (pequeño, mediano, grande y extragrande). Con *Editar* los arrastras para reordenarlos, los redimensionas desde la esquina, los quitas o añades otros. Por defecto los demás se recolocan para no dejar huecos; si desactivas *Rellenar huecos*, cada widget se queda donde lo pongas. Al tocar un widget se abre su hoja de detalle con todos los sensores, sus controles y sus gráficas.
- **Configuración guiada.** La primera vez que entras, un asistente corto te pregunta el idioma, qué fuentes de datos usar, qué dispositivos mostrar y cómo llamarlos, el tema y el fondo, y una disposición inicial. Se puede repetir desde Ajustes.
- **Un solo panel de refrigeración.** Bomba, radiador con sus ventiladores, temperatura del líquido y CPU se dibujan como un circuito: el líquido se mueve a la velocidad de la bomba y la rama caliente cambia de color según se calienta. Ahí mismo se cambian los perfiles de la bomba y de los ventiladores del radiador. Si no hay líquida, muestra un disipador de torre por aire.
- **Pestaña de IA que se puede desactivar.** Todo lo de Ollama va en su propia pestaña, que se apaga desde Ajustes (y con ella el proveedor de Ollama).
- **Sin dependencias.** Solo la librería estándar de Python 3 y HTML/JS. Sin compilación, sin CDN, sin Grafana ni Prometheus.
- **Detecta el hardware solo.** Cada fuente de datos es un *proveedor* que se activa únicamente si encuentra su hardware.
- **Se configura desde la web.** Puedes activar proveedores, cambiar URLs, renombrar, ocultar u ordenar dispositivos, cambiar el dibujo de cada uno, fijar umbrales de aviso y crítico, y elegir idioma (es/en), tema, intervalo de muestreo y retención. La configuración se importa y exporta en JSON.
- **Curvas de ventilador.** Cualquier ventilador o bomba cuya velocidad controle XRigPanel puede seguir la temperatura que elijas (líquido, CPU, GPU…) según una curva que dibujas arrastrando puntos, con perfiles y histéresis. Si el sensor deja de leerse, el ventilador va al 100 %; al parar XRigPanel o quitar la curva vuelve a automático.
- **Widget para la barra de Omarchy.** Un plugin opcional para el shell de [Omarchy](https://omarchy.org) muestra las temperaturas de CPU, GPU y líquido en la barra, con una tarjeta de refrigeración, GPU y Ollama (ver [`omarchy-plugin/`](omarchy-plugin/)).
- **Instalable como app.** En Chrome, Edge o cualquier navegador Chromium, abre el panel y elige *Instalar XRigPanel* (el icono al final de la barra de direcciones): tendrá su propia ventana e icono en el lanzador. Los navegadores solo lo permiten en `localhost` o con HTTPS, así que desde otro equipo de la red hace falta ponerlo detrás de un proxy inverso con HTTPS.
- **Controles.** Límite de potencia y ventiladores de la GPU, PWM de la placa base, bomba y ventiladores con liquidctl, perfiles de OpenLinkHub, cargar, descargar y keep_alive de modelos Ollama, y iniciar, parar o reiniciar su servicio.
- **Histórico** en SQLite (48 h por defecto), con gráficas de 5 min a 48 h, cursor sincronizado y tooltips.

La tabla de proveedores, la seguridad y cómo añadir proveedores están en el [README en inglés](README.md).

## Instalación

```bash
git clone https://github.com/<tu-usuario>/xrigpanel && cd xrigpanel
./install.sh                 # servicio systemd de usuario
sudo ./install.sh --helper   # opcional: activa los controles que necesitan root
```

Abre <http://127.0.0.1:8787>. Para probarlo sin instalar nada: `python3 -m xrigpanel`.

## Notas

- **Corsair iCUE LINK:** instala [OpenLinkHub](https://github.com/jurkovic-nikola/OpenLinkHub). En Arch está en AUR como `openlinkhub-bin`. XRigPanel lee y controla los perfiles a través de su API en `127.0.0.1:27003`.
- **Ventiladores de placa en MSI AM5:** necesitas el driver `nct6687d-dkms` (AUR) para verlos y controlarlos.
- El límite de potencia de la GPU y el modo manual de sus ventiladores se pierden al reiniciar el equipo.
- **Curvas de ventilador:** en la hoja de un ventilador pulsa *Curva*, elige la temperatura que debe seguir y arrastra los puntos (doble clic añade o quita uno). La curva corre en el servidor, así que funciona con la página cerrada. Sirve para los conectores PWM de la placa y los ventiladores NVIDIA (ambos con el helper root) y para bombas y ventiladores de liquidctl; los dispositivos de OpenLinkHub siguen usando sus propios perfiles.
- **Plugin de Omarchy:** `ln -s "$PWD/omarchy-plugin" ~/.config/omarchy/plugins/xrigpanel && omarchy bar put xrigpanel --section right`.

## Desarrollo

```bash
python3 -m xrigpanel                       # ejecutar desde el repositorio
python3 -m unittest discover tests        # pruebas del servidor
node omarchy-plugin/tests/rig.test.mjs    # pruebas del plugin
```
