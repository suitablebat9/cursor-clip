import Foundation
import AppKit
import Security
import ServiceManagement
import CryptoKit

@main struct Fixture {
    @MainActor static func main() async {
        let args = CommandLine.arguments
        guard args.count == 2, let id = Bundle.main.bundleIdentifier, id.hasPrefix("com.cursorclipboard.synthetic."), let uuid = UUID(uuidString: String(id.split(separator: ".").last!)) else { exit(2) }
        NSApplication.shared.setActivationPolicy(.prohibited)
        let output = URL(fileURLWithPath: args[1])
        let service = "com.cursorclipboard.synthetic." + uuid.uuidString
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: "disposable-fixture"]
        var results: [String: Any] = [:]
        let key = SymmetricKey(size: .bits256)
        var add = query; add[kSecValueData as String] = key.withUnsafeBytes { Data($0) }; add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        let added = SecItemAdd(add as CFDictionary, nil)
        results["keychainCreate"] = added == errSecSuccess
        if added == errSecSuccess {
            var read = query; read[kSecReturnData as String] = true; var data: CFTypeRef?
            let status = SecItemCopyMatching(read as CFDictionary, &data)
            if status == errSecSuccess, let bytes = data as? Data {
                do {
                    let message = Data("synthetic fixture".utf8)
                    let cipher = try AES.GCM.seal(message, using: key)
                    results["keychainCryptoRoundTrip"] = try AES.GCM.open(cipher, using: SymmetricKey(data: bytes)) == message
                } catch { results["keychainCryptoRoundTrip"] = false }
            } else { results["keychainCryptoRoundTrip"] = false }
            results["keychainFixtureRemoved"] = SecItemDelete(query as CFDictionary) == errSecSuccess
        }
        // The main app's identifier is never used for this system-level test.
        let registration = SMAppService.mainApp
        results["loginInitiallyUnregistered"] = registration.status == .notRegistered || registration.status == .notFound
        do {
            try registration.register()
            results["loginRegistered"] = registration.status == .enabled
            results["loginApprovalRequired"] = registration.status == .requiresApproval
            try await registration.unregister()
            results["loginFixtureRemoved"] = registration.status == .notRegistered || registration.status == .notFound
        } catch {
            results["loginRegistered"] = false
            results["loginErrorCode"] = (error as NSError).code
            try? await registration.unregister()
            results["loginFixtureRemoved"] = registration.status == .notRegistered || registration.status == .notFound
        }
        do { try JSONSerialization.data(withJSONObject: results, options: [.prettyPrinted, .sortedKeys]).write(to: output) } catch { exit(1) }
    }
}
