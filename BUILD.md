# Build and release

## Requirements

- Apple Silicon Mac, macOS 13 or later.
- Bun.
- Xcode Command Line Tools for macOS packaging and signing.

Clone the repository and run:

```sh
git clone https://github.com/suitablebat9/cursor-clip.git
cd cursor-clip
bun install --frozen-lockfile
bun node_modules/electron/install.js
bun run typecheck
bun test
bun run build
bun run dmg
```

The app bundle, DMG and SHA-256 checksum are written to `dist/`. The build signs the app locally. Apple Developer ID signing and notarization for distribution are not configured here.

## Download website

Build and preview the static site:

```sh
bun run site:build
bun site/serve.ts
```

Open <http://127.0.0.1:4318/> or <http://127.0.0.1:4318/cursor-clip/> to preview the website at the root or the public URL path.

The build output in `site/dist` can be hosted on Cloudflare Pages or another static host. Keep the DMG and checksum in GitHub Releases. The website uses the version and asset filename defined in `site/release.json`; keep them consistent with the published release.

The canonical website is <https://software.pcb-studios.com/cursor-clip/>. Relative asset paths also support the original hostname root. A reverse proxy serving the website at `/cursor-clip/` must redirect `/cursor-clip` to `/cursor-clip/` and strip the prefix when forwarding to the site.

## Compatibility

Keep the existing bundle identifier, packaged runtime application identity and profile directory stable. Electron uses the legacy packaged product name to resolve the macOS Keychain entry before loading app code. The visible app name and source package name are independent of those internal identifiers.

## Test and verify

Run `bun test` for the automated checks:

- Retention, duplicate handling, deletion, storage writes and popup positioning.
- Saved paste preference, shortcut validation, conflict recovery and persistence.
- Color contrast on the app's configured surfaces.
- Website assets, path resolution, canonical metadata, download links and error page.

Before distributing a new app version, manually verify text and image capture, encrypted history reload and deletion, copy-only mode, automatic paste with Accessibility permission, keyboard shortcut changes and the app's Start at login setting. Confirm that the menu bar app keeps running when the popup closes. The automated tests do not drive the live macOS clipboard or verify native keyboard input.

Mount the DMG, inspect the app and Applications link, and verify the app's signing and the release checksum:

```sh
codesign --verify --deep --strict "dist/Cursor Clip.app"
cd dist
shasum -a 256 -c SHA256SUMS.txt
```

Use synthetic clipboard contents for screenshots and test builds. Check the published website and installer for accurate compatibility, signing and privacy information.
