import AppKit

let app = NSApplication.shared
let bundle = Bundle.main
let launcher = Launcher(
    resources: bundle.resourceURL!,
    runtime: bundle.bundleURL.appendingPathComponent("Contents/Helpers/node"),
    version: bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "",
    visit: { NSWorkspace.shared.open($0) })
app.setActivationPolicy(.regular)
app.delegate = launcher
app.run()
