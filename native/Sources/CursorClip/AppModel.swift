import AppKit
import SwiftUI
import ClipCore
import CryptoKit
import ServiceManagement

actor Vault {
    let store: EncryptedStore
    init(_ store: EncryptedStore) { self.store = store }
    func save(_ archive: Archive) throws { try store.save(archive) }
    func migrate(_ transfer: BridgeTransfer) throws -> Archive {
        guard let bytes = Data(base64Encoded: transfer.encryptedSource) else { throw ClipError.invalidData }
        return try Migration.activate(transfer.envelope, encryptedSource: bytes, settingsSource: transfer.settingsSource.flatMap { Data(base64Encoded: $0) }, statusSource: transfer.statusSource.flatMap { Data(base64Encoded: $0) }, store: store, now: Date().timeIntervalSince1970 * 1000)
    }
}

struct BridgeTransfer: Codable {
    var envelope: LegacyEnvelope
    var encryptedSource: String
    var settingsSource: String?
    var statusSource: String?
}

@MainActor final class AppModel: ObservableObject {
    @Published var archive: Archive
    @Published var paused = false
    @Published var busy = false
    @Published var error = ""
    @Published var settingsOpen = false
    @Published var searchOpen = false
    @Published var search = ""
    @Published var recording = false
    @Published var candidate = ""
    @Published var migrationNeeded = false
    @Published var selectedEntry: String?
    var pickButtons: [String: WeakPickButton] = [:]
    let vault: Vault
    let board: NSPasteboard
    let testMode: Bool
    let legacyRoot: URL
    let shortcuts = GlobalShortcut()
    var dismiss: (() -> Void)?
    var refreshMenu: (() -> Void)?
    var previous: NSRunningApplication?
    private var tracker: CaptureTracker
    private var timer: Timer?
    private var pruneTimer: Timer?
    var syntheticPasteTarget: String?
    var simulateDeniedPermission = false
    private(set) var pasteDispatchCount = 0
    init(store: EncryptedStore, board: NSPasteboard, testMode: Bool, legacyRoot: URL) throws {
        var loaded = try store.load()
        let retained = History.pruned(loaded.entries,now:Date().timeIntervalSince1970 * 1000)
        if retained != loaded.entries {
            loaded.entries = retained
            try store.save(loaded)
        }
        self.archive = loaded; self.vault = Vault(store); self.board = board; self.testMode = testMode; self.legacyRoot = legacyRoot
        tracker = CaptureTracker(change: board.changeCount, fingerprint: try Capture.fingerprint(NativeClipboard.snapshot(board)))
        let hasLegacyProfile = ["history.encrypted", "settings.json", "status.json", "configured"].contains { FileManager.default.fileExists(atPath: legacyRoot.appendingPathComponent($0).path) }
        migrationNeeded = !testMode && archive.migrationDigest == nil && archive.entries.isEmpty && hasLegacyProfile
        if !testMode, !FileManager.default.fileExists(atPath: store.file.path) { archive.preferences.login = SMAppService.mainApp.status == .enabled }
    }
    var visible: [Entry] { History.pruned(archive.entries, now: Date().timeIntervalSince1970 * 1000).filter { HistorySearch.matches($0.text,query:search) } }
    var loginEnabled: Bool { testMode ? archive.preferences.login : SMAppService.mainApp.status == .enabled }
    func focusEntry(_ id: String?) {
        selectedEntry = id
        if let id, let button = pickButtons[id]?.button, button.window?.isVisible == true, button.window?.isKeyWindow == true { button.window?.makeFirstResponder(button) }
    }
    func moveFocus(_ offset: Int) {
        let entries = visible
        guard !entries.isEmpty else { return }
        let index = entries.firstIndex { $0.id == selectedEntry }
        focusEntry(entries[max(0, min(entries.count - 1, (index ?? (offset > 0 ? -1 : 1)) + offset))].id)
    }
    func start() {
        if !shortcuts.register(archive.preferences.shortcut) { error = "Shortcut unavailable. Choose another in Settings." }
        timer = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in Task { @MainActor in await self?.capture() } }
        pruneTimer = Timer.scheduledTimer(withTimeInterval: 60, repeats: true) { [weak self] _ in Task { @MainActor in await self?.prune() } }
    }
    func stop() { timer?.invalidate(); pruneTimer?.invalidate() }
    func commit(_ next: Archive) async throws {
        try await vault.save(next); archive = next; refreshMenu?()
    }
    func capture() async {
        guard !busy, !migrationNeeded, tracker.shouldRead(change: board.changeCount, paused: paused) else { return }
        let before = board.changeCount, payload = NativeClipboard.snapshot(board)
        guard before == board.changeCount else { return }
        busy = true; defer { busy = false }
        do {
            guard try tracker.accept(payload) else { return }
            guard Capture.hasRecordableContent(payload) else { return }
            var next = archive
            next.entries = try History.adding(payload, to: next.entries, now: Date().timeIntervalSince1970 * 1000)
            try await commit(next); error = ""
        } catch { paused = true; self.error = "History could not be saved. Recording paused; existing history is preserved." }
    }
    func prune() async {
        guard !busy, !migrationNeeded else { return }
        var next = archive; next.entries = History.pruned(next.entries, now: Date().timeIntervalSince1970 * 1000)
        guard next != archive else { return }
        busy = true; defer { busy = false }
        do { try await commit(next) } catch { paused = true; self.error = "Expired history could not be saved. Recording paused." }
    }
    func delete(_ entry: Entry) async {
        guard !busy else { return }; busy = true; defer { busy = false }
        var next = archive; next.entries.removeAll { $0.id == entry.id }
        do { try await commit(next); error = "" } catch { self.error = "Couldn’t delete this item. Try again." }
    }
    func select(_ entry: Entry) async {
        guard !busy else { return }
        guard entry.created > Date().timeIntervalSince1970 * 1000 - History.retention else { await prune(); return }
        busy = true; defer { busy = false }
        do {
            try NativeClipboard.restore(entry.payload, to: board)
            tracker.restored(change: board.changeCount, payload: entry.payload)
            dismiss?()
            let safeFixture = testMode && syntheticPasteTarget?.hasPrefix("com.cursorclipboard.synthetic-paste.") == true && previous?.bundleIdentifier == syntheticPasteTarget
            if (!testMode || safeFixture), let target = previous, !target.isTerminated, target.processIdentifier != ProcessInfo.processInfo.processIdentifier { _ = target.activate(options: .activateIgnoringOtherApps) }
            guard archive.preferences.automaticPaste, !testMode || safeFixture else { return }
            guard !simulateDeniedPermission, AXIsProcessTrusted() else {
                // Clipboard restoration succeeded; manual Command-V is available even when permission is declined.
                if !testMode { _ = AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary) }
                return
            }
            guard let target = previous, target.processIdentifier != ProcessInfo.processInfo.processIdentifier, !target.isTerminated, target.activate(options: .activateIgnoringOtherApps) else { return }
            try await Task.sleep(nanoseconds: 180_000_000)
            guard !target.isTerminated, NSWorkspace.shared.frontmostApplication?.processIdentifier == target.processIdentifier else { throw ClipError.unavailable }
            guard let down = CGEvent(keyboardEventSource: nil, virtualKey: 9, keyDown: true), let up = CGEvent(keyboardEventSource: nil, virtualKey: 9, keyDown: false) else { throw ClipError.unavailable }
            down.flags = .maskCommand; up.flags = .maskCommand
            pasteDispatchCount += 1
            down.postToPid(target.processIdentifier); up.postToPid(target.processIdentifier)
        } catch { self.error = "Paste unavailable. The item is copied; press Command-V." }
    }
    func setAutomaticPaste(_ enabled: Bool) async {
        guard !busy else { return }; busy = true; defer { busy = false }
        var next = archive; next.preferences.automaticPaste = enabled
        do { try await commit(next); error = "" } catch { self.error = "Couldn’t save paste preference." }
    }
    func saveShortcut() async {
        guard !busy, Shortcut(candidate) != nil else { return }
        let current = archive.preferences.shortcut, nextValue = candidate
        if nextValue == current && shortcuts.registered(current) { finishRecorder(); return }
        let wasRegistered = shortcuts.registered(nextValue)
        guard shortcuts.register(nextValue) else { error = "That shortcut is unavailable. Choose another."; return }
        busy = true; defer { busy = false }
        do {
            var next = archive; next.preferences.shortcut = nextValue
            try await commit(next)
            shortcuts.retainOnly(nextValue)
            error = ""; finishRecorder()
        } catch { if !wasRegistered { shortcuts.unregister(nextValue) }; self.error = "Couldn’t save. Your previous shortcut is unchanged." }
    }
    func finishRecorder() { recording = false; shortcuts.suspended = false }
    func toggleSearch() {
        finishRecorder()
        if settingsOpen { searchOpen = false; search = "" }
        focusEntry(nil); settingsOpen = false; searchOpen.toggle()
        if !searchOpen { search = "" }
    }
    func showSettings(_ open: Bool = true) {
        finishRecorder(); focusEntry(nil)
        settingsOpen = open; searchOpen = false; search = ""
    }
    func setLogin(_ enabled: Bool) async {
        guard !busy, !testMode else { return }; busy = true; defer { busy = false }
        let previous = SMAppService.mainApp.status == .enabled
        do {
            if enabled { try SMAppService.mainApp.register() } else { try await SMAppService.mainApp.unregister() }
            var next = archive; next.preferences.login = enabled
            do { try await commit(next) } catch {
                if previous { try? SMAppService.mainApp.register() } else { try? await SMAppService.mainApp.unregister() }; throw error
            }
            error = enabled && SMAppService.mainApp.status == .requiresApproval ? "Allow Cursor Clip in Login Items in System Settings." : ""
        } catch { self.error = "Couldn’t change login preference. Check System Settings → Login Items." }
    }
    func migrate() async {
        guard !busy, !testMode else { return }
        let chooser = NSOpenPanel(); chooser.title = "Choose Cursor Clip Legacy Migration.app"; chooser.allowedContentTypes = [.application]; chooser.canChooseDirectories = false
        guard chooser.runModal() == .OK, let url = chooser.url else { return }
        busy = true; defer { busy = false }
        do {
            let root = legacyRoot
            let transfer = try await Task.detached { try LegacyBridge.export(using: url, root: root) }.value
            try await activateMigration(transfer)
        } catch {
            switch error {
            case ClipError.migrationConflict, ClipError.bridgeUntrusted, ClipError.locked: self.error = error.localizedDescription
            default: self.error = "Migration could not be verified. Original files are preserved. Open and quit the Electron app, then retry with Keychain access allowed."
            }
        }
    }
    func activateMigration(_ transfer: BridgeTransfer) async throws {
        let converted = try await vault.migrate(transfer)
        let shortcutReady = shortcuts.register(converted.preferences.shortcut)
        if shortcutReady { shortcuts.retainOnly(converted.preferences.shortcut) }
        archive = converted; migrationNeeded = false
        error = "History migrated. Original encrypted data is preserved."
        if !testMode {
            do {
                if archive.preferences.login { try SMAppService.mainApp.register() } else { try await SMAppService.mainApp.unregister() }
                if SMAppService.mainApp.status == .requiresApproval { error = "History migrated. Allow Cursor Clip in Login Items in System Settings." }
            } catch { self.error = "History migrated. Check the login preference in System Settings." }
        }
        if !shortcutReady { error += " Imported shortcut unavailable; choose another in Settings." }
        refreshMenu?()
    }
    func rollbackExport() async {
        guard !busy, !testMode else { return }
        let chooser = NSOpenPanel(); chooser.title = "Choose Cursor Clip Legacy Migration.app"; chooser.allowedContentTypes = [.application]
        guard chooser.runModal() == .OK, let url = chooser.url else { return }
        busy = true; defer { busy = false }
        do {
            let snapshot = archive, root = legacyRoot
            try await Task.detached { try LegacyBridge.rollback(using: url, root: root, archive: snapshot) }.value
            error = "Encrypted recovery files saved in Cursor Clipboard/native-rollback. Original history is unchanged."
        } catch { self.error = "Recovery export failed. Native and original history are preserved." }
    }
}
