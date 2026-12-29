import { app, safeStorage } from 'electron';
import { readFileSync, lstatSync } from 'node:fs';
import { join, isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';
import { defaultShortcut, validShortcut } from '../src/shortcut';

// This optional, one-time utility is never loaded by the native app during normal use.
// Its bundle retains the original CFBundleName and productName for Safe Storage.
function argument(name: string) { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; }
const root = argument('--store'), mode = argument('--bridge-mode');
if (!root || !isAbsolute(root) || !['export', 'rollback'].includes(mode ?? '')) process.exit(2);
app.setPath('userData', root);
if (!app.requestSingleInstanceLock()) process.exit(3);
function readRegular(name: string, optional = false): Buffer | undefined {
  const file = join(root!, name);
  try { if (!lstatSync(file).isFile()) throw Error('Not a regular file'); return readFileSync(file); }
  catch (error: any) { if (optional && error.code === 'ENOENT') return undefined; throw error; }
}
app.whenReady().then(async () => {
  app.dock?.hide();
  if (mode === 'export') {
    const source = readRegular('history.encrypted', true);
    const settingsSource = readRegular('settings.json', true);
    const statusSource = readRegular('status.json', true);
    if (source && !await safeStorage.isAsyncEncryptionAvailable()) throw Error('Encryption unavailable');
    const entries = source ? JSON.parse((await safeStorage.decryptStringAsync(source)).result) : [];
    if (!Array.isArray(entries)) throw Error('Invalid history');
    const settings = settingsSource ? JSON.parse(settingsSource.toString('utf8')) : {};
    const status = statusSource ? JSON.parse(statusSource.toString('utf8')) : {};
    if (typeof status.login !== 'boolean' && !process.argv.includes('--use-mock-keychain')) throw Error('Open and quit the legacy app to refresh startup metadata');
    const login = typeof status.login === 'boolean' ? status.login : false;
    const sourceBytes = source ?? Buffer.alloc(0);
    const sourceDigest = createHash('sha256').update(sourceBytes).digest('hex');
    if (source && !source.equals(readRegular('history.encrypted')!)) throw Error('Source changed');
    const response = {
      envelope: {version: 1, entries, preferences: {automaticPaste:typeof settings.automaticPaste==='boolean'?settings.automaticPaste:true,shortcut:validShortcut(settings.shortcut)?settings.shortcut:defaultShortcut,login}, sourceDigest, historyPresent:Boolean(source)},
      encryptedSource: sourceBytes.toString('base64'), settingsSource: settingsSource?.toString('base64'), statusSource:statusSource?.toString('base64')
    };
    await new Promise<void>((resolve, reject) => process.stdout.write(JSON.stringify(response), error => error ? reject(error) : resolve()));
  } else {
    if (!await safeStorage.isAsyncEncryptionAvailable()) throw Error('Encryption unavailable');
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
    const archive = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (archive.version !== 1 || !Array.isArray(archive.entries)) throw Error('Invalid archive');
    // Legacy fingerprints use JSON.stringify on MIME keys sorted by capture().
    // Swift dictionaries have no insertion-order contract, so restore that wire order here.
    const entries = archive.entries.map((entry:any) => ({...entry, payload:entry.payload.map((item:Record<string,string>) => Object.fromEntries(Object.entries(item).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)))}));
    const serialized = JSON.stringify(entries);
    const encrypted = await safeStorage.encryptStringAsync(serialized);
    if ((await safeStorage.decryptStringAsync(encrypted)).result !== serialized) throw Error('Verification failed');
    const response = {encryptedSource: encrypted.toString('base64'), settingsSource: Buffer.from(JSON.stringify({automaticPaste:archive.preferences.automaticPaste,shortcut:archive.preferences.shortcut})).toString('base64')};
    await new Promise<void>((resolve, reject) => process.stdout.write(JSON.stringify(response), error => error ? reject(error) : resolve()));
  }
  app.quit();
}).catch(() => { process.exitCode = 1; app.quit(); });
