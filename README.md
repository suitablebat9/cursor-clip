# Cursor Clip Swift migration

This migration branch includes the native SwiftUI/AppKit 2.0.0 preview. See the [native build and recovery guide](native/README.md) and [verification limits](native/VERIFICATION.md). The implementation and test bytes match the tested local Swift snapshot; private workstation audit records are excluded.

The preserved Electron project documentation follows. Its existing release/download links refer to the original Electron distribution.

---

# Cursor Clip

Cursor Clip is a macOS utility for finding and reusing copied text and images. Press **Command + Shift + V** to open clipboard history beside your cursor.

[Download the latest release](https://github.com/suitablebat9/cursor-clip/releases/latest) · [Website](https://software.pcb-studios.com/cursor-clip/)

<img src="site/assets/app-preview.png" width="330" height="360" alt="Cursor Clip showing sample history, individual delete buttons, search and settings.">

## Features

- Keep text, rich text and image history for 30 days. Search entries by their text or type label.
- Restore an item to the clipboard or paste it back into the previous app.
- Delete individual entries or pause recording.
- Customize the opening shortcut and whether the app starts at login.
- Keep history encrypted on the Mac, without an account, cloud sync or clipboard telemetry.

## Install

The installer supports Apple Silicon Macs running macOS 13 or later. There is no Intel build.

1. Download the DMG from [GitHub Releases](https://github.com/suitablebat9/cursor-clip/releases/latest).
2. Open the DMG and drag **Cursor Clip.app** to Applications.
3. Open the app from Applications. By default, the app enables Start at login on first launch. Turn this off in Settings if preferred.
4. For automatic paste, grant Cursor Clip Accessibility permission in System Settings → Privacy & Security (named Device Control and Data Access on newer macOS versions). Without permission, selecting an item copies it so you can paste it manually.

The releases are ad-hoc signed and not Apple-notarized. macOS may block a downloaded app. Follow [Apple's instructions for opening an app from an unidentified developer](https://support.apple.com/guide/mac-help/open-a-mac-app-from-an-unknown-developer-mh40616/mac) only if you trust its source. Do not disable system-wide protections.

## Upgrade from Cursor Clipboard

Version 1.5.2 renames the app to Cursor Clip. Before installing it, quit Cursor Clipboard from the menu bar and move the old **Cursor Clipboard.app** bundle out of Applications. Install and open Cursor Clip from Applications, rather than running both versions.

Existing encrypted history and settings remain in the same Application Support folder using the same Keychain identity. Do not delete those records. macOS may ask for Keychain or Accessibility permission again; review the prompt if it appears. Confirm the Start at login setting in Cursor Clip and remove any obsolete entry for the old app in System Settings.

## Usage

- Press Command + Shift + V (or the configured shortcut) to open or close the history.
- Select an entry to reuse it. Use the trash icon beside an entry to remove it from history.
- Click the bottom-left search icon to open a search field.
- Open Settings using the bottom-right gear or the menu bar. Toggle Automatic paste, Pause recording or Start at login.
- To change the shortcut, choose Open shortcut in Settings, press a combination with Command, Control or Option, then click Save. If the new shortcut is unavailable, the previous one stays registered.
- Press Escape to return from settings or close the popup.

The app continues running in the menu bar when the popup closes. Quit from the menu bar to stop recording and close the app. The paste preference and opening shortcut are saved between launches; recording resumes after a restart.

## Privacy and limitations

History is stored in the existing `~/Library/Application Support/Cursor Clipboard` folder, encrypted with macOS-backed Electron safeStorage. The folder name and internal Keychain identity remain unchanged for compatibility with earlier releases. The app checks for expiration at startup and once a minute. Copying the same item again refreshes its 30-day lifetime. Deleting an entry removes it from active history, not from the system clipboard, backups or filesystem snapshots.

Clipboard polling runs every half second, so rapid copies may be missed. The app does not capture old clipboard contents on startup, or record while quit or paused. File-copy history is not supported.

The app skips clipboard entries marked as concealed, transient, passwords or excluded from history when the source provides those markers. Sensitive text without these markers can still be recorded. Pause recording before copying information you do not want saved.

The app uses Electron. Encryption protects stored history but does not guarantee protection against malware or a compromised Mac.

## Development

Requires Bun, an Apple Silicon Mac and Xcode Command Line Tools. See [build and release instructions](BUILD.md) for the app, DMG, download website and verification steps. Changes between published versions are listed in the [changelog](CHANGELOG.md).

See also [Cursor Keep](https://software.pcb-studios.com/cursor-keep/), a related macOS notes utility.
