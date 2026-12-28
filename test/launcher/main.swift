// Launch the real Mac controls against an extracted game and the bundled
// runtime. Record the browser destination locally instead of opening a tab.
import AppKit

let app = NSApplication.shared
let contents = URL(fileURLWithPath: CommandLine.arguments[1]).appendingPathComponent("Contents")
let destination = URL(fileURLWithPath: CommandLine.arguments[2])
let version = CommandLine.arguments[3]
func fail(_ reason: String) -> Never {
    FileHandle.standardError.write(Data((reason + "\n").utf8))
    exit(1)
}
func capture(_ name: String) {
    guard let view = app.windows.first(where: { $0.title == "The Last Ferry" })?.contentView,
          let pixels = view.bitmapImageRepForCachingDisplay(in: view.bounds) else {
        fail("Could not capture the launcher")
    }
    view.cacheDisplay(in: view.bounds, to: pixels)
    guard let data = pixels.representation(using: .png, properties: [:]) else { fail("PNG unavailable") }
    do { try data.write(to: destination.appendingPathComponent(name + ".png")) }
    catch { fail(error.localizedDescription) }
}

var visited = 0
let launcher = Launcher(resources: contents.appendingPathComponent("Resources"),
    runtime: contents.appendingPathComponent("Helpers/node"), version: version, visit: { url in
        visited += 1
        guard url.host == "127.0.0.1" else { fail("Host did not stay local") }
        DispatchQueue.main.asyncAfter(deadline: .now()+0.12) {
            capture("hosting")
            check(url)
        }
        return true
    })
func check(_ url: URL) {
    guard launcher.host.title == "Stop hosting", launcher.host.isEnabled else { fail("Missing Stop hosting") }
    URLSession.shared.dataTask(with: url) { data, _, error in
        guard error == nil, let data, let html = String(data: data, encoding: .utf8),
              html.contains("data-desktop=\"true\""), html.contains("data-release=\""+version+"\"")
        else { fail("Launcher did not open the packaged ferry") }
        DispatchQueue.main.async {
            // The very same button offers Wi-Fi once idle. Check its state
            // again here so the test can never start a network listener.
            guard launcher.host.title == "Stop hosting" else { fail("Host lost") }
            launcher.host.performClick(nil)
            guard launcher.play.isEnabled, launcher.host.title == "Host on Wi-Fi" else { fail("Stop failed") }
            URLSession.shared.dataTask(with: url) { _, _, error in
                guard error != nil else { fail("Local listener survived stop") }
                DispatchQueue.main.async {
                    if visited == 1 { launcher.play.performClick(nil) }
                    else {
                        print("Local launcher passed play, stop, shutdown and restart.")
                        app.terminate(nil)
                    }
                }
            }.resume()
        }
    }.resume()
}
app.setActivationPolicy(.accessory)
app.delegate = launcher
DispatchQueue.main.asyncAfter(deadline: .now()+0.5) {
    guard launcher.play.title == "Play on this Mac" && launcher.host.title == "Host on Wi-Fi",
          launcher.online.title == "Host online", launcher.online.isEnabled
    else { fail("Unexpected initial mode") }
    capture("launcher")
    launcher.play.performClick(nil)
}
DispatchQueue.main.asyncAfter(deadline: .now()+20) { fail("Launcher timeout") }
app.run()
