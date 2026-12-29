import Foundation

public struct Shortcut: Equatable {
    public let value: String
    public let key: String
    public let modifiers: Set<String>
    public init?(_ value: String) {
        var pieces = value.components(separatedBy: "+")
        guard let key = pieces.popLast(), key.range(of: "^(?:[A-Z0-9]|F(?:[1-9]|1[0-9]|2[0-4])|Space|Up|Down|Left|Right|Home|End|PageUp|PageDown)$", options: .regularExpression) != nil,
              !pieces.isEmpty, Set(pieces).count == pieces.count,
              pieces.allSatisfy({ ["CommandOrControl", "Control", "Alt", "Shift"].contains($0) }), pieces.contains(where: { $0 != "Shift" }) else { return nil }
        self.value = value; self.key = key; self.modifiers = Set(pieces)
    }
    public var label: String {
        value.replacingOccurrences(of: "CommandOrControl+", with: "⌘").replacingOccurrences(of: "Control+", with: "⌃").replacingOccurrences(of: "Alt+", with: "⌥").replacingOccurrences(of: "Shift+", with: "⇧")
    }
    public static func replace(current: String, next: String, registered: (String) -> Bool, register: (String) -> Bool, unregister: (String) -> Void, save: (String) throws -> Void) throws {
        guard Shortcut(next) != nil else { throw ClipError.invalidData }
        if current == next && registered(current) { return }
        let wasRegistered = registered(next)
        guard register(next) else { throw ClipError.locked }
        do { try save(next) } catch { if !wasRegistered { unregister(next) }; throw error }
        if next != current { unregister(current) }
    }
}
