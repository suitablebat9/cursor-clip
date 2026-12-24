import { join } from 'node:path';

// The public name can change, but Electron derives the existing macOS Safe
// Storage keychain service from the packaged productName before main runs.
export const displayName = 'Cursor Clip';
export const legacyProductName = 'Cursor Clipboard';
export const legacyPackageName = 'cursor-clipboard';
export const bundleIdentifier = 'com.cursorclipboard.mac';

// Retain the existing history, settings and single-instance lock in place.
export function profileDirectory(appData: string) {
  return join(appData, legacyProductName);
}
