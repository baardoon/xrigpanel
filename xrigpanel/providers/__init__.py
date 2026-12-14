from .hwmon import Hwmon
from .liquidctl import Liquidctl
from .nvidia import Nvidia
from .ollama import Ollama
from .openlinkhub import OpenLinkHub
from .system import System

# Orden = orden de recogida. Para añadir un proveedor: subclase de core.Provider,
# añádela aquí y (opcional) sus opciones por defecto en config.DEFAULTS["providers"].
ALL = [System, Nvidia, Hwmon, Liquidctl, OpenLinkHub, Ollama]
