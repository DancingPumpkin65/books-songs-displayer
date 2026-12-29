import QtQuick
import QtWebEngine
import org.kde.plasma.plasmoid

WallpaperItem {
    id: root
    // Folder View consumes clicks below its icon layer.
    Timer { id: showDesktop; interval: 10000 }
    function updateLayer() { root.z = showDesktop.running ? -1000 : 1 }
    Timer { interval: 300; running: true; onTriggered: root.updateLayer() }
    Connections { target: showDesktop; function onRunningChanged() { root.updateLayer() } }
    onZChanged: console.log("BooksSongs layer", z)
    Shortcut { sequence: "Ctrl+Alt+I"; onActivated: showDesktop.restart() }
    WebEngineView {
        anchors.fill: parent
        onContextMenuRequested: function(request) {
            request.accepted = true
            showDesktop.restart()
        }
        profile: WebEngineProfile { storageName: "BooksSongs"; offTheRecord: false }
        url: "http://127.0.0.1:5174/"
        onLoadingChanged: function(info) {
            console.log("BooksSongs", info.status, info.errorString)
            if (info.status === WebEngineView.LoadFailedStatus) retry.restart()
        }
        onNewWindowRequested: function(request) {}
        onNavigationRequested: function(request) {
            if (request.isMainFrame && !request.url.toString().startsWith("http://127.0.0.1:5174/")) request.reject()
        }
        Timer { id: retry; interval: 5000; onTriggered: parent.reload() }
    }
}
