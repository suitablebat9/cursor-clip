import AppKit
import Carbon
import ClipCore

func legacyStatusImage()->NSImage? {
    guard let data=Data(base64Encoded:"iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAIElEQVQ4T2NkYGD4z0ABYBw1gGE0DBgNw4DRMBgNgwEAfAEf8JqZoQAAAABJRU5ErkJggg=="),let image=NSImage(data:data) else{return nil}
    image.size=NSSize(width:16,height:16);return image
}

final class GlobalShortcut {
    private static var nextIdentifier: UInt32 = 0
    private var references: [String: EventHotKeyRef] = [:]
    private var identifiers: [UInt32: String] = [:]
    private var handler: EventHandlerRef?
    var fired: (() -> Void)?
    var suspended = false
    init() {
        var spec = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetEventDispatcherTarget(), { _, event, context in
            guard let context, let event else { return OSStatus(eventNotHandledErr) }
            let owner = Unmanaged<GlobalShortcut>.fromOpaque(context).takeUnretainedValue()
            var identifier = EventHotKeyID()
            guard GetEventParameter(event, UInt32(kEventParamDirectObject), UInt32(typeEventHotKeyID), nil, MemoryLayout<EventHotKeyID>.size, nil, &identifier) == noErr,
                  identifier.signature == 0x43434c50, let value = owner.identifiers[identifier.id], owner.references[value] != nil else { return OSStatus(eventNotHandledErr) }
            if !owner.suspended { DispatchQueue.main.async { owner.fired?() } }
            return noErr
        }, 1, &spec, Unmanaged.passUnretained(self).toOpaque(), &handler)
    }
    func registered(_ value: String) -> Bool { references[value] != nil }
    func register(_ value: String) -> Bool {
        if registered(value) { return true }
        guard handler != nil, let chord = Shortcut(value), let code = Self.codes[chord.key] else { return false }
        var modifiers: UInt32 = 0
        for (name, flag) in [("CommandOrControl", cmdKey), ("Control", controlKey), ("Alt", optionKey), ("Shift", shiftKey)] where chord.modifiers.contains(name) { modifiers |= UInt32(flag) }
        Self.nextIdentifier &+= 1
        let id = Self.nextIdentifier
        var reference: EventHotKeyRef?
        let status = RegisterEventHotKey(code, modifiers, EventHotKeyID(signature: 0x43434c50, id: id), GetEventDispatcherTarget(), 0, &reference)
        guard status == noErr, let reference else { return false }
        references[value] = reference; identifiers[id] = value; return true
    }
    func retainOnly(_ value:String) {
        guard registered(value) else { return }
        for old in Array(references.keys) where old != value { unregister(old) }
    }
    func unregister(_ value: String) {
        if let reference = references.removeValue(forKey: value) { UnregisterEventHotKey(reference) }
        identifiers = identifiers.filter { $0.value != value }
    }
    deinit { references.values.forEach { UnregisterEventHotKey($0) }; if let handler { RemoveEventHandler(handler) } }
    static let codes: [String: UInt32] = ["A":0,"S":1,"D":2,"F":3,"H":4,"G":5,"Z":6,"X":7,"C":8,"V":9,"B":11,"Q":12,"W":13,"E":14,"R":15,"Y":16,"T":17,"1":18,"2":19,"3":20,"4":21,"6":22,"5":23,"9":25,"7":26,"8":28,"0":29,"O":31,"U":32,"I":34,"P":35,"L":37,"J":38,"K":40,"N":45,"M":46,"Space":49,"Home":115,"End":119,"PageUp":116,"PageDown":121,"Left":123,"Right":124,"Down":125,"Up":126,"F1":122,"F2":120,"F3":99,"F4":118,"F5":96,"F6":97,"F7":98,"F8":100,"F9":101,"F10":109,"F11":103,"F12":111,"F13":105,"F14":107,"F15":113,"F16":106,"F17":64,"F18":79,"F19":80,"F20":90]
}

enum NativeClipboard {
    static let formats: [(String, NSPasteboard.PasteboardType)] = [("text/plain", .string), ("text/html", .html), ("text/rtf", .rtf), ("image/png", .png), ("image/jpeg", NSPasteboard.PasteboardType("public.jpeg"))]
    static func snapshot(_ board: NSPasteboard) -> Payload {
        let items = board.pasteboardItems ?? []
        guard !Capture.excluded(items.flatMap { $0.types.map(\.rawValue) }) else { return [] }
        return items.compactMap { item in
            var p: [String: String] = [:]
            for (mime, type) in formats { if let bytes = item.data(forType: type) { p[mime] = bytes.base64EncodedString() } }
            // Some native apps publish TIFF only. Normalize to the same PNG payload as Electron.
            if p["image/png"] == nil, p["image/jpeg"] == nil, let tiff = item.data(forType: .tiff), let rep = NSBitmapImageRep(data: tiff), let png = rep.representation(using: .png, properties: [:]) { p["image/png"] = png.base64EncodedString() }
            return p.isEmpty ? nil : p
        }
    }
    static func restore(_ payload: Payload, to board: NSPasteboard) throws {
        let items = try payload.map { p -> NSPasteboardItem in
            let item = NSPasteboardItem()
            for (mime, type) in formats { if let base64 = p[mime] { guard let bytes = Data(base64Encoded: base64), item.setData(bytes, forType: type) else { throw ClipError.invalidData } } }
            return item
        }
        board.clearContents()
        guard board.writeObjects(items) else { throw ClipError.unavailable }
    }
}

final class ClipPanel: NSPanel {
    var escape: (() -> Void)?
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }
    override func cancelOperation(_ sender: Any?) { escape?() }
    override func keyDown(with event: NSEvent) { if event.keyCode == 53 { escape?() } else { super.keyDown(with: event) } }
    override func performKeyEquivalent(with event: NSEvent) -> Bool {
        if event.keyCode == 53 { escape?(); return true }
        let flags=event.modifierFlags.intersection([.command,.shift,.control,.option])
        if firstResponder is NSTextView || firstResponder is NSTextField {
            let key=event.charactersIgnoringModifiers?.lowercased() ?? ""
            let selector = flags == [.command,.shift] && key == "z" ? "redo:" : flags == [.command] ? ["z":"undo:","x":"cut:","c":"copy:","v":"paste:","a":"selectAll:"][key] : nil
            if let selector, NSApp.sendAction(NSSelectorFromString(selector),to:nil,from:self) { return true }
        }
        return super.performKeyEquivalent(with: event)
    }
}

final class ShortcutRecorder: NSView {
    var recorded: ((String) -> Void)?
    override var acceptsFirstResponder: Bool { true }
    override func viewDidMoveToWindow() { super.viewDidMoveToWindow(); if window?.isVisible == true, window?.isKeyWindow == true { window?.makeFirstResponder(self) } }
    override func performKeyEquivalent(with event: NSEvent) -> Bool {
        if event.keyCode == 53 { window?.cancelOperation(nil); return true }
        keyDown(with: event); return true
    }
    override func keyDown(with event: NSEvent) {
        if event.keyCode == 53 { window?.cancelOperation(nil); return }
        guard !event.isARepeat else { return }
        var pieces: [String] = []
        for (flag, name) in [(NSEvent.ModifierFlags.command, "CommandOrControl"), (.control,"Control"), (.option,"Alt"), (.shift,"Shift")] where event.modifierFlags.contains(flag) { pieces.append(name) }
        guard let key = GlobalShortcut.codes.first(where: { $0.value == UInt32(event.keyCode) })?.key else { return }
        pieces.append(key)
        let value = pieces.joined(separator: "+")
        if Shortcut(value) != nil { recorded?(value) } else { NSSound.beep() }
    }
}
