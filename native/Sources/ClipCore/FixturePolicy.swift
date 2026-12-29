import Foundation
public enum FixtureRootPolicy {
    public static func allows(_ root: String, protectedPath: String) -> Bool {
        let candidate = root.precomposedStringWithCanonicalMapping.lowercased()
        let protected = protectedPath.precomposedStringWithCanonicalMapping.lowercased()
        return !candidate.isEmpty && candidate != "/" && candidate != protected && !candidate.hasPrefix(protected + "/") && !protected.hasPrefix(candidate + "/")
    }
}

public enum FixtureLaunchPolicy {
    public static let identifierPrefix = "com.cursorclipboard.native-fixture."
    public static func allows(arguments: [String], identifier: String?, marked: Bool, homeLibrary: String) -> Bool {
        let fixtureIdentity = identifier?.hasPrefix(identifierPrefix) == true
        if !marked && !fixtureIdentity { return true }
        guard marked, fixtureIdentity,
              let suffix = identifier?.dropFirst(identifierPrefix.count), UUID(uuidString:String(suffix)) != nil,
              arguments.contains("--fixture") || arguments.contains("--self-test") else { return false }
        func value(_ flag: String) -> String? {
            guard let index=arguments.firstIndex(of:flag), index+1<arguments.count else{return nil}
            return arguments[index+1]
        }
        guard let path=value("--root"), path.hasPrefix("/"),
              let board=value("--pasteboard"), board.hasPrefix("clip.synthetic.") else{return false}
        let url=URL(fileURLWithPath:path).standardizedFileURL
        guard FixtureRootPolicy.allows(url.path,protectedPath:homeLibrary) else{return false}
        return FixtureRootPolicy.allows(url.resolvingSymlinksInPath().path,protectedPath:homeLibrary)
    }
}
