import AppKit
import SwiftUI
import ClipCore
import CryptoKit

@MainActor final class Delegate: NSObject, NSApplicationDelegate, NSWindowDelegate {
    var model: AppModel?
    var panel: ClipPanel?
    var status: NSStatusItem?
    var observer: NSObjectProtocol?
    var lastExternal: NSRunningApplication?
    var quitting = false
    var fixtureRoot: URL?
    var backdrop: NSWindow?
    var captureTimer: Timer?
    let args = ProcessInfo.processInfo.arguments
    var testMode: Bool { args.contains("--fixture") || args.contains("--self-test") }
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool { if panel?.isVisible != true { toggle() }; return true }
    func value(_ flag: String) -> String? { guard let i = args.firstIndex(of: flag), i + 1 < args.count else { return nil }; return args[i+1] }
    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)
        guard !args.contains(where:{["--check-existing","--capture","--startup-retention-test"].contains($0)}) || testMode else { exit(2) }
        do {
            let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Cursor Clipboard")
            let root: URL
            let key: SymmetricKey
            let board: NSPasteboard
            if testMode {
                guard let explicit = value("--root"), explicit.hasPrefix("/"), let boardName = value("--pasteboard"), boardName.hasPrefix("clip.synthetic.") else { throw ClipError.invalidData }
                root = URL(fileURLWithPath: explicit); key = SymmetricKey(data: Data(repeating: 0x42, count: 32)); board = NSPasteboard(name: NSPasteboard.Name(boardName))
                let applicationSupport = support.deletingLastPathComponent().resolvingSymlinksInPath().path
                guard FixtureRootPolicy.allows(root.resolvingSymlinksInPath().path,protectedPath:applicationSupport) else { throw ClipError.invalidData }
                fixtureRoot = root
            } else {
                root = support.appendingPathComponent("native-v1")
                key = try NativeKey.load(create: !FileManager.default.fileExists(atPath: root.appendingPathComponent("archive.v1.encrypted").path)); board = .general
            }
            let store = try EncryptedStore(root: root, key: key)
            let model = try AppModel(store: store, board: board, testMode: testMode, legacyRoot: testMode ? root : support)
            if testMode, let id = value("--paste-target"), id.hasPrefix("com.cursorclipboard.synthetic-paste.") { model.syntheticPasteTarget = id }
            self.model = model
            if testMode && args.contains("--startup-retention-test") {
                let results = try startupRetentionChecks(root:root,board:board)
                try JSONSerialization.data(withJSONObject:results,options:[.prettyPrinted,.sortedKeys]).write(to:root.appendingPathComponent("startup-results.json"))
                exit(results.values.allSatisfy { $0 } ? 0 : 1)
            }
            if testMode && args.contains("--check-existing") {
                guard FileManager.default.fileExists(atPath:store.file.path) else { throw ClipError.invalidData }
                try EncryptedStore.atomicWrite(Data(try archiveDigest(model.archive).utf8),to:root.appendingPathComponent("restart-digest"))
                exit(0)
            }
            if testMode && model.archive.entries.isEmpty {
                var archive = Archive()
                archive.preferences.shortcut = "CommandOrControl+Control+Alt+Shift+9"
                for text in ["Project notes\nReview the prototype and send the final measurements.", "The updated files are ready for review.", "https://example.com/project/reference"] {
                    archive.entries = try History.adding([["text/plain": Data(text.utf8).base64EncodedString()]], to: archive.entries, now: Date().timeIntervalSince1970 * 1000)
                }
                try store.save(archive); model.archive = archive
            }
            let panel = ClipPanel(contentRect: NSRect(x: 100, y: 100, width: 330, height: 360), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
            panel.isOpaque = false; panel.backgroundColor = .clear
            panel.hasShadow = true; panel.level = .floating; panel.isReleasedWhenClosed = false; panel.delegate = self
            panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
            panel.contentView = NSHostingView(rootView: PopupView(model: model)); self.panel = panel
            panel.escape = { [weak self] in
                guard let self, let model = self.model else { return }
                if model.recording { model.finishRecorder() } else if model.settingsOpen { model.settingsOpen = false } else { self.hide() }
            }
            model.dismiss = { [weak self] in self?.hide() }
            model.refreshMenu = { [weak self] in self?.menu() }
            model.shortcuts.fired = { [weak self] in self?.toggle() }
            let status = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
            status.button?.title = "▤";status.button?.image=legacyStatusImage();status.button?.imagePosition = .imageLeft; status.button?.toolTip = "Cursor Clip"; self.status = status
            menu()
            lastExternal = NSWorkspace.shared.frontmostApplication
            observer = NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main) { [weak self] notification in
                guard let app = notification.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication, app.processIdentifier != ProcessInfo.processInfo.processIdentifier else { return }
                Task { @MainActor in self?.lastExternal = app }
            }
            model.start()
            if testMode { toggle(); if args.contains("--self-test") { Task { await self.selfTest(root: root) } } }
            if testMode { panel.displayIfNeeded(); try Data("ready".utf8).write(to: root.appendingPathComponent("ready")) }
            if testMode && args.contains("--capture") { captureTimer = startFixtureCapture(root:root) { [weak self] in self?.panel?.contentView } }
            if !testMode, !model.migrationNeeded, !FileManager.default.fileExists(atPath: store.file.path) {
                Task { await model.setLogin(true); self.toggle() }
            }
        } catch {
            if testMode { FileHandle.standardError.write(Data("Native fixture startup failed\n".utf8)); exit(1) }
            let alert = NSAlert(); alert.messageText = "Cursor Clip could not start"; alert.informativeText = "Encrypted history could not be opened. Existing data is preserved. Check Keychain access, then reopen the app."; alert.runModal(); NSApp.terminate(nil)
        }
    }
    func menu() {
        guard let model else { return }
        let menu = NSMenu()
        let open = NSMenuItem(title: "Open history   " + (Shortcut(model.archive.preferences.shortcut)?.label ?? ""), action: #selector(toggle), keyEquivalent: ""); open.target = self; menu.addItem(open)
        let settings = NSMenuItem(title: "Settings…", action: #selector(settings), keyEquivalent: ""); settings.target = self; menu.addItem(settings)
        menu.addItem(.separator())
        for (title,action) in [("Migrate legacy history…",#selector(migrateLegacy)),("Export encrypted recovery…",#selector(exportRecovery))] { let item=NSMenuItem(title:title,action:action,keyEquivalent:"");item.target=self;menu.addItem(item) }
        menu.addItem(.separator()); menu.addItem(NSMenuItem(title: "Quit Cursor Clip", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))
        status?.menu = menu
        status?.button?.toolTip = "Cursor Clip · " + (Shortcut(model.archive.preferences.shortcut)?.label ?? "")
        let main = NSMenu(); let item = NSMenuItem(title: "Cursor Clip", action: nil, keyEquivalent: ""); item.submenu = menu.copy() as? NSMenu; main.addItem(item)
        NSApp.mainMenu = main
    }
    @objc func settings() { if panel?.isVisible != true { toggle() }; model?.showSettings() }
    @objc func migrateLegacy() { Task { await model?.migrate() } }
    @objc func exportRecovery() { Task { await model?.rollbackExport() } }
    @objc func toggle() {
        guard let panel, let model else { return }
        if panel.isVisible { hide(); return }
        model.previous = NSWorkspace.shared.frontmostApplication?.processIdentifier == ProcessInfo.processInfo.processIdentifier ? lastExternal : NSWorkspace.shared.frontmostApplication
        model.settingsOpen = false; model.searchOpen = false; model.search = "";model.focusEntry(nil)
        let mouse = NSEvent.mouseLocation
        let screen = NSScreen.screens.first { $0.frame.contains(mouse) } ?? NSScreen.main!
        let visible = screen.visibleFrame
        let width = min(330.0, visible.width), height = min(360.0, visible.height)
        let point = PopupPosition.topLeft(cursorX: mouse.x, cursorY: -mouse.y, x: visible.minX, y: -visible.maxY, width: visible.width, height: visible.height, panelWidth: width, panelHeight: height)
        panel.setFrame(NSRect(x: point.x, y: -point.y - height, width: width, height: height), display: true)
        if testMode, let style = value("--backdrop"), ["light", "dark"].contains(style) {
            if backdrop == nil {
                backdrop = NSWindow(contentRect: panel.frame.insetBy(dx: -80, dy: -80), styleMask: [.borderless], backing: .buffered, defer: false)
                backdrop?.isReleasedWhenClosed = false; backdrop?.level = .normal
            }
            backdrop?.backgroundColor = style == "light" ? .white : .black
            backdrop?.orderFront(nil)
        }
        NSApp.activate(ignoringOtherApps: true); panel.makeKeyAndOrderFront(nil)
        panel.makeFirstResponder(nil)
        fixtureEvent("show")
        Task { await model.prune() }
    }
    func fixtureEvent(_ event: String) {
        guard let root = fixtureRoot else { return }
        let path = root.appendingPathComponent("events.txt")
        let previous = (try? String(contentsOf: path, encoding: .utf8)) ?? ""
        try? (previous + event + "\n").write(to: path, atomically: true, encoding: .utf8)
    }
    func hide() { model?.finishRecorder(); panel?.orderOut(nil); fixtureEvent("hide") }
    func windowDidResignKey(_ notification: Notification) { if !testMode && model?.busy != true { hide() } }
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard let model else { return .terminateNow }
        if model.busy {
            if !quitting { quitting = true; Task { while model.busy { try? await Task.sleep(nanoseconds: 50_000_000) }; model.stop(); NSApp.reply(toApplicationShouldTerminate: true) } }
            return .terminateLater
        }
        model.stop(); return .terminateNow
    }
    func selfTest(root: URL) async {
        guard let model, let panel else { exit(1) }
        do {
            var results = try startupRetentionChecks(root:root,board:model.board)
            model.paused = true
            let initial = model.archive.entries.count
            try NativeClipboard.restore([["text/plain": Data("synthetic paused item".utf8).base64EncodedString()]], to: model.board)
            await model.capture()
            results["pausedNotRecorded"] = model.archive.entries.count == initial
            let initialIDs = Set(model.archive.entries.map(\.id))
            model.paused = false
            try NativeClipboard.restore([["text/plain": ""]], to: model.board)
            await model.capture()
            results["emptyTextIgnored"] = model.archive.entries.count == initial
            for item in model.archive.entries where !initialIDs.contains(item.id) { await model.delete(item) }
            model.paused = true
            results["shortcutRegistered"] = model.shortcuts.registered(model.archive.preferences.shortcut)
            let conflictingShortcut = GlobalShortcut()
            results["shortcutConflict"] = !conflictingShortcut.register(model.archive.preferences.shortcut)
            let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 2, pixelsHigh: 2, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
            for x in 0..<2 { for y in 0..<2 {
                let offset = y * bitmap.bytesPerRow + x * 4
                for (channel, value) in [UInt8(20),60,180,255].enumerated() { bitmap.bitmapData![offset + channel] = value }
            } }
            let formats: Payload = [["text/plain": Data("synthetic rich text".utf8).base64EncodedString(), "text/html": Data("<b>synthetic rich text</b>".utf8).base64EncodedString(), "text/rtf": Data("{\\rtf1 synthetic rich text}".utf8).base64EncodedString()], ["image/png": bitmap.representation(using: .png, properties: [:])!.base64EncodedString(), "image/jpeg": bitmap.representation(using: .jpeg, properties: [:])!.base64EncodedString()]]
            try NativeClipboard.restore(formats, to: model.board)
            results["allPasteboardFormats"] = NativeClipboard.snapshot(model.board) == formats
            let concealed = NSPasteboardItem(); concealed.setString("synthetic concealed text", forType: .string); concealed.setData(Data(), forType: NSPasteboard.PasteboardType("org.nspasteboard.ConcealedType"))
            model.board.clearContents(); model.board.writeObjects([concealed]); model.paused = false
            await model.capture(); results["concealedNotRecorded"] = model.archive.entries.count == initial
            try NativeClipboard.restore([["text/plain": Data("synthetic integration item".utf8).base64EncodedString(), "text/html": Data("<b>synthetic integration item</b>".utf8).base64EncodedString()]], to: model.board)
            model.paused = false; await model.capture()
            results["capture"] = model.archive.entries.count == initial + 1
            let entry = model.archive.entries[0]
            await model.setAutomaticPaste(false)
            await model.select(entry)
            results["copyBack"] = NativeClipboard.snapshot(model.board) == entry.payload
            await model.capture(); results["restoreSuppressed"] = model.archive.entries.count == initial + 1
            if let id = model.syntheticPasteTarget, let receipt = value("--paste-receipt") {
                model.previous = NSRunningApplication.runningApplications(withBundleIdentifier: id).first
                results["pasteTargetFound"] = model.previous != nil
                await model.setAutomaticPaste(true)
                let dispatchBefore = model.pasteDispatchCount
                await model.select(entry)
                try await Task.sleep(nanoseconds: 300_000_000)
                results["automaticPaste"] = (try? String(contentsOfFile: receipt, encoding: .utf8)) == entry.text
                results["pasteTargetFocused"] = NSWorkspace.shared.frontmostApplication?.bundleIdentifier == id
                try JSONSerialization.data(withJSONObject: ["dispatched":model.pasteDispatchCount > dispatchBefore,"accessibilityTrusted":AXIsProcessTrusted(),"postEventAccess":CGPreflightPostEventAccess(),"pasteError":!model.error.isEmpty], options: [.sortedKeys]).write(to: root.appendingPathComponent("paste-diagnostics.json"))
                let other = model.archive.entries.first { $0.id != entry.id }!
                let beforeReceipt = try? Data(contentsOf: URL(fileURLWithPath: receipt))
                let beforeDispatch = model.pasteDispatchCount
                model.simulateDeniedPermission = true
                await model.select(other)
                try await Task.sleep(nanoseconds: 100_000_000)
                results["deniedPermissionCopy"] = NativeClipboard.snapshot(model.board) == other.payload
                results["deniedPermissionNoOutput"] = model.pasteDispatchCount == beforeDispatch && (try? Data(contentsOf: URL(fileURLWithPath: receipt))) == beforeReceipt
                model.simulateDeniedPermission = false
                await model.setAutomaticPaste(false)
            }
            model.search = "integration"; results["search"] = model.visible.count == 1
            await model.delete(entry); results["delete"] = !model.archive.entries.contains(where: { $0.id == entry.id })
            model.search = ""; model.paused = true
            if let helperPath = value("--helper") {
                let helper = URL(fileURLWithPath: helperPath)
                var richArchive = model.archive
                richArchive.entries = try History.adding(formats, to: richArchive.entries, now: Date().timeIntervalSince1970 * 1000)
                richArchive.preferences.login = true
                try await model.commit(richArchive)
                let fixture = model.archive
                let bytes = try await Task.detached { try LegacyBridge.run(using: helper, root: root, mode: "rollback", input: JSONEncoder().encode(fixture), synthetic: true) }.value
                struct Recovery: Decodable { var encryptedSource: String; var settingsSource: String }
                let recovery = try JSONDecoder().decode(Recovery.self, from: bytes)
                guard let encrypted = Data(base64Encoded: recovery.encryptedSource), let settings = Data(base64Encoded: recovery.settingsSource) else { throw ClipError.invalidData }
                try EncryptedStore.atomicWrite(encrypted, to: root.appendingPathComponent("history.encrypted"))
                try EncryptedStore.atomicWrite(settings, to: root.appendingPathComponent("settings.json"))
                let legacyStatus = try JSONSerialization.data(withJSONObject: ["login":fixture.preferences.login])
                try EncryptedStore.atomicWrite(legacyStatus, to: root.appendingPathComponent("status.json"))
                let transferred = try await Task.detached { try LegacyBridge.run(using: helper, root: root, mode: "export", synthetic: true) }.value
                let transfer = try JSONDecoder().decode(BridgeTransfer.self, from: transferred)
                results["safeStorageRoundTrip"] = transfer.envelope.entries == fixture.entries && transfer.envelope.preferences == fixture.preferences
                let migratedStore = try EncryptedStore(root: root.appendingPathComponent("migration-result"), key: SymmetricKey(data: Data(repeating: 0x42, count: 32)))
                let migrated = try Migration.activate(transfer.envelope, encryptedSource: encrypted, settingsSource: settings, store: migratedStore, now: 1)
                results["legacyToNative"] = migrated.entries == fixture.entries && migrated.preferences == fixture.preferences
                results["sourcePreserved"] = try Data(contentsOf: root.appendingPathComponent("history.encrypted")) == encrypted
                try JSONSerialization.data(withJSONObject: ["records":fixture.entries.count,"ids":fixture.entries.map(\.id),"created":fixture.entries.map(\.created),"fingerprintsValid":true], options: [.sortedKeys]).write(to: root.appendingPathComponent("recovery-expected.json"))
                let settingsOnlyRoot = root.appendingPathComponent("legacy-settings-only")
                try FileManager.default.createDirectory(at: settingsOnlyRoot, withIntermediateDirectories: true, attributes: [.posixPermissions:0o700])
                var importedPreferences = fixture.preferences
                importedPreferences.shortcut = "CommandOrControl+Control+Alt+Shift+8"
                let settingsOnlyBytes = try JSONEncoder().encode(importedPreferences)
                try EncryptedStore.atomicWrite(settingsOnlyBytes, to: settingsOnlyRoot.appendingPathComponent("settings.json"))
                try EncryptedStore.atomicWrite(legacyStatus, to: settingsOnlyRoot.appendingPathComponent("status.json"))
                let settingsTransferBytes = try await Task.detached { try LegacyBridge.run(using: helper, root: settingsOnlyRoot, mode: "export", synthetic: true) }.value
                let settingsTransfer = try JSONDecoder().decode(BridgeTransfer.self, from: settingsTransferBytes)
                let saveFailure = settingsOnlyRoot.appendingPathComponent("fail-shortcut-save")
                let settingsStore = try EncryptedStore(root: root.appendingPathComponent("native-settings-only"), key: SymmetricKey(data: Data(repeating:0x42,count:32)),writer:{bytes,url in
                    if FileManager.default.fileExists(atPath:saveFailure.path) { throw ClipError.unavailable }
                    try EncryptedStore.atomicWrite(bytes,to:url)
                })
                let settingsModel = try AppModel(store: settingsStore, board: NSPasteboard(name:NSPasteboard.Name("clip.synthetic.settings." + UUID().uuidString)), testMode:true, legacyRoot:settingsOnlyRoot)
                settingsModel.archive.preferences.shortcut = "CommandOrControl+Control+Alt+Shift+7"
                settingsModel.start(); settingsModel.busy = true
                let migrationBlocker = GlobalShortcut()
                guard migrationBlocker.register(importedPreferences.shortcut) else { throw ClipError.invalidData }
                try await settingsModel.activateMigration(settingsTransfer)
                results["importedShortcutConflictRetainsOld"] = settingsModel.shortcuts.registered("CommandOrControl+Control+Alt+Shift+7") && !settingsModel.shortcuts.registered(importedPreferences.shortcut) && settingsModel.archive.preferences == importedPreferences && settingsModel.error.contains("unavailable")
                try Data().write(to:saveFailure)
                settingsModel.busy = false; settingsModel.candidate = "CommandOrControl+Control+Alt+Shift+7"
                await settingsModel.saveShortcut()
                results["failedSaveRetainsEffectiveShortcut"] = settingsModel.shortcuts.registered("CommandOrControl+Control+Alt+Shift+7") && settingsModel.archive.preferences == importedPreferences && settingsModel.error.contains("Couldn’t save")
                settingsModel.busy = true; try FileManager.default.removeItem(at:saveFailure)
                migrationBlocker.unregister(importedPreferences.shortcut)
                try await settingsModel.activateMigration(settingsTransfer)
                results["settingsOnlyMigration"] = settingsModel.archive.entries.isEmpty && settingsModel.archive.preferences == importedPreferences && !settingsTransfer.envelope.historyPresent
                results["importedShortcutApplied"] = settingsModel.shortcuts.registered(importedPreferences.shortcut) && !settingsModel.shortcuts.registered("CommandOrControl+Control+Alt+Shift+7")
                results["settingsOnlySourcePreserved"] = !FileManager.default.fileExists(atPath:settingsOnlyRoot.appendingPathComponent("history.encrypted").path)
                settingsModel.stop()
            }
            if model.archive.preferences.shortcut == "CommandOrControl+Control+Alt+Shift+9", model.shortcuts.registered(model.archive.preferences.shortcut), AXIsProcessTrusted() {
                panel.orderOut(nil)
                let down = CGEvent(keyboardEventSource: nil, virtualKey: 25, keyDown: true)!
                let up = CGEvent(keyboardEventSource: nil, virtualKey: 25, keyDown: false)!
                down.flags = [.maskCommand,.maskControl,.maskAlternate,.maskShift]; up.flags = down.flags
                down.post(tap: .cghidEventTap); up.post(tap: .cghidEventTap)
                try await Task.sleep(nanoseconds: 300_000_000)
                results["globalShortcutOpensPopup"] = panel.isVisible
            }
            model.stop(); model.paused = false
            panel.makeKeyAndOrderFront(nil); model.settingsOpen = true; model.recording = true; model.candidate = model.archive.preferences.shortcut
            try await Task.sleep(nanoseconds:150_000_000)
            let recorderFocused = panel.firstResponder is ShortcutRecorder
            if let event=NSEvent.keyEvent(with:.keyDown,location:.zero,modifierFlags:[],timestamp:ProcessInfo.processInfo.systemUptime,windowNumber:panel.windowNumber,context:nil,characters:"\u{1b}",charactersIgnoringModifiers:"\u{1b}",isARepeat:false,keyCode:53) { NSApp.sendEvent(event) }
            results["recorderEscapeDismisses"] = recorderFocused && !model.recording
            model.settingsOpen = true; model.recording = true; model.shortcuts.suspended = true
            model.searchOpen = false; model.toggleSearch()
            results["searchExitsRecorder"] = !model.recording && !model.shortcuts.suspended && model.searchOpen && !model.settingsOpen
            model.recording = true; model.shortcuts.suspended = true
            settings()
            results["menuSettingsExitsRecorder"] = !model.recording && !model.shortcuts.suspended && model.settingsOpen && !model.searchOpen && model.search.isEmpty
            model.toggleSearch()
            try await Task.sleep(nanoseconds:100_000_000)
            if let view = panel.contentView, let field = fixtureDescendants(view).compactMap({ $0 as? FocusedSearchField }).first {
                func borderMatches(_ focused: Bool,phase:String) -> Bool {
                    view.layoutSubtreeIfNeeded(); view.displayIfNeeded()
                    guard let rep = view.bitmapImageRepForCachingDisplay(in:view.bounds) else { return false }
                    view.cacheDisplay(in:view.bounds,to:rep)
                    let scale = CGFloat(rep.pixelsWide) / view.bounds.width
                    let expected:[CGFloat] = focused ? [0.717647,0.772549,1.0] : [0.258824,0.274510,0.317647]
                    guard let referenceColor=NSColor(srgbRed:expected[0],green:expected[1],blue:expected[2],alpha:1).usingColorSpace(rep.colorSpace) else{return false}
                    let reference=[referenceColor.redComponent,referenceColor.greenComponent,referenceColor.blueComponent]
                    let fieldFrame = field.convert(field.bounds,to:view)
                    let borderY = view.isFlipped ? fieldFrame.midY-18 : fieldFrame.midY+18
                    let row = Int((view.isFlipped ? borderY-view.bounds.minY : view.bounds.maxY-borderY)*scale)
                    let x = Int((fieldFrame.midX-view.bounds.minX)*scale)
                    let samples = (0..<rep.pixelsHigh).map { y -> [CGFloat] in
                        guard let c=rep.colorAt(x:x,y:y) else{return []}
                        return [c.redComponent,c.greenComponent,c.blueComponent]
                    }
                    let details:[String:Any] = ["viewFlipped":view.isFlipped,"fieldFrame":[fieldFrame.minX,fieldFrame.minY,fieldFrame.width,fieldFrame.height],"bitmapColorSpace":rep.colorSpace.localizedName ?? "unknown","referenceSRGB":expected,"referenceBitmapRGB":reference,"scale":scale,"row":row,"column":x,"samples":samples]
                    if let png=rep.representation(using:.png,properties:[:]) { try? png.write(to:root.appendingPathComponent("search-"+phase+".png")) }
                    try? JSONSerialization.data(withJSONObject:details,options:[.sortedKeys]).write(to:root.appendingPathComponent("search-"+phase+".json"))
                    return (max(0,row-1)...min(rep.pixelsHigh-1,row+1)).contains { y in
                        guard let color=rep.colorAt(x:x,y:y) else{return false}
                        return zip([color.redComponent,color.greenComponent,color.blueComponent],reference).allSatisfy { abs($0.0-$0.1)<0.025 }
                    }
                }
                panel.makeFirstResponder(field); try await Task.sleep(nanoseconds:100_000_000)
                results["searchFocusedBorder"] = borderMatches(true,phase:"focused")
                panel.makeFirstResponder(nil); try await Task.sleep(nanoseconds:100_000_000)
                results["searchUnfocusedBorder"] = borderMatches(false,phase:"unfocused")
                panel.makeFirstResponder(field); try await Task.sleep(nanoseconds:100_000_000)
                results["searchRefocusedBorder"] = borderMatches(true,phase:"refocused")
                let caret=(field.currentEditor() as? NSTextView)?.insertionPointColor.usingColorSpace(.sRGB)
                results["searchCaretMatchesReference"] = caret.map { zip([$0.redComponent,$0.greenComponent,$0.blueComponent],[CGFloat(242)/255,CGFloat(243)/255,CGFloat(245)/255]).allSatisfy { abs($0.0-$0.1)<0.005 } } ?? false
            } else {
                for key in ["searchFocusedBorder","searchUnfocusedBorder","searchRefocusedBorder","searchCaretMatchesReference"] { results[key] = false }
                let classes=panel.contentView.map { fixtureDescendants($0).map { String(describing:type(of:$0)) } } ?? []
                try? JSONSerialization.data(withJSONObject:["fieldFound":false,"viewClasses":classes],options:[.sortedKeys]).write(to:root.appendingPathComponent("search-diagnostics.json"))
            }
            model.finishRecorder(); model.settingsOpen = false
            model.searchOpen = false
            panel.makeKeyAndOrderFront(nil)
            try await Task.sleep(nanoseconds: 300_000_000)
            guard let view = panel.contentView, let rep = view.bitmapImageRepForCachingDisplay(in: view.bounds) else { throw ClipError.unavailable }
            view.cacheDisplay(in: view.bounds, to: rep)
            let corners = [(0,0),(rep.pixelsWide-1,0),(0,rep.pixelsHigh-1),(rep.pixelsWide-1,rep.pixelsHigh-1)]
            results["transparentRoundedCorners"] = corners.allSatisfy { (rep.colorAt(x:$0.0,y:$0.1)?.alphaComponent ?? 1) < 0.01 }
            results["opaqueInterior"] = (rep.colorAt(x:rep.pixelsWide/2,y:rep.pixelsHigh/2)?.alphaComponent ?? 0) > 0.99; results["frameBorderInsideBounds"] = frameBorderIsInset(rep,points:view.bounds.width); results["fontSmoothingMatchesReference"] = UserDefaults.standard.integer(forKey:"AppleFontSmoothing")==0
            if let png = rep.representation(using: .png, properties: [:]) { try png.write(to: root.appendingPathComponent("popup.png")) }
            results["dimensions"] = panel.frame.size == NSSize(width: 330, height: 360)
            results["previewWrappingMatchesReference"] = PreviewLayout.lines("Project notes\nReview the prototype and send the final measurements.",width:267) == ["Project notes","Review the prototype and send the final …"] && PreviewLayout.lines("A\nB\nC",width:267) == ["A","B…"] && PreviewLayout.lines("A\r\nB\r\nC",width:267) == ["A","B…"] && PreviewLayout.preview(String(repeating:"x",count:400)).utf16.count == 300
            let rowBorder=RowBottomBorder().path(in:CGRect(x:0,y:0,width:100,height:43))
            results["rowBorderGeometry"] = abs(rowBorder.boundingRect.height-5)<0.001 && rowBorder.contains(CGPoint(x:50,y:42.5)) && !rowBorder.contains(CGPoint(x:50,y:41.5))
            model.focusEntry(model.visible.first?.id);hide();toggle()
            results["popupReopensUnselected"] = model.selectedEntry == nil && !(panel.firstResponder is PickButton)
            try EncryptedStore.atomicWrite(Data(try archiveDigest(model.archive).utf8),to:root.appendingPathComponent("expected-restart-digest"))
            try JSONSerialization.data(withJSONObject: results, options: [.prettyPrinted, .sortedKeys]).write(to: root.appendingPathComponent("results.json"))
            model.stop(); exit(results.values.allSatisfy { $0 } ? 0 : 1)
        } catch { model.stop(); exit(1) }
    }
    func archiveDigest(_ archive:Archive) throws -> String {
        let encoder=JSONEncoder();encoder.outputFormatting=[.sortedKeys]
        return Capture.digest(try encoder.encode(archive))
    }
    func startupRetentionChecks(root:URL,board:NSPasteboard) throws -> [String:Bool] {
        let now = Date().timeIntervalSince1970 * 1000
        func entry(_ text:String,_ created:Double) throws -> Entry {
            try History.adding([["text/plain":Data(text.utf8).base64EncodedString()]],to:[],now:created)[0]
        }
        let expired = try entry("synthetic expired startup row",now-History.retention-10_000)
        let retained = try entry("synthetic retained startup row",now-1000)
        let future = try entry("synthetic future startup row",now+60_000)
        let original = Archive(entries:[future,retained,expired])
        let key = SymmetricKey(data:Data(repeating:0x63,count:32))
        let store = try EncryptedStore(root:root.appendingPathComponent("hidden-startup"),key:key)
        try store.save(original)
        let hidden = try AppModel(store:store,board:board,testMode:true,legacyRoot:store.root)
        let pruned = try store.load()
        var results = ["startupPrunesPersistedHistory":hidden.archive.entries == [retained] && pruned.entries == [retained]]
        var failWrite = false
        let failing = try EncryptedStore(root:root.appendingPathComponent("hidden-startup-failure"),key:key,writer:{bytes,file in
            if failWrite { throw ClipError.unavailable }
            try EncryptedStore.atomicWrite(bytes,to:file)
        })
        try failing.save(original)
        let before = try Data(contentsOf:failing.file)
        failWrite = true
        var rejected = false
        do { _ = try AppModel(store:failing,board:board,testMode:true,legacyRoot:failing.root) } catch { rejected = true }
        let after = try Data(contentsOf:failing.file), reloaded = try failing.load()
        results["startupPruneFailurePreservesStore"] = rejected && after == before && reloaded == original
        return results
    }
}

func fixtureDescendants(_ view: NSView) -> [NSView] {
    view.subviews.flatMap { [$0] + fixtureDescendants($0) }
}

func frameBorderIsInset(_ rep:NSBitmapImageRep,points:CGFloat)->Bool {
    let scale=max(1,Int((CGFloat(rep.pixelsWide)/points).rounded())),w=rep.pixelsWide,h=rep.pixelsHigh
    let edges=[(0...scale+1).map{(w/2,$0)},(0...scale+1).map{(w/2,h-1-$0)},(0...scale+1).map{($0,h/2)},(0...scale+1).map{(w-1-$0,h/2)}]
    func components(_ p:(Int,Int))->[CGFloat]{guard let c=rep.colorAt(x:p.0,y:p.1)?.usingColorSpace(.sRGB)else{return []};return[c.redComponent,c.greenComponent,c.blueComponent,c.alphaComponent]}
    func equal(_ a:[CGFloat],_ b:[CGFloat])->Bool { a.count==4 && b.count==4 && zip(a,b).allSatisfy{abs($0.0-$0.1)<0.005} }
    return edges.allSatisfy { edge in
        let border=components(edge[0]),canvas=components(edge[scale])
        guard border.count==4,canvas.count==4,border[3]>0.99,canvas[3]>0.99 else{return false}
        return (0..<scale).allSatisfy{equal(components(edge[$0]),border)}
            && equal(canvas,components(edge[scale+1]))
            && zip(border.prefix(3),canvas.prefix(3)).contains{abs($0.0-$0.1)>0.01}
    }
}

if !FixtureLaunchPolicy.allows(arguments:ProcessInfo.processInfo.arguments,
    identifier:Bundle.main.bundleIdentifier,
    marked:Bundle.main.object(forInfoDictionaryKey:"NativeMigrationFixtureOnly") as? Bool == true,
    homeLibrary:FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library").path) {
    FileHandle.standardError.write(Data("CURSOR_CLIP_NATIVE_FIXTURE_ONLY_REFUSED\n".utf8))
    exit(78)
}

UserDefaults.standard.register(defaults:["AppleFontSmoothing":0])
MainActor.assumeIsolated {
    let app = NSApplication.shared
    let delegate = Delegate()
    app.delegate = delegate
    withExtendedLifetime(delegate) { app.run() }
}
