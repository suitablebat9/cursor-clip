# Changelog

## 2.1.1 — 2026-12-29
<!-- release: 4b70062061a9239586a168e48be7e3156bd7460e -->

Clarify that either prior Cursor Clip or Cursor Clipboard must quit before upgrading. The website still downloads the native Swift 2.0.0 app.

## 2.1.0 — 2026-12-29
<!-- release: 5b92c4f7d9b5813288b27f67a2d3c90af413e07b -->

Website downloads now use the published native Swift 2.0.0 installer. Website release metadata and signing/platform notes are current; the native app bundle version remains 2.0.0.

## 1.5.2 (2026-12-24)

- Rename Cursor Clipboard to Cursor Clip, with a new installer name and website address.
- Retain the existing encrypted history, settings and app identity for upgrades. Quit the old app before installing Cursor Clip.

## 1.5.1 (2026-12-20)

- Clear the search filter when navigating through settings so saved items do not appear missing.

## 1.5.0 (2026-12-20)

- Add a bottom-right settings panel for automatic paste, pause recording, Start at login and paste permission.
- Allow the opening keyboard shortcut to be changed and saved. Keep the previous binding if the new one is unavailable.

## 1.4.1 (2026-12-20)

- Shorten the download website while retaining installation, compatibility, permissions, privacy and recovery guidance.
- Keep the download link pinned to the published 1.4.0 installer. This was a website-only update.

## 1.4.0 (2026-12-20)

- First public release. Includes clipboard history, a cursor-adjacent popup, search, individual deletion, persistent paste preference, a DMG installer and a download website.
