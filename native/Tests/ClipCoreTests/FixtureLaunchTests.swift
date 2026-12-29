import XCTest
@testable import ClipCore

final class FixtureLaunchTests:XCTestCase {
    let id=FixtureLaunchPolicy.identifierPrefix+"2c478094-8471-43ad-8f21-8e924e1a88df"
    let library="/Users/synthetic/Library"
    func testUnmarkedDistributionKeepsNormalEntry() {
        XCTAssertTrue(FixtureLaunchPolicy.allows(arguments:["CursorClip"],identifier:"com.cursorclipboard.mac",marked:false,homeLibrary:library))
    }
    func testMarkedEntryRequiresIdentityRootBoardAndTestFlag() {
        let valid=["CursorClip","--fixture","--root","/private/tmp/clip-synthetic-valid","--pasteboard","clip.synthetic.valid"]
        XCTAssertTrue(FixtureLaunchPolicy.allows(arguments:valid,identifier:id,marked:true,homeLibrary:library))
        XCTAssertFalse(FixtureLaunchPolicy.allows(arguments:["CursorClip"],identifier:id,marked:true,homeLibrary:library))
        XCTAssertFalse(FixtureLaunchPolicy.allows(arguments:valid,identifier:id,marked:false,homeLibrary:library))
        XCTAssertFalse(FixtureLaunchPolicy.allows(arguments:valid,identifier:"com.cursorclipboard.mac",marked:true,homeLibrary:library))
        for root in ["/", "/Users/synthetic/Library", "/Users/synthetic/library/Application Support", "/Users/synthetic"] {
            var args=valid;args[3]=root
            XCTAssertFalse(FixtureLaunchPolicy.allows(arguments:args,identifier:id,marked:true,homeLibrary:library))
        }
        var board=valid;board[5]="NSGeneralPboard"
        XCTAssertFalse(FixtureLaunchPolicy.allows(arguments:board,identifier:id,marked:true,homeLibrary:library))
    }
}
