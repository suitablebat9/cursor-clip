# Cursor Clip native source

`Sources/CursorClip` contains the SwiftUI/AppKit application; `Sources/ClipCore` contains history, search, shortcuts and encrypted storage. `Tests/ClipCoreTests` holds native unit/fixture-policy tests; the frozen Unicode corpus is `../search-parity.json`.

Use the root [build guide](../BUILD.md). Default app build and packaging require no Electron installation. The only remaining Electron code is the separate optional [legacy encrypted-data utility](../tools/legacy-migration/README.md), not an application implementation.

The application identity and icon remain preserved. Native history is separate under the original Cursor Clipboard support directory's `native-v1` store. Normal adoption and real permission prompts were not tested. The [verification report](VERIFICATION.md) distinguishes current checks from earlier mixed-runtime comparisons.
