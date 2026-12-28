import AppKit

// The game and its clock live in the bundled Node process. The launcher
// only picks a host mode, opens the local URL and manages that process.
private let sea = NSColor(srgbRed: 0.023, green: 0.102, blue: 0.146, alpha: 1)
private let paper = NSColor(srgbRed: 1, green: 0.952, blue: 0.846, alpha: 1)
private let amber = NSColor(srgbRed: 1, green: 0.774, blue: 0.389, alpha: 1)
private let mist = NSColor(srgbRed: 0.794, green: 0.889, blue: 0.901, alpha: 1)

private final class Backdrop: NSView {
    var image: NSImage?
    override var isOpaque: Bool { true }
    override func draw(_ dirtyRect: NSRect) {
        sea.setFill()
        bounds.fill()
        if let image, image.size.width > 0 {
            let height = bounds.width * image.size.height / image.size.width
            image.draw(in: NSRect(x: 0, y: bounds.height-height, width: bounds.width, height: height))
        }
        let clear = sea.withAlphaComponent(0)
        NSGradient(starting: sea, ending: clear)?.draw(
            from: NSPoint(x: 0, y: 170), to: NSPoint(x: 0, y: 330),
            options: [.drawsBeforeStartingLocation])
        NSGradient(starting: sea.withAlphaComponent(0.52), ending: clear)?.draw(
            from: NSPoint(x: 0, y: bounds.height), to: NSPoint(x: 0, y: bounds.height-75), options: [])
    }
}

final class LaunchButton: NSButton {
    var primary = false
    init(x: CGFloat, primary: Bool) {
        super.init(frame: NSRect(x: x, y: 30, width: 262, height: 50))
        self.primary = primary
        setButtonType(.momentaryPushIn)
        isBordered = false
        focusRingType = .exterior
        keyEquivalent = primary ? "\r" : ""
    }
    required init?(coder: NSCoder) { fatalError() }
    override var focusRingMaskBounds: NSRect { bounds }
    override func drawFocusRingMask() {
        NSBezierPath(roundedRect: bounds, xRadius: 10, yRadius: 10).fill()
    }
    override func draw(_ dirtyRect: NSRect) {
        let path = NSBezierPath(roundedRect: bounds.insetBy(dx: 1, dy: 1), xRadius: 10, yRadius: 10)
        let ink = NSColor(srgbRed: 0.081, green: 0.214, blue: 0.254, alpha: 1)
        let bg = primary ? amber : ink
        bg.withAlphaComponent(isHighlighted || !isEnabled ? 0.68 : 1).setFill()
        path.fill()
        if !primary {
            mist.withAlphaComponent(0.25).setStroke()
            path.stroke()
        }
        let label = NSAttributedString(string: title, attributes: [
            .font: NSFont.systemFont(ofSize: 16, weight: .semibold),
            .foregroundColor: primary ? sea : paper])
        let size = label.size()
        label.draw(at: NSPoint(x: (bounds.width-size.width)/2, y: (bounds.height-size.height)/2))
    }
}

private struct HostReply: Decodable {
    let url: String?
    let guest: String?
    let internet: Bool?
    let addresses: [String]?
    let error: String?
}

final class Launcher: NSObject, NSApplicationDelegate {
    private let resources: URL
    private let runtime: URL
    private let version: String
    private let visit: (URL) -> Bool
    private var worker: Process?
    private var control: Pipe?
    private var game: URL?
    private var window: NSWindow!
    private var status: NSTextField!
    let play = LaunchButton(x: 34, primary: true)
    let host = LaunchButton(x: 308, primary: false)
    let online = LaunchButton(x: 396, primary: false)

    init(resources: URL, runtime: URL, version: String, visit: @escaping (URL) -> Bool) {
        self.resources = resources
        self.runtime = runtime
        self.version = version
        self.visit = visit
    }

    private func label(_ rect: NSRect, _ text: String) -> NSTextField {
        let label = NSTextField(wrappingLabelWithString: text)
        label.frame = rect
        label.textColor = mist
        label.font = NSFont.systemFont(ofSize: 15, weight: .regular)
        label.maximumNumberOfLines = 2
        window.contentView?.addSubview(label)
        return label
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let menu = NSMenu()
        let main = NSMenuItem()
        menu.addItem(main)
        let app = NSMenu()
        app.addItem(withTitle: "Quit The Last Ferry", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        main.submenu = app
        NSApp.mainMenu = menu

        let bounds = NSRect(x: 0, y: 0, width: 604, height: 522)
        window = NSWindow(contentRect: bounds, styleMask: [.titled, .closable, .miniaturizable, .fullSizeContentView],
                          backing: .buffered, defer: false)
        window.title = "The Last Ferry"
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.appearance = NSAppearance(named: .darkAqua)
        window.isMovableByWindowBackground = true
        window.isReleasedWhenClosed = false
        let view = Backdrop(frame: bounds)
        view.image = NSImage(contentsOf: resources.appendingPathComponent("Harbor.jpg"))
        window.contentView = view

        let edition = label(NSRect(x: 34, y: 215, width: 540, height: 20), "")
        edition.attributedStringValue = NSAttributedString(string: "PUERTO BRUMA    /    PRIVATE ALPHA    " + version,
            attributes: [.font: NSFont.systemFont(ofSize: 11, weight: .bold), .kern: 2, .foregroundColor: amber])
        let title = label(NSRect(x: 31, y: 143, width: 540, height: 70), "")
        let heading = NSMutableAttributedString(string: "The Last ", attributes: [
            .font: NSFont(name: "Georgia", size: 53) ?? NSFont.systemFont(ofSize: 53),
            .kern: -2, .foregroundColor: paper])
        heading.append(NSAttributedString(string: "Ferry", attributes: [
            .font: NSFont(name: "Georgia-Italic", size: 53) ?? NSFont.systemFont(ofSize: 53),
            .kern: -2, .foregroundColor: amber]))
        title.attributedStringValue = heading
        status = label(NSRect(x: 34, y: 92, width: 536, height: 45), "")
        status.isSelectable = true
        for button in [play, host, online] { button.target = self; view.addSubview(button) }
        play.action = #selector(localGame)
        host.action = #selector(networkGame)
        online.action = #selector(onlineGame)
        idle()
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        if CommandLine.arguments.contains("--internet") { onlineGame() }
        else if CommandLine.arguments.contains("--play") { localGame() }
    }

    private func idle(_ message: String? = nil) {
        game = nil
        play.frame = NSRect(x: 34, y: 30, width: 184, height: 50)
        host.frame = NSRect(x: 230, y: 30, width: 161, height: 50)
        online.frame = NSRect(x: 403, y: 30, width: 167, height: 50)
        play.title = "Play on this Mac"
        host.title = "Host on Wi-Fi"
        online.title = "Host online"
        online.toolTip = "Open a temporary Cloudflare link. Anyone you share it with can join until you start."
        online.isEnabled = true
        online.isHidden = false
        play.isEnabled = true
        host.isEnabled = true
        status.stringValue = message ?? "Ten minutes, five locals and one traitor. Play solo or invite three friends.\nHost online opens a temporary Cloudflare link for your crew."
    }

    @objc private func localGame() {
        if let game { open(game) } else { start(wifi: false) }
    }
    @objc private func networkGame() {
        if game != nil { stop(); idle() } else { start(wifi: true) }
    }
    @objc private func onlineGame() {
        if worker == nil { start(wifi: false, internet: true) }
        else if game == nil { stop(); idle() }
    }
    private func open(_ url: URL) {
        if !visit(url) {
            status.stringValue = "Open this address in your browser to play.\n" + url.absoluteString
        }
    }

    private func start(wifi: Bool, address: String? = nil, internet: Bool = false) {
        guard worker == nil else { return }
        let task = Process(), input = Pipe(), output = Pipe()
        var environment = ["PATH": "/usr/bin:/bin"]
        if let address { environment["HARBOR_WIFI"] = address }
        task.environment = environment
        task.executableURL = runtime
        task.currentDirectoryURL = resources.appendingPathComponent("game")
        task.arguments = ["server.mjs", "--desktop"] + (wifi ? ["--wifi"] : internet ? ["--internet"] : [])
        task.standardInput = input
        task.standardOutput = output
        task.standardError = FileHandle.nullDevice
        play.isEnabled = false
        host.isEnabled = false
        online.isEnabled = internet
        if internet { online.title = "Cancel" }
        status.stringValue = internet ? "Connecting to Cloudflare…\nYour private invitation will appear in the lobby once it works." : "Lighting the harbor…"
        do { try task.run() } catch {
            idle("Could not start the bundled game. Keep The Last Ferry.app intact and try again.")
            return
        }
        control = input
        worker = task
        let stream = output.fileHandleForReading
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            var bytes = Data()
            while bytes.count < 8192 && !bytes.contains(10) {
                let more = stream.availableData
                if more.isEmpty { break }
                bytes.append(more)
            }
            let reply = try? JSONDecoder().decode(HostReply.self, from: bytes)
            DispatchQueue.main.async { [weak self] in
                guard let self, self.worker === task else { return }
                self.accept(reply, wifi: wifi, internet: internet)
            }
            task.waitUntilExit()
            DispatchQueue.main.async { [weak self] in
                guard let self, self.worker === task else { return }
                self.stop()
                self.idle("The game stopped. Choose a mode to start again.")
            }
        }
    }

    private func accept(_ reply: HostReply?, wifi: Bool, internet: Bool) {
        if wifi, let addresses = reply?.addresses {
            stop()
            idle()
            guard !addresses.isEmpty else {
                status.stringValue = "Connect to private Wi-Fi and try again. A local IPv4 address is needed to invite another device."
                return
            }
            let prompt = NSAlert()
            prompt.messageText = "Choose your private network"
            prompt.informativeText = "Select the address on the same Wi-Fi as your guest."
            let chooser = NSPopUpButton(frame: NSRect(x: 0, y: 0, width: 260, height: 32))
            chooser.addItems(withTitles: addresses)
            prompt.accessoryView = chooser
            prompt.addButton(withTitle: "Host here")
            prompt.addButton(withTitle: "Cancel")
            if prompt.runModal() == .alertFirstButtonReturn, let address = chooser.titleOfSelectedItem {
                start(wifi: true, address: address)
            }
            return
        }
        guard let value = reply?.url, let url = URL(string: value),
              url.scheme == "http", url.host == "127.0.0.1", url.port != nil,
              (reply?.guest != nil) == wifi, (reply?.internet == true) == internet else {
            stop()
            idle(reply?.error ?? "The host could not start. Close other copies and try again.")
            return
        }
        game = url
        online.isHidden = true
        play.frame = NSRect(x: 34, y: 30, width: 262, height: 50)
        host.frame = NSRect(x: 308, y: 30, width: 262, height: 50)
        play.title = "Open a new lobby"
        host.title = "Stop hosting"
        play.isEnabled = true
        host.isEnabled = true
        if internet {
            status.stringValue = "Online lobby open. Wait for Copy invite link before sharing.\nKeep this Mac awake. Stop hosting closes every room and the link."
        } else if let guest = reply?.guest {
            status.stringValue = "Hosting on Wi-Fi. Leave this app open while you play.\nGuests can scan the lobby code or visit " + guest
        } else {
            status.stringValue = "Playing on this Mac only. Leave this app open while you play.\n" + url.absoluteString
        }
        open(url)
    }

    func stop() {
        let task = worker
        worker = nil
        control?.fileHandleForWriting.closeFile()
        control = nil
        if let task, task.isRunning {
            task.terminate()
            task.waitUntilExit()
        }
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) { stop() }
}
