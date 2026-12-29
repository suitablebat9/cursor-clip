import SwiftUI
import AppKit
import ClipCore

enum Palette {
    static let canvas = Color(red: 23/255, green: 25/255, blue: 31/255)
    static let raised = Color(red: 34/255, green: 37/255, blue: 46/255)
    static let hover = Color(red: 37/255, green: 42/255, blue: 53/255)
    static let text = Color(red: 242/255, green: 243/255, blue: 245/255)
    static let muted = Color(red: 168/255, green: 173/255, blue: 187/255)
    static let accent = Color(red: 183/255, green: 197/255, blue: 1)
}

struct UtilityIcon: Shape {
    enum Kind { case search, trash, settings }
    var kind: Kind
    func path(in rect: CGRect) -> Path {
        var path = Path()
        func line(_ points: [CGPoint], close: Bool = false) {
            guard let first = points.first else { return }; path.move(to: first)
            for p in points.dropFirst() { path.addLine(to: p) }; if close { path.closeSubpath() }
        }
        switch kind {
        case .search:
            path.addEllipse(in: CGRect(x: 3, y: 3, width: 16, height: 16)); line([CGPoint(x: 16.65,y: 16.65),CGPoint(x: 21,y: 21)])
        case .trash:
            line([CGPoint(x: 3,y: 6),CGPoint(x: 21,y: 6)])
            line([CGPoint(x: 19,y: 6),CGPoint(x: 18,y: 20),CGPoint(x: 6,y: 20),CGPoint(x: 5,y: 6)])
            line([CGPoint(x: 9,y: 6),CGPoint(x: 9,y: 3),CGPoint(x: 15,y: 3),CGPoint(x: 15,y: 6)])
            line([CGPoint(x: 10,y: 10),CGPoint(x: 10,y: 17)]); line([CGPoint(x: 14,y: 10),CGPoint(x: 14,y: 17)])
        case .settings:
            line([CGPoint(x: 9,y: 3),CGPoint(x: 15,y: 3),CGPoint(x: 16,y: 7),CGPoint(x: 20,y: 8),CGPoint(x: 20,y: 16),CGPoint(x: 16,y: 17),CGPoint(x: 15,y: 21),CGPoint(x: 9,y: 21),CGPoint(x: 8,y: 17),CGPoint(x: 4,y: 16),CGPoint(x: 4,y: 8),CGPoint(x: 8,y: 7)], close: true)
            path.addEllipse(in: CGRect(x: 9,y: 9,width: 6,height: 6))
        }
        return path.applying(CGAffineTransform(scaleX: rect.width / 24, y: rect.height / 24))
    }
}

struct SearchFieldIcon: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.addEllipse(in:CGRect(x:2.75,y:1.75,width:11.5,height:11.5))
        path.move(to:CGPoint(x:12.73,y:11.98)); path.addLine(to:CGPoint(x:16.27,y:15.52))
        return path
    }
}

struct QuietButton: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        HoverBody(configuration: configuration)
    }
    private struct HoverBody: View {
        let configuration: ButtonStyle.Configuration
        @State private var hovered = false
        var body: some View {
            configuration.label.background(configuration.isPressed || hovered ? Palette.hover : Color.clear).cornerRadius(5).onHover { hovered = $0 }
        }
    }
}

struct EmptyClipboardMark: View {
    var body: some View {
        ZStack(alignment:.top) {
            RoundedRectangle(cornerRadius:4).strokeBorder(lineWidth:1.5).frame(width:24,height:29)
            RoundedRectangle(cornerRadius:2).fill(Palette.canvas).frame(width:10,height:5).overlay(RoundedRectangle(cornerRadius:2).strokeBorder(lineWidth:1.5)).offset(x:-0.5,y:-2.5)
            VStack(spacing:4) { Rectangle().frame(width:11,height:1.5); Rectangle().frame(width:11,height:1.5) }.offset(y:10.5)
        }.frame(width:24,height:29).foregroundColor(Palette.muted.opacity(0.65))
    }
}

struct SettingCheckbox: View {
    let label: String
    @Binding var value: Bool
    var body: some View { HStack { Text(label).foregroundColor(Palette.muted); Spacer(); Toggle(label,isOn:$value).labelsHidden().toggleStyle(ReferenceCheckbox()) }.font(.system(size:12)).frame(minHeight:28).padding(.bottom,9) }
}

struct ReferenceCheckbox: ToggleStyle {
    func makeBody(configuration:Configuration)->some View {
        Button { configuration.isOn.toggle() } label: { ZStack { RoundedRectangle(cornerRadius:2).fill(configuration.isOn ? Palette.accent:Color.clear); if configuration.isOn { Path { p in p.move(to:CGPoint(x:3,y:8)); p.addLine(to:CGPoint(x:6.5,y:11.5)); p.addLine(to:CGPoint(x:13,y:4.5)) }.stroke(Color(red:52/255,green:54/255,blue:61/255),style:StrokeStyle(lineWidth:2.2,lineCap:.square,lineJoin:.miter)) } else { RoundedRectangle(cornerRadius:2).strokeBorder(Color(red:133/255,green:133/255,blue:135/255),lineWidth:1) } }.frame(width:16,height:16).contentShape(Rectangle()) }.buttonStyle(.plain).accessibilityRepresentation { Toggle(isOn:configuration.$isOn) { configuration.label }.toggleStyle(.checkbox) }
    }
}

struct SettingControl: ButtonStyle {
    var fill: Color = Palette.raised
    func makeBody(configuration:Configuration) -> some View { configuration.label.font(.system(size:13)).frame(maxWidth:.infinity,alignment:.leading).padding(8).background(fill).cornerRadius(6).overlay(RoundedRectangle(cornerRadius:6).strokeBorder(Color(red:66/255,green:70/255,blue:81/255),lineWidth:1)).opacity(configuration.isPressed ? 0.8:1) }
}

struct RecorderControl: ButtonStyle {
    func makeBody(configuration:Configuration) -> some View { configuration.label.font(.system(size:13)).padding(.vertical,8).padding(.horizontal,11).background(Palette.raised).cornerRadius(6).overlay(RoundedRectangle(cornerRadius:6).strokeBorder(Color(red:66/255,green:70/255,blue:81/255),lineWidth:1)).opacity(configuration.isPressed ? 0.8:1) }
}

struct ClipRow: View {
    let entry: Entry
    @ObservedObject var model: AppModel
    @State private var hovered = false
    @State private var trashHovered = false
    var body: some View {
        HStack(spacing: 3) {
            PickControl(entry: entry, model: model).frame(minHeight: 42)
            Button { Task { await model.delete(entry) } } label: {
                UtilityIcon(kind: .trash).stroke(style: StrokeStyle(lineWidth: 1.1, lineCap: .round, lineJoin: .round)).frame(width: 16, height: 16).foregroundColor(trashHovered ? Color(red: 1, green: 184/255, blue: 198/255) : Palette.muted).frame(width: 28, height: 30).background(trashHovered ? Color(red: 91/255, green: 42/255, blue: 52/255) : Color.clear).cornerRadius(4)
            }.accessibilityLabel("Delete " + String(entry.text.prefix(40))).help("Delete item")
                .onHover { trashHovered = $0 }
        }.padding(.trailing, 4).padding(.bottom,1).background(hovered || model.selectedEntry == entry.id ? Palette.hover : Color.clear).cornerRadius(5)
            .overlay { RowBottomBorder().fill(Color.white.opacity(10/255)).allowsHitTesting(false) }
            .onHover { hovered = $0 }.disabled(model.busy)
    }
}

struct PickLabel: View {
    let entry: Entry
    var body: some View {
        HStack(spacing: 9) {
            if let image = entry.image, let comma = image.firstIndex(of: ","), let bytes = Data(base64Encoded: String(image[image.index(after: comma)...])), let nsImage = NSImage(data: bytes) {
                Image(nsImage: nsImage).resizable().scaledToFit().frame(width: 44, height: 38).background(Palette.raised).cornerRadius(3)
            }
            ReferencePreview(text:entry.text).frame(maxWidth:.infinity,alignment:.leading)
        }.foregroundColor(Palette.text).padding(.vertical, 11).padding(.horizontal, 7)
    }
}

final class WeakPickButton {
    weak var button: PickButton?
    init(_ button: PickButton) { self.button = button }
}

final class PassiveLabel: NSHostingView<PickLabel> {
    override func hitTest(_ point: NSPoint) -> NSView? { nil }
}

final class PickButton: NSButton {
    weak var model: AppModel?
    var entryID = ""
    var label: PassiveLabel?
    override var acceptsFirstResponder: Bool { true }
    override func becomeFirstResponder() -> Bool {
        let result = super.becomeFirstResponder(); needsDisplay = true
        if result { model?.selectedEntry = entryID }; return result
    }
    override func resignFirstResponder() -> Bool { needsDisplay = true; let result=super.resignFirstResponder();if result && model?.selectedEntry == entryID { model?.selectedEntry=nil };return result }
    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        if model?.selectedEntry == entryID, window?.isVisible == true, window?.isKeyWindow == true { window?.makeFirstResponder(self) }
    }
    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        if window?.firstResponder === self {
            NSColor(red: 183/255, green: 197/255, blue: 1, alpha: 1).setStroke()
            let outline = NSBezierPath(roundedRect: bounds.insetBy(dx: 1,dy: 1), xRadius: 5,yRadius: 5); outline.lineWidth = 2; outline.stroke()
        }
    }
    override func keyDown(with event: NSEvent) {
        switch event.keyCode {
        case 125: model?.moveFocus(1)
        case 126: model?.moveFocus(-1)
        case 36, 49: performClick(nil)
        case 53: model?.dismiss?()
        default: super.keyDown(with: event)
        }
    }
}

struct PickControl: NSViewRepresentable {
    let entry: Entry
    let model: AppModel
    func makeCoordinator() -> Coordinator { Coordinator(entry: entry, model: model) }
    func makeNSView(context: Context) -> PickButton {
        let button = PickButton(); button.model = model; button.entryID = entry.id
        button.title = ""; button.isBordered = false; button.focusRingType = .none
        button.target = context.coordinator; button.action = #selector(Coordinator.pick)
        button.setAccessibilityLabel(PreviewLayout.preview(entry.text))
        let label = PassiveLabel(rootView: PickLabel(entry: entry)); label.translatesAutoresizingMaskIntoConstraints = false
        label.setAccessibilityElement(false); button.addSubview(label); button.label = label
        NSLayoutConstraint.activate([label.leadingAnchor.constraint(equalTo: button.leadingAnchor),label.trailingAnchor.constraint(equalTo: button.trailingAnchor),label.topAnchor.constraint(equalTo: button.topAnchor),label.bottomAnchor.constraint(equalTo: button.bottomAnchor)])
        model.pickButtons[entry.id] = WeakPickButton(button)
        return button
    }
    func updateNSView(_ button: PickButton, context: Context) {
        button.isEnabled = !model.busy
        button.toolTip = model.archive.preferences.automaticPaste && !model.simulateDeniedPermission && AXIsProcessTrusted() ? "Paste item" : "Copy item"
        button.label?.rootView = PickLabel(entry: entry)
    }
    func sizeThatFits(_ proposal: ProposedViewSize, nsView: PickButton, context: Context) -> CGSize? {
        let width = proposal.width ?? 270
        let lines=PreviewLayout.lines(entry.text,width:max(1,width-14-(entry.image == nil ? 0:53)))
        return CGSize(width:width,height:max(entry.image == nil ? 42:60,CGFloat(lines.count)*18+22))
    }
    final class Coordinator: NSObject {
        let entry: Entry; let model: AppModel
        init(entry: Entry, model: AppModel) { self.entry = entry; self.model = model }
        @objc func pick() { Task { await model.select(entry) } }
    }
}

struct RecorderView: NSViewRepresentable {
    var onRecord: (String) -> Void
    func makeNSView(context: Context) -> ShortcutRecorder { let view = ShortcutRecorder(); view.recorded = onRecord; return view }
    func updateNSView(_ nsView: ShortcutRecorder, context: Context) { nsView.recorded = onRecord }
}

final class FocusedSearchField: NSTextField {
    var focusChanged: ((Bool) -> Void)?
    override func viewDidMoveToWindow() { super.viewDidMoveToWindow(); if window?.isVisible == true, window?.isKeyWindow == true { window?.makeFirstResponder(self) } }
    override func becomeFirstResponder() -> Bool {
        let accepted = super.becomeFirstResponder()
        if accepted { DispatchQueue.main.async { [weak self] in
            if let editor=self?.currentEditor() as? NSTextView { editor.insertionPointColor=NSColor(Palette.text) }
            self?.focusChanged?(true)
        } }
        return accepted
    }
}

struct SearchInput: NSViewRepresentable {
    @Binding var text: String
    @Binding var focused: Bool
    var down: () -> Void
    var submit: () -> Void
    func makeCoordinator() -> Coordinator { Coordinator(self) }
    func makeNSView(context: Context) -> FocusedSearchField {
        let field = FocusedSearchField()
        field.isBordered = false; field.drawsBackground = false; field.focusRingType = .none
        field.font = .systemFont(ofSize: 13); field.textColor = NSColor(red: 242/255, green: 243/255, blue: 245/255, alpha: 1)
        field.setAccessibilityLabel("Search clipboard history"); field.delegate = context.coordinator
        field.focusChanged = { context.coordinator.parent.focused = $0 }
        return field
    }
    func updateNSView(_ field: FocusedSearchField, context: Context) {
        context.coordinator.parent = self
        if field.stringValue != text { field.stringValue = text }
        if focused && field.currentEditor() == nil && field.window?.isKeyWindow == true { field.window?.makeFirstResponder(field) }
    }
    final class Coordinator: NSObject, NSTextFieldDelegate {
        var parent: SearchInput
        init(_ parent: SearchInput) { self.parent = parent }
        func controlTextDidChange(_ notification: Notification) {
            if let field = notification.object as? NSTextField { parent.text = field.stringValue }
        }
        func controlTextDidBeginEditing(_ notification: Notification) { parent.focused = true }
        func controlTextDidEndEditing(_ notification: Notification) { parent.focused = false }
        func control(_ control: NSControl, textView: NSTextView, doCommandBy selector: Selector) -> Bool {
            if selector == #selector(NSResponder.moveDown(_:)) {
                control.window?.makeFirstResponder(nil)
                DispatchQueue.main.async { self.parent.down() }
                return true
            }
            if selector == #selector(NSResponder.insertNewline(_:)) { parent.submit(); return true }
            return false
        }
    }
}

struct PopupView: View {
    @ObservedObject var model: AppModel
    @State private var searchFocused = false
    var body: some View {
        VStack(spacing: 0) {
            if model.searchOpen && !model.settingsOpen && !model.recording && !model.migrationNeeded {
                HStack(spacing: 7) {
                    SearchFieldIcon().stroke(lineWidth:1.5).foregroundColor(Palette.muted).frame(width:17,height:18).accessibilityHidden(true)
                    SearchInput(text: $model.search, focused: $searchFocused, down: { searchFocused = false; model.focusEntry(model.visible.first?.id) }, submit: { if let first = model.visible.first { Task { await model.select(first) } } }).frame(height: 18)
                    if !model.search.isEmpty {
                        Button { model.search = ""; searchFocused = true } label: {
                            Path { path in
                                path.move(to:CGPoint(x:1,y:1)); path.addLine(to:CGPoint(x:7,y:7))
                                path.move(to:CGPoint(x:7,y:1)); path.addLine(to:CGPoint(x:1,y:7))
                            }.stroke(style:StrokeStyle(lineWidth:2.2,lineCap:.square)).frame(width:8,height:8).frame(width:16,height:18)
                        }.buttonStyle(.plain).accessibilityLabel("Clear search").padding(.trailing,2)
                    }
                }.padding(9).background(Palette.raised).cornerRadius(6).overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(searchFocused ? Palette.accent : Color(red:66/255,green:70/255,blue:81/255), lineWidth: 1)).overlay {
                    if searchFocused { RoundedRectangle(cornerRadius:7).strokeBorder(Palette.accent.opacity(0.145),lineWidth:1).padding(-1).allowsHitTesting(false) }
                }.padding(.horizontal, 11).padding(.top, 11).padding(.bottom, 6)
            }
            if !model.error.isEmpty && !model.recording {
                Text(model.error).font(.system(size: 11)).lineSpacing(3).foregroundColor(Palette.muted).frame(maxWidth: .infinity,minHeight:16, alignment: .leading).padding(.horizontal, 12).padding(.vertical, 5).padding(.bottom,6).accessibilityAddTraits(.updatesFrequently)
            }
            if model.paused && model.error.isEmpty && !model.recording {
                Text("Recording paused.").font(.system(size: 11)).foregroundColor(Palette.muted).frame(maxWidth: .infinity,minHeight:16, alignment: .leading).padding(.horizontal, 12).padding(.vertical, 5).padding(.bottom,6)
            }
            if model.migrationNeeded {
                VStack(alignment: .leading, spacing: 12) {
                    Text("Migrate existing history").font(.system(size: 14, weight: .medium))
                    Text("Quit the Electron app, then choose the matching legacy migration utility. Original encrypted files stay unchanged.").font(.system(size: 12)).foregroundColor(Palette.muted)
                    Button(model.busy ? "Migrating…" : "Choose migration utility…") { Task { await model.migrate() } }.buttonStyle(.bordered).disabled(model.busy)
                }.padding(18).frame(maxHeight: .infinity)
            } else if model.recording {
                VStack(alignment: .leading, spacing: 12) {
                    Text("Keyboard shortcut").font(.system(size: 14, weight: .bold))
                    Text("Hold Command, Control or Option and press a key.").foregroundColor(Palette.muted).font(.system(size: 12)).lineSpacing(3).frame(minHeight:18,alignment:.leading)
                    ZStack {
                        RoundedRectangle(cornerRadius: 6).fill(Palette.raised)
                        Text(Shortcut(model.candidate)?.label ?? "Press a shortcut").font(.system(size: 24)).foregroundColor(Palette.accent)
                        RecorderView { model.candidate = $0 }.accessibilityLabel("Record keyboard shortcut")
                    }.frame(height: 64).overlay(RoundedRectangle(cornerRadius:6).strokeBorder(Color(red:66/255,green:70/255,blue:81/255),lineWidth:1))
                    if !model.error.isEmpty { Text(model.error).font(.system(size:12)).foregroundColor(Palette.muted).lineSpacing(3) }
                    Spacer()
                    HStack {
                        Button("Cancel") { model.finishRecorder() }
                        Button("Default") { model.candidate = "CommandOrControl+Shift+V" }
                        Spacer()
                        Button("Save") { Task { await model.saveShortcut() } }.foregroundColor(Palette.accent)
                    }.buttonStyle(RecorderControl())
                }.padding(18).disabled(model.busy)
            } else if model.settingsOpen {
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        SettingCheckbox(label:"Automatic paste",value:Binding(get: { model.archive.preferences.automaticPaste }, set: { v in Task { await model.setAutomaticPaste(v) } }))
                        SettingCheckbox(label:"Pause recording",value:$model.paused)
                        SettingCheckbox(label:"Start at login",value:Binding(get: { model.loginEnabled }, set: { v in Task { await model.setLogin(v) } }))
                        Text("Open shortcut").font(.system(size: 12)).foregroundColor(Palette.muted).padding(.top,9).padding(.bottom,9)
                        Button(Shortcut(model.archive.preferences.shortcut)?.label ?? model.archive.preferences.shortcut) { model.candidate = model.archive.preferences.shortcut; model.recording = true; model.shortcuts.suspended = true }.buttonStyle(SettingControl()).accessibilityLabel("Change open shortcut")
                        Button(AXIsProcessTrusted() ? "Paste permission ✓" : "Paste permission…") {
                            if !model.testMode { _ = AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary); if let url = URL(string:"x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility") { NSWorkspace.shared.open(url) } }
                        }.buttonStyle(SettingControl(fill:.clear)).foregroundColor(Palette.muted).padding(.top,16)
                    }.font(.system(size: 12)).padding(16)
                }.disabled(model.busy)
            } else {
                if model.visible.isEmpty {
                    EmptyClipboardMark().frame(maxWidth: .infinity, maxHeight: .infinity).padding(.top,6).accessibilityLabel(model.search.isEmpty ? "Nothing copied yet" : "No matching items")
                } else {
                    ScrollViewReader { proxy in
                        ScrollView { LazyVStack(spacing: 0) { ForEach(model.visible) { ClipRow(entry: $0, model: model).id($0.id) } }.padding(.horizontal, 6).padding(.top, 6) }.accessibilityLabel("Clipboard history")
                            .onChange(of: model.selectedEntry) { id in if let id { proxy.scrollTo(id) } }
                    }
                }
            }
            HStack(spacing: 0) {
                Button {
                    model.toggleSearch()
                    if model.searchOpen { searchFocused = true } else { model.search = "" }
                } label: { UtilityIcon(kind: .search).stroke(style: StrokeStyle(lineWidth: 1.1, lineCap: .round, lineJoin: .round)).frame(width: 16, height: 16).foregroundColor(model.searchOpen ? Palette.text:Palette.muted).frame(width: 28, height: 28).background(model.searchOpen ? Color.white.opacity(0.07):.clear).cornerRadius(5) }.help("Search history").accessibilityLabel("Search history")
                Spacer()
                Button { model.showSettings(!model.settingsOpen) } label: { UtilityIcon(kind: .settings).stroke(style: StrokeStyle(lineWidth: 1.1, lineCap: .round, lineJoin: .round)).frame(width: 16, height: 16).foregroundColor(model.settingsOpen ? Palette.text:Palette.muted).frame(width: 28, height: 28).background(model.settingsOpen ? Color.white.opacity(0.07):.clear).cornerRadius(5) }.help("Settings").accessibilityLabel("Settings")
            }.font(.system(size: 14)).foregroundColor(Palette.muted).padding(.horizontal, 7).padding(.bottom, 3).frame(height: 35)
        }.padding(1).foregroundColor(Palette.text).background(Palette.canvas).accentColor(Palette.accent).buttonStyle(QuietButton()).preferredColorScheme(.dark)
            .clipShape(RoundedRectangle(cornerRadius: 12)).overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color.white.opacity(0.08),lineWidth:1))
            .onExitCommand { if model.recording { model.finishRecorder() } else if model.settingsOpen { model.settingsOpen = false } else { model.dismiss?() } }
            .onMoveCommand { direction in
                guard !model.settingsOpen, !model.recording else { return }
                let entries = model.visible
                guard !entries.isEmpty else { return }
                if direction == .down { searchFocused = false; model.moveFocus(1) }
                if direction == .up { searchFocused = false; model.moveFocus(-1) }
            }
    }
}
