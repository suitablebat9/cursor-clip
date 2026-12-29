import AppKit
import ClipCore
import Security

enum LegacyBridge {
    static func verifiedExecutable(_ bundleURL: URL) throws -> URL {
        guard let bundle = Bundle(url: bundleURL), bundle.bundleIdentifier == "com.cursorclipboard.mac.migration", let executable = bundle.executableURL,
              let trustURL = Bundle.module.url(forResource: "BridgeTrust", withExtension: "json"),
              let trust = try JSONSerialization.jsonObject(with: Data(contentsOf: trustURL)) as? [String: String], let cdhash = trust["cdhash"], cdhash.range(of: "^[a-fA-F0-9]{40}$", options: .regularExpression) != nil else { throw ClipError.bridgeUntrusted }
        var code: SecStaticCode?, requirement: SecRequirement?
        guard SecStaticCodeCreateWithPath(bundleURL as CFURL, [], &code) == errSecSuccess,
              SecRequirementCreateWithString("cdhash H\"\(cdhash)\"" as CFString, [], &requirement) == errSecSuccess,
              let code, SecStaticCodeCheckValidity(code, SecCSFlags(rawValue: kSecCSCheckAllArchitectures | kSecCSStrictValidate | kSecCSCheckNestedCode), requirement) == errSecSuccess else { throw ClipError.bridgeUntrusted }
        return executable
    }
    static func run(using url: URL, root: URL, mode: String, input: Data? = nil, synthetic: Bool = false) throws -> Data {
        guard synthetic || !NSWorkspace.shared.runningApplications.contains(where: { $0.bundleIdentifier == "com.cursorclipboard.mac" && $0.processIdentifier != ProcessInfo.processInfo.processIdentifier }) else { throw ClipError.locked }
        let executable = try verifiedExecutable(url)
        let process = Process(), output = Pipe(), incoming = Pipe()
        process.executableURL = executable; process.arguments = ["--bridge-mode", mode, "--store", root.path]
        if synthetic { process.arguments?.append("--use-mock-keychain") }
        process.standardOutput = output; process.standardError = FileHandle.nullDevice
        process.standardInput = incoming
        try process.run()
        // The helper and native app exchange plaintext only through anonymous pipes.
        let writer = DispatchQueue(label: "clip.bridge.input")
        writer.async { if let input { try? incoming.fileHandleForWriting.write(contentsOf: input) }; try? incoming.fileHandleForWriting.close() }
        let watchdog = DispatchWorkItem { if process.isRunning { process.terminate() } }
        DispatchQueue.global().asyncAfter(deadline: .now() + 120, execute: watchdog)
        let bytes = output.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit(); watchdog.cancel()
        guard process.terminationStatus == 0, !bytes.isEmpty else { throw ClipError.invalidData }
        return bytes
    }
    static func export(using url: URL, root: URL) throws -> BridgeTransfer {
        try JSONDecoder().decode(BridgeTransfer.self, from: run(using: url, root: root, mode: "export"))
    }
    static func rollback(using url: URL, root: URL, archive: Archive) throws {
        let output = try run(using: url, root: root, mode: "rollback", input: JSONEncoder().encode(archive))
        struct Recovery: Decodable { var encryptedSource: String; var settingsSource: String }
        let recovery = try JSONDecoder().decode(Recovery.self, from: output)
        guard let bytes = Data(base64Encoded: recovery.encryptedSource), let settings = Data(base64Encoded: recovery.settingsSource) else { throw ClipError.invalidData }
        let directory = root.appendingPathComponent("native-rollback").appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        try EncryptedStore.atomicWrite(bytes, to: directory.appendingPathComponent("history.encrypted"))
        try EncryptedStore.atomicWrite(settings, to: directory.appendingPathComponent("settings.json"))
    }
}
