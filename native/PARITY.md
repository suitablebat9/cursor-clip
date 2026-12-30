# Native application and compatibility

Swift is the primary Cursor Clip implementation. The cleanup removes the old app/renderer, not the versioned native data model, menus, shortcuts, history, search, fixture-entry protection or CDHash verification of the optional migration utility.

Native unit tests preserve history boundaries, Unicode search and persistence checks. The isolated compatibility bridge preserves legacy safeStorage import/recovery without shipping an Electron application runtime. Historical implementations and release assets remain available through Git history and existing releases. See [verification limits](VERIFICATION.md).
