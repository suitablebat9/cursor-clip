import { expect, test } from 'bun:test';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { displayName, legacyProductName, legacyPackageName, bundleIdentifier, profileDirectory } from './src/identity';
import { History, type Cipher } from './src/history';
import { Settings } from './src/settings';

// A synthetic cipher exercises history persistence without touching the OS
// Keychain, clipboard, installed application or actual user profile.
function fixtureCipher(key = randomBytes(32)): Cipher {
  return {
    async encrypt(s) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const payload = Buffer.concat([cipher.update(s,'utf8'),cipher.final()]);
      return Buffer.concat([iv,cipher.getAuthTag(),payload]);
    },
    async decrypt(b) {
      const decipher = createDecipheriv('aes-256-gcm',key,b.subarray(0,12));
      decipher.setAuthTag(b.subarray(12,28));
      return Buffer.concat([decipher.update(b.subarray(28)),decipher.final()]).toString('utf8');
    },
  };
}

test('public display name changes while Electron storage identity remains stable', () => {
  expect(displayName).toBe('Cursor Clip');
  expect(legacyProductName).toBe('Cursor Clipboard');
  expect(legacyPackageName).toBe('cursor-clipboard');
  expect(bundleIdentifier).toBe('com.cursorclipboard.mac');
  expect(profileDirectory('/example/Application Support')).toBe('/example/Application Support/Cursor Clipboard');
});

test('fresh install and upgrade use one existing profile, preserving encrypted history and preferences', async () => {
  const appData = mkdtempSync(join(tmpdir(),'cursor-clip-identity-test-'));
  try {
    const oldPath = join(appData, 'Cursor Clipboard');
    const upgradedPath = profileDirectory(appData);
    expect(upgradedPath).toBe(oldPath);
    expect(existsSync(upgradedPath)).toBe(false);
    mkdirSync(oldPath,{recursive:true});
    const cipher = fixtureCipher();
    const oldHistory = new History(join(oldPath,'history.encrypted'),cipher);
    await oldHistory.load();
    expect(oldHistory.entries).toEqual([]);
    const oldSettings = new Settings(join(oldPath,'settings.json'));
    oldSettings.setAutomaticPaste(false);
    oldSettings.setShortcut('CommandOrControl+Alt+Shift+9');
    await oldHistory.add([{'text/plain':Buffer.from('Synthetic clip').toString('base64')}],'Synthetic clip');
    writeFileSync(join(oldPath,'configured'),'1');
    const before = readFileSync(oldHistory.file);
    const upgradedHistory = new History(join(upgradedPath,'history.encrypted'),cipher);
    await upgradedHistory.load();
    expect(upgradedHistory.entries).toEqual(oldHistory.entries);
    expect(readFileSync(upgradedHistory.file)).toEqual(before);
    const upgradedSettings = new Settings(join(upgradedPath,'settings.json'));
    expect(upgradedSettings.automaticPaste).toBe(false);
    expect(upgradedSettings.shortcut).toBe(oldSettings.shortcut);
    expect(readFileSync(join(upgradedPath,'configured'),'utf8')).toBe('1');
    expect(existsSync(join(appData,'Cursor Clip'))).toBe(false);
    const lockedHistory = new History(upgradedHistory.file,fixtureCipher());
    await expect(lockedHistory.load()).rejects.toThrow();
    expect(readFileSync(upgradedHistory.file)).toEqual(before);
  } finally {
    rmSync(appData,{recursive:true,force:true});
  }
});
