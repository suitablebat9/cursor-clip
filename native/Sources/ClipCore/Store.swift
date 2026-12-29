import Foundation
import CryptoKit
import Security
import Darwin

public final class InstanceLock {
    private let descriptor: Int32
    public init(_ path: URL) throws {
        descriptor = open(path.path, O_CREAT | O_RDWR | O_NOFOLLOW, S_IRUSR | S_IWUSR)
        guard descriptor >= 0 else { throw ClipError.unavailable }
        guard flock(descriptor, LOCK_EX | LOCK_NB) == 0 else { close(descriptor); throw ClipError.locked }
    }
    deinit { flock(descriptor, LOCK_UN); close(descriptor) }
}

public enum NativeKey {
    public static func load(create: Bool) throws -> SymmetricKey {
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "com.cursorclipboard.mac.native-v1",
            kSecAttrAccount as String: "history-key"]
        var request = query; request[kSecReturnData as String] = true
        var result: CFTypeRef?
        let status = SecItemCopyMatching(request as CFDictionary, &result)
        if status == errSecSuccess, let bytes = result as? Data, bytes.count == 32 { return SymmetricKey(data: bytes) }
        guard status == errSecItemNotFound, create else { throw ClipError.unavailable }
        let key = SymmetricKey(size: .bits256)
        var add = query
        add[kSecValueData as String] = key.withUnsafeBytes { Data($0) }
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        guard SecItemAdd(add as CFDictionary, nil) == errSecSuccess else { throw ClipError.unavailable }
        return key
    }
}

public final class EncryptedStore {
    public let root: URL
    public var file: URL { root.appendingPathComponent("archive.v1.encrypted") }
    private let key: SymmetricKey
    private let writer: (Data, URL) throws -> Void
    private let lock: InstanceLock
    public init(root: URL, key: SymmetricKey, writer: @escaping (Data, URL) throws -> Void = EncryptedStore.atomicWrite) throws {
        self.root = root; self.key = key; self.writer = writer
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        let values = try root.resourceValues(forKeys: [.isSymbolicLinkKey])
        guard values.isSymbolicLink != true else { throw ClipError.unavailable }
        try FileManager.default.setAttributes([.posixPermissions: 0o700], ofItemAtPath: root.path)
        lock = try InstanceLock(root.appendingPathComponent("writer.lock"))
    }
    public static func atomicWrite(_ bytes: Data, to file: URL) throws {
        let temporary = file.deletingLastPathComponent().appendingPathComponent(".\(UUID().uuidString).pending")
        let fd = open(temporary.path, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, S_IRUSR | S_IWUSR)
        guard fd >= 0 else { throw ClipError.unavailable }
        defer { close(fd); try? FileManager.default.removeItem(at: temporary) }
        try bytes.withUnsafeBytes { buffer in
            var offset = 0
            while offset < buffer.count {
                let count = Darwin.write(fd, buffer.baseAddress!.advanced(by: offset), buffer.count - offset)
                if count < 0 && errno == EINTR { continue }
                guard count > 0 else { throw ClipError.unavailable }; offset += count
            }
        }
        guard fsync(fd) == 0, rename(temporary.path, file.path) == 0 else { throw ClipError.unavailable }
        let directory = open(file.deletingLastPathComponent().path, O_RDONLY)
        if directory >= 0 { _ = fsync(directory); close(directory) }
    }
    public func seal(_ archive: Archive) throws -> Data {
        try archive.validate()
        let plaintext = try JSONEncoder().encode(archive)
        guard let bytes = try AES.GCM.seal(plaintext, using: key, authenticating: Data("cursor-clip/native-v1".utf8)).combined else { throw ClipError.invalidData }
        return bytes
    }
    public func decode(_ bytes: Data) throws -> Archive {
        let plaintext = try AES.GCM.open(AES.GCM.SealedBox(combined: bytes), using: key, authenticating: Data("cursor-clip/native-v1".utf8))
        let archive = try JSONDecoder().decode(Archive.self, from: plaintext); try archive.validate(); return archive
    }
    public func load() throws -> Archive {
        guard FileManager.default.fileExists(atPath: file.path) else { return Archive() }
        return try decode(Data(contentsOf: file))
    }
    public func save(_ archive: Archive) throws {
        let bytes = try seal(archive)
        guard try decode(bytes) == archive else { throw ClipError.invalidData }
        try writer(bytes, file)
    }
}

public struct LegacyEnvelope: Codable {
    public var version: Int
    public var entries: [Entry]
    public var preferences: Preferences
    public var sourceDigest: String
    public var historyPresent: Bool
    public init(version: Int = 1, entries: [Entry], preferences: Preferences, sourceDigest: String, historyPresent: Bool = true) {
        self.version = version; self.entries = entries; self.preferences = preferences; self.sourceDigest = sourceDigest; self.historyPresent = historyPresent
    }
}

public enum Migration {
    public static func activate(_ envelope: LegacyEnvelope, encryptedSource: Data, settingsSource: Data?, statusSource: Data? = nil, store: EncryptedStore, now: Double) throws -> Archive {
        guard envelope.version == 1, envelope.sourceDigest == Capture.digest(encryptedSource) else { throw ClipError.invalidData }
        guard envelope.historyPresent ? !encryptedSource.isEmpty : encryptedSource.isEmpty else { throw ClipError.invalidData }
        guard envelope.historyPresent || envelope.entries.isEmpty else { throw ClipError.invalidData }
        let current = try store.load()
        // A receipt makes an interrupted activation safely repeatable without replacing newer native records.
        if current.migrationDigest == envelope.sourceDigest { return current }
        guard current.entries.isEmpty, current.migrationDigest == nil else { throw ClipError.migrationConflict }
        let archive = Archive(entries: envelope.entries, preferences: envelope.preferences, migrationDigest: envelope.sourceDigest, importedAt: now)
        try archive.validate()
        let backup = store.root.appendingPathComponent("legacy-backup-" + envelope.sourceDigest)
        try FileManager.default.createDirectory(at: backup, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        let sourceFile = backup.appendingPathComponent("history.encrypted")
        if !envelope.historyPresent {
            try EncryptedStore.atomicWrite(Data("{\"historyPresent\":false}".utf8), to: backup.appendingPathComponent("source-manifest.json"))
        } else if FileManager.default.fileExists(atPath: sourceFile.path) {
            guard try Data(contentsOf: sourceFile) == encryptedSource else { throw ClipError.invalidData }
        } else { try EncryptedStore.atomicWrite(encryptedSource, to: sourceFile) }
        if let settingsSource { try EncryptedStore.atomicWrite(settingsSource, to: backup.appendingPathComponent("settings.json")) }
        if let statusSource { try EncryptedStore.atomicWrite(statusSource, to: backup.appendingPathComponent("status.json")) }
        // Verify the complete migration before the single atomic activation; do not prune imported metadata here.
        try store.save(archive)
        guard try store.load() == archive else { throw ClipError.invalidData }
        return archive
    }
}
