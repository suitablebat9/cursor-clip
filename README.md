# Cursor Clipboard

A small clipboard history app for macOS. Press **Command Shift V** (the default shortcut) to bring copied text and images back beside your cursor.

[Download the latest DMG](https://github.com/suitablebat9/cursor-clipboard/releases/latest) · [Website](https://software.pcb-studios.com/clipboard/)

## Features

- Text, rich text and image history saved locally for 30 days.
- Cursor-adjacent popup with search and individual trash buttons.
- Bottom-right settings gear for automatic paste, opening shortcut, recording and launch at login.
- Menu bar operation, launch at login, and pause recording.
- Encrypted history using macOS-backed Electron safeStorage. No application telemetry, account, cloud sync, or runtime network service.

## Install

The current DMG supports **Apple Silicon Macs running macOS 13 or later**. An Intel build is not included.

1. Download and open the DMG from GitHub Releases.
2. Drag **Cursor Clipboard.app** to **Applications**.
3. Open the app from Applications.
4. To paste automatically, grant the app Accessibility access in System Settings → Privacy & Security. On newer macOS versions this is named Device Control and Data Access.

This initial release is locally ad-hoc signed and **not Apple-notarized**. macOS may block the downloaded app. Follow [Apple's guidance for opening a Mac app from an unidentified developer](https://support.apple.com/guide/mac-help/open-a-mac-app-from-an-unidentified-developer-mh40616/mac) only if you trust this source. Do not disable system-wide protections. Without Accessibility permission, selection copies the item and you can paste it yourself.

Use the bottom-left search icon to show the search field. The bottom-right gear opens settings. Click the opening shortcut, press your preferred combination, then Save. Unavailable shortcuts leave the previous binding intact. Automatic paste and shortcut choices survive restarts. Escape returns from settings or closes the popup.

## Privacy and limitations

History is stored in the app's Application Support folder, encrypted with macOS-backed safeStorage. Deleting an entry removes it from active history, not from the system clipboard, backups, or filesystem snapshots. Duplicate copies refresh the same content's 30-day lifetime. Expired entries are pruned at startup and every minute while running.

Clipboard polling runs every half second, so content replaced faster than that can be missed. Copies made while the app is quit or paused are not collected. File-copy history is not supported. Clipboard formats marked concealed, transient, password, or excluded from history are skipped when the source supplies those markers; unmarked sensitive text can still be saved. Pause recording before copying information you do not want retained.

The runtime is Electron; this is not a Swift/AppKit-only application. Encryption protects saved history; it is not a guarantee against a compromised Mac or malware running with your permissions.

## Build

Requires Bun and an Apple Silicon Mac with Xcode Command Line Tools.

```sh
bun install --frozen-lockfile
bun node_modules/electron/install.js
bun run typecheck
bun test
bun run build
bun run dmg
```

The application and DMG are written to `dist/`. The package command locally signs the app. Public notarized distribution requires your own Apple Developer ID and notarization setup, which this repository does not provide.

Build the static download website with `bun run site:build`. Its output in `site/dist` can be uploaded to Cloudflare Pages. The DMG download points to GitHub Releases, so the large binary is not uploaded as a Pages asset.

## Release checks

Unit tests cover expiration, deletion, duplicate lifetime, storage write ordering, screen positioning, palette contrast, and paste preference persistence. Native integration checks exercised text and image capture, encrypted history reload, copy-only behavior and the popup/menu paste toggles. Automatic paste was observed in TextEdit. A physical global-shortcut roundtrip is not independently automated by this repository's tests.

The website's canonical URL is `https://software.pcb-studios.com/clipboard/`. Its output is still built at `site/dist` for the original Pages project. Assets use relative paths so the same build serves both the old hostname root and a reverse proxy that strips the `/clipboard/` prefix. Redirect `/clipboard` to `/clipboard/` before serving the page so relative asset URLs resolve correctly. GitHub Release files stay at their original direct download URLs.
