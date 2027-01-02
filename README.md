# Cursor Clip

A native SwiftUI/AppKit clipboard utility for macOS. Version 2.0.0 is the primary application implementation; the old Electron/TypeScript app and renderer have been removed from the current tree. Previous implementations remain in Git history.

## Download

[Download Cursor Clip for Mac](https://github.com/cmuehlstedt/cursor-clip/releases/download/v2.0.0/Cursor-Clip-2.0.0-arm64-notarized.dmg) (Apple Silicon, macOS 13 or later). Open the DMG and drag the app into Applications. The recommended release is Developer ID-signed and Apple-notarized; macOS privacy permissions still apply. See the [release notes](https://github.com/cmuehlstedt/cursor-clip/releases/tag/v2.0.0) and [checksums](https://github.com/cmuehlstedt/cursor-clip/releases/download/v2.0.0/SHA256SUMS-notarized.txt).

The optional Legacy Migration utility remains ad-hoc signed and is not notarized. Keep the matching helper and original data backup if migrating encrypted history.

## Build and test

On macOS with Xcode command-line tools and Bun:

```sh
bun install --frozen-lockfile
bun run test
bun run typecheck
bun run build
```

The application and DMG/ZIP are built from `native/Sources`. Build metadata and distributable archives appear in `native/artifacts`; `runtime.json` identifies the temporary app-bundle path. Normal runtime contains Swift and system frameworks, with no Electron, React or Bun dependency. Preview signing is ad hoc and unnotarized; macOS13 is the deployment target, not proof of all older-OS/Intel runtime compatibility.

`bun run verify` also verifies the native distribution and marked-fixture startup boundary in a logged-in macOS session. It never runs the old Electron app. See [build and recovery](BUILD.md), [verification scope](native/VERIFICATION.md) and [native sources](native/README.md).

## Existing encrypted history

Keep the original application/data backup. Native data uses a separate versioned store. Converting old safeStorage history requires the isolated, optional [legacy migration utility](tools/legacy-migration/README.md). Its Electron dependency is installed separately and is never part of the default build or normal app runtime. Real private-data adoption has not been tested.

## Development tooling and website

Remaining TypeScript files are build, verification, compatibility or static-website tooling; none implements the application UI/runtime. React dependencies are development-only inputs to the unchanged static website builder. The deployed website and previous release assets are unchanged by this cleanup.
