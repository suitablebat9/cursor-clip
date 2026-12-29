import XCTest
@testable import ClipCore

final class SearchTests: XCTestCase {
    struct Row: Decodable { let text: String; let query: String; let locale: String; let expected: Bool }
    func testOriginalUnicodeSearchMatrix() throws {
        let fixture = URL(fileURLWithPath:#filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("search-parity.json")
        let rows = try JSONDecoder().decode([Row].self,from:Data(contentsOf:fixture))
        for row in rows {
            XCTAssertEqual(HistorySearch.matches(row.text,query:row.query,locale:Locale(identifier:row.locale)),row.expected,"\(row.locale): \(row.text.debugDescription) / \(row.query.debugDescription)")
        }
    }
    func testDefaultLocaleRetainsLiteralSearch() {
        XCTAssertFalse(HistorySearch.matches("Straße",query:"STRASSE"))
        XCTAssertFalse(HistorySearch.matches("café",query:"CAFE\u{0301}"))
        XCTAssertTrue(HistorySearch.matches("Hello WORLD",query:"WORLD"))
    }
}
