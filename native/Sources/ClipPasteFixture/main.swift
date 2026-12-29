import AppKit

final class TextTarget: NSTextView {
    var board: NSPasteboard!
    var receipt: URL!
    override func paste(_ sender: Any?) {
        string = board.string(forType: .string) ?? ""
        try? string.write(to: receipt, atomically: true, encoding: .utf8)
    }
    override func validateUserInterfaceItem(_ item: NSValidatedUserInterfaceItem) -> Bool {
        // NSTextView's default Paste validation reads the general pasteboard.
        // This fixture is exclusively bound to its named synthetic pasteboard.
        if item.action == #selector(NSText.paste(_:)), let board { return board.availableType(from: [.string]) != nil }
        return false
    }
}

final class TargetDelegate: NSObject, NSApplicationDelegate {
    var window: NSWindow!
    func applicationDidFinishLaunching(_ notification: Notification) {
        let args = CommandLine.arguments
        func value(_ flag: String) -> String? { guard let i = args.firstIndex(of: flag), i + 1 < args.count else { return nil }; return args[i+1] }
        guard let boardName = value("--pasteboard"), let output = value("--receipt"), boardName.hasPrefix("clip.synthetic."), Bundle.main.bundleIdentifier?.hasPrefix("com.cursorclipboard.synthetic-paste.") == true else { exit(2) }
        let receipt = URL(fileURLWithPath: output)
        let target = TextTarget(frame: NSRect(x: 0,y: 0,width: 400,height: 200)); target.board = NSPasteboard(name: NSPasteboard.Name(boardName)); target.receipt = receipt
        target.isEditable = true; target.font = .systemFont(ofSize: 14)
        window = NSWindow(contentRect: NSRect(x: 100,y: 100,width: 400,height: 200), styleMask: [.titled,.closable], backing: .buffered, defer: false)
        window.title = "Cursor Clip Synthetic Paste Target"; window.contentView = target
        let menu = NSMenu()
        let application = NSMenuItem(title: "Synthetic Paste Target",action: nil,keyEquivalent: ""); let applicationActions = NSMenu()
        applicationActions.addItem(NSMenuItem(title: "Quit",action: #selector(NSApplication.terminate(_:)),keyEquivalent: "q")); application.submenu = applicationActions; menu.addItem(application)
        let edit = NSMenuItem(title: "Edit",action: nil,keyEquivalent: ""); let actions = NSMenu()
        let paste = NSMenuItem(title: "Paste",action: #selector(NSText.paste(_:)),keyEquivalent: "v"); paste.target = target
        actions.addItem(paste); edit.submenu = actions; menu.addItem(edit); NSApp.mainMenu = menu
        NSApp.setActivationPolicy(.regular); NSApp.activate(ignoringOtherApps: true)
        window.makeKeyAndOrderFront(nil); window.makeFirstResponder(target)
        var lastReadiness:[String:Bool] = [:]
        let readiness = Timer(timeInterval: 0.02, repeats: true) { timer in
            let conditions = ["active":NSApp.isActive,"keyWindow":self.window.isKeyWindow,"textResponder":self.window.firstResponder === target,
                "bundleIdentity":NSRunningApplication.current.bundleIdentifier == Bundle.main.bundleIdentifier,
                "frontmost":NSWorkspace.shared.frontmostApplication?.processIdentifier == ProcessInfo.processInfo.processIdentifier]
            if conditions != lastReadiness {
                try? JSONSerialization.data(withJSONObject:conditions,options:[.sortedKeys]).write(to:receipt.appendingPathExtension("readiness.json"))
                lastReadiness = conditions
            }
            guard conditions.values.allSatisfy({$0}) else { return }
            do { try JSONSerialization.data(withJSONObject: ["pid":ProcessInfo.processInfo.processIdentifier]).write(to: receipt.appendingPathExtension("ready")) }
            catch { FileHandle.standardError.write(Data("Fixture ready write failed\n".utf8)); NSApp.terminate(nil) }
            timer.invalidate()
        }
        RunLoop.main.add(readiness, forMode: .common)
        let deadline = Date().addingTimeInterval(120)
        let lifetime = Timer(timeInterval: 0.1, repeats: true) { _ in
            if Date() > deadline || FileManager.default.fileExists(atPath: receipt.appendingPathExtension("stop").path) { NSApp.terminate(nil) }
        }
        RunLoop.main.add(lifetime, forMode: .common)
    }
}
let app = NSApplication.shared
let target = TargetDelegate()
app.delegate = target
withExtendedLifetime(target) { app.run() }
