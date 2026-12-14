import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Rig.js" as Rig

// Temperaturas de XRigPanel en la barra y una tarjeta con refrigeración, CPU,
// GPU y Ollama. Lee la config de XRigPanel (puerto y token) del disco y pregunta
// a http://127.0.0.1 cada 3 s; no sale nada del equipo.
BarWidget {
  id: root
  moduleName: "xrigpanel"
  implicitWidth: button.implicitWidth
  implicitHeight: button.implicitHeight

  property var cfg: ({})
  property var info: Rig.summarize(null, null)
  property bool reachable: false
  property bool loadedOnce: false
  property bool popupOpen: false
  property var xhr: null

  readonly property string home: Quickshell.env("HOME") || ""
  readonly property string configPath: (Quickshell.env("XDG_CONFIG_HOME") || root.home + "/.config") + "/xrigpanel/config.json"
  readonly property string url: Rig.baseUrl(root.cfg)

  function close() { popupOpen = false }

  function deg(v) { return v === null || v === undefined ? "–" : Commons.I18n.formatNumber(Math.round(v)) + "°" }
  function fmt(v, unit, dec) { return v === null || v === undefined ? "–" : Commons.I18n.formatNumber(v, dec || 0) + " " + unit }
  function gb(b) { return b === null || b === undefined ? "–" : Commons.I18n.formatNumber(b / 1073741824, 1) + " GB" }

  function openPanel() {
    root.close()
    Quickshell.execDetached(["omarchy-launch-webapp", root.url + "/"])
  }

  function poll() {
    if (root.xhr) return
    var req = new XMLHttpRequest()
    root.xhr = req
    abortTimer.restart()
    req.onreadystatechange = function() {
      if (req.readyState !== XMLHttpRequest.DONE) return
      abortTimer.stop()
      root.xhr = null
      var body = String(req.responseText || "")
      if (req.status !== 200 || body.length > 4000000) { root.reachable = false; root.loadedOnce = true; return }
      try {
        root.info = Rig.summarize(JSON.parse(body), root.cfg)
        root.reachable = root.info.ok
      } catch (e) { root.reachable = false }
      root.loadedOnce = true
    }
    req.open("GET", root.url + "/api/state")
    var tok = Rig.token(root.cfg)
    if (tok) req.setRequestHeader("X-Token", tok)
    req.send()
  }

  Translations { id: strings; directory: Qt.resolvedUrl("i18n") }

  FileView {
    id: configFile
    path: root.configPath
    watchChanges: true
    printErrors: false
    onLoaded: { try { root.cfg = JSON.parse(text()) || {} } catch (e) { root.cfg = {} } }
    onFileChanged: reload()
  }

  Timer { id: abortTimer; interval: 2500; onTriggered: if (root.xhr) { root.xhr.abort(); root.xhr = null; root.reachable = false; root.loadedOnce = true } }
  Timer { interval: 3000; running: true; repeat: true; triggeredOnStart: true; onTriggered: root.poll() }

  WidgetButton {
    id: button
    anchors.fill: parent
    bar: root.bar
    active: root.reachable && root.info.alert === "crit"
    text: {
      if (!root.reachable) return "\u{F058C} –"
      var parts = []
      if (root.info.cpu && root.info.cpu.temp !== null) parts.push("\u{F0EE0} " + root.deg(root.info.cpu.temp))
      if (root.info.gpu && root.info.gpu.temp !== null) parts.push("\u{F08AE} " + root.deg(root.info.gpu.temp))
      if (root.info.cooling && root.info.cooling.liquid !== null) parts.push("\u{F058C} " + root.deg(root.info.cooling.liquid))
      return parts.length ? parts.join("  ") : "\u{F029A}"
    }
    tooltipText: !root.reachable
      ? (root.loadedOnce ? strings.t("offline").arg(root.url) : strings.t("loading"))
      : root.info.alert === "crit" ? strings.t("tooltip.crit")
      : root.info.alert === "warn" ? strings.t("tooltip.warn")
      : strings.t("tooltip")
    onPressed: function(mouseButton) {
      if (mouseButton === Qt.MiddleButton || mouseButton === Qt.RightButton) root.openPanel()
      else root.popupOpen = !root.popupOpen
    }
  }

  // fila "etiqueta ······ valor"; todo el texto en PlainText
  component InfoRow: Item {
    property string label: ""
    property string value: ""
    property string tone: ""
    width: parent ? parent.width : 0
    implicitHeight: Math.max(l.implicitHeight, v.implicitHeight) + Style.space(3)
    Text {
      id: l
      anchors.left: parent.left
      anchors.right: v.left
      anchors.rightMargin: Style.space(10)
      anchors.verticalCenter: parent.verticalCenter
      textFormat: Text.PlainText
      elide: Text.ElideRight
      text: parent.label
      color: Commons.Color.popups.text
      opacity: 0.7
      font.family: Style.font.family
      font.pixelSize: Style.font.body
    }
    Text {
      id: v
      anchors.right: parent.right
      anchors.verticalCenter: parent.verticalCenter
      textFormat: Text.PlainText
      width: Math.min(implicitWidth, parent.width * 0.62)
      elide: Text.ElideRight
      horizontalAlignment: Text.AlignRight
      text: parent.value
      color: parent.tone === "crit" ? Commons.Color.urgent : parent.tone === "warn" ? Commons.Color.warning : Commons.Color.popups.text
      font.family: Style.font.family
      font.pixelSize: Style.font.body
      font.bold: parent.tone !== ""
    }
  }

  PopupCard {
    id: popup
    anchorItem: root
    bar: root.bar
    owner: root
    open: root.popupOpen
    contentWidth: popup.fittedContentWidth(Style.space(300))
    contentHeight: popup.fittedContentHeight(column.implicitHeight)

    Column {
      id: column
      width: parent.width
      spacing: Style.space(4)

      Text {
        textFormat: Text.PlainText
        text: "XRigPanel"
        color: Commons.Color.popups.text
        font.family: Style.font.family
        font.pixelSize: Style.font.subtitle
        font.bold: true
      }

      Text {
        visible: !root.reachable
        width: parent.width
        wrapMode: Text.WordWrap
        textFormat: Text.PlainText
        text: root.loadedOnce ? strings.t("offline").arg(root.url) : strings.t("loading")
        color: Commons.Color.popups.text
        opacity: 0.7
        font.family: Style.font.family
        font.pixelSize: Style.font.body
      }

      // ---- refrigeración
      PanelSectionHeader {
        visible: root.reachable && !!root.info.cooling
        topPadding: Style.space(6)
        text: strings.t("cooling") + (root.info.cooling && root.info.cooling.name ? " · " + root.info.cooling.name : "")
        foreground: Commons.Color.popups.text
      }
      InfoRow {
        visible: root.reachable && !!root.info.cooling && root.info.cooling.liquid !== null
        label: strings.t("liquid")
        value: root.info.cooling ? root.fmt(root.info.cooling.liquid, "°C", 1) : ""
        tone: root.info.cooling ? root.info.cooling.level : ""
      }
      InfoRow {
        visible: root.reachable && !!root.info.cooling && root.info.cooling.pump !== null
        label: strings.t("pump")
        value: root.info.cooling ? root.fmt(root.info.cooling.pump, "rpm") : ""
      }
      InfoRow {
        visible: root.reachable && !!root.info.cooling && root.info.cooling.radiator !== null
        label: root.info.cooling ? strings.tn("radiator", root.info.cooling.radiatorCount).arg(root.info.cooling.radiatorCount) : ""
        value: root.info.cooling ? root.fmt(root.info.cooling.radiator, "rpm") : ""
      }
      InfoRow {
        visible: root.reachable && !!root.info.cooling && root.info.cooling.caseFans !== null
        label: strings.t("case")
        value: root.info.cooling ? root.fmt(root.info.cooling.caseFans, "rpm") : ""
      }

      // ---- CPU
      PanelSectionHeader {
        visible: root.reachable && !!root.info.cpu
        topPadding: Style.space(6)
        width: parent.width
        elide: Text.ElideRight
        text: "CPU" + (root.info.cpu ? " · " + root.info.cpu.name : "")
        foreground: Commons.Color.popups.text
      }
      InfoRow {
        visible: root.reachable && !!root.info.cpu
        label: strings.t("temperature")
        value: root.info.cpu ? root.fmt(root.info.cpu.temp, "°C", 1) : ""
        tone: root.info.cpu ? root.info.cpu.level : ""
      }
      InfoRow {
        visible: root.reachable && !!root.info.cpu
        label: strings.t("usage")
        value: root.info.cpu ? root.fmt(root.info.cpu.util, "%") : ""
      }

      // ---- GPU
      PanelSectionHeader {
        visible: root.reachable && !!root.info.gpu
        topPadding: Style.space(6)
        width: parent.width
        elide: Text.ElideRight
        text: "GPU" + (root.info.gpu ? " · " + root.info.gpu.name : "")
        foreground: Commons.Color.popups.text
      }
      InfoRow {
        visible: root.reachable && !!root.info.gpu
        label: strings.t("temperature")
        value: root.info.gpu ? root.fmt(root.info.gpu.temp, "°C") : ""
        tone: root.info.gpu ? root.info.gpu.level : ""
      }
      InfoRow {
        visible: root.reachable && !!root.info.gpu
        label: strings.t("usage")
        value: root.info.gpu ? root.fmt(root.info.gpu.util, "%") : ""
      }
      InfoRow {
        visible: root.reachable && !!root.info.gpu && root.info.gpu.vram !== null
        label: "VRAM"
        value: root.info.gpu ? root.gb(root.info.gpu.vram) + (root.info.gpu.vramMax ? " / " + root.gb(root.info.gpu.vramMax) : "") : ""
      }
      InfoRow {
        visible: root.reachable && !!root.info.gpu && root.info.gpu.power !== null
        label: strings.t("power")
        value: root.info.gpu ? root.fmt(root.info.gpu.power, "W") : ""
      }

      // ---- Ollama
      PanelSectionHeader {
        visible: root.reachable && !!root.info.llm
        topPadding: Style.space(6)
        text: "Ollama" + (root.info.llm && root.info.llm.version ? " " + root.info.llm.version : "")
        foreground: Commons.Color.popups.text
      }
      InfoRow {
        visible: root.reachable && !!root.info.llm
        label: strings.t("status")
        value: root.info.llm ? (root.info.llm.up ? strings.t("running") : strings.t("stopped")) : ""
        tone: root.info.llm && !root.info.llm.up ? "crit" : ""
      }
      InfoRow {
        visible: root.reachable && !!root.info.llm
        label: root.info.llm ? strings.tn("loaded", root.info.llm.loaded.length).arg(root.info.llm.loaded.length) : ""
        value: root.info.llm ? (root.info.llm.loaded.join(", ") || "–") : ""
      }

      PanelSeparator { visible: true; foreground: Commons.Color.popups.text }

      PopupMenuRow {
        text: "\u{F03CC}  " + strings.t("open")
        onTriggered: root.openPanel()
      }
    }
  }
}
