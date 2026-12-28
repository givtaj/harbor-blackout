import AppKit

// Reuse the game's own vector lighthouse at each icon size.
let path = CommandLine.arguments[1]
let directory = URL(fileURLWithPath: CommandLine.arguments[2])
guard let mark = NSImage(contentsOfFile: path) else { fatalError("Missing lighthouse") }
for points in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let size = points * scale
        let image = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size,
          bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
          bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: image)!
        let side = CGFloat(size)
        let bounds = NSRect(x: 0, y: 0, width: side, height: side)
        NSColor.clear.setFill()
        bounds.fill(using: .copy)
        let pad = side * 0.091
        let badge = NSBezierPath(roundedRect: bounds.insetBy(dx: pad, dy: pad),
                                 xRadius: side*0.19, yRadius: side*0.19)
        let blue = NSColor(srgbRed: 0.10, green: 0.33, blue: 0.41, alpha: 1)
        let ink = NSColor(srgbRed: 0.013, green: 0.087, blue: 0.15, alpha: 1)
        NSGradient(starting: ink, ending: blue)?.draw(in: badge, angle: 90)
        NSColor.white.withAlphaComponent(0.20).setStroke()
        badge.lineWidth = side / 190
        badge.stroke()
        mark.draw(in: bounds.insetBy(dx: 0.22*side, dy: 0.22*side))
        NSGraphicsContext.restoreGraphicsState()
        let suffix = scale == 2 ? "@2x" : ""
        let name = "icon_\(points)x\(points)\(suffix).png"
        try image.representation(using: .png, properties: [:])!.write(to: directory.appendingPathComponent(name))
    }
}
