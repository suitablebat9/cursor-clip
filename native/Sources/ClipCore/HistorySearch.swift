import Foundation

public enum HistorySearch {
    public static func matches(_ text: String, query: String, locale: Locale = .current) -> Bool {
        if query.isEmpty { return true }
        let lowered = text.lowercased(with:locale) as NSString
        return lowered.range(of:query.lowercased(with:locale),options:.literal).location != NSNotFound
    }
}
