// swift-tools-version: 5.9
import PackageDescription

let package = Package(name: "CursorClipNative", platforms: [.macOS(.v13)], products: [
    .executable(name: "CursorClip", targets: ["CursorClip"]),
    .executable(name: "ClipSystemFixture", targets: ["ClipSystemFixture"]),
    .executable(name: "ClipPasteFixture", targets: ["ClipPasteFixture"])
], targets: [
    .target(name: "ClipCore"),
    .executableTarget(name: "CursorClip", dependencies: ["ClipCore"], resources: [.copy("BridgeTrust.json")]),
    .executableTarget(name: "ClipSystemFixture"),
    .executableTarget(name: "ClipPasteFixture"),
    .testTarget(name: "ClipCoreTests", dependencies: ["ClipCore"])
])
