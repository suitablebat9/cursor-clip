import XCTest
@testable import ClipCore
final class FixturePolicyTests: XCTestCase {
    func testProtectedRootIsNeitherFixtureNorItsAncestor() {
        let protected = "/synthetic/home/Library/Application Support"
        for root in [protected,protected+"/Cursor Clipboard",protected.uppercased()+"/NATIVE-V1","/synthetic/home","/"] { XCTAssertFalse(FixtureRootPolicy.allows(root,protectedPath:protected)) }
        XCTAssertTrue(FixtureRootPolicy.allows("/synthetic/isolated-fixture",protectedPath:protected))
        XCTAssertTrue(FixtureRootPolicy.allows(protected+" Elsewhere",protectedPath:protected))
    }
}
