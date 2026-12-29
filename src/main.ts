import { app, BrowserWindow, Tray, Menu, nativeImage, globalShortcut, screen, ipcMain, clipboard, ClipboardItem, safeStorage, systemPreferences, shell, dialog } from 'electron';
import { frontmostPid, pasteTo } from './mac';
import { join, isAbsolute, resolve } from 'node:path';
import { writeFileSync, appendFileSync, mkdirSync, lstatSync, unlinkSync, watch, readFileSync, existsSync, realpathSync, writeSync } from 'node:fs';
import { homedir } from 'node:os';
import { displayName, profileDirectory } from './identity';
import { History, fingerprint, position, type Payload } from './history';
import { Settings } from './settings';
import { replaceShortcut, shortcutLabel } from './shortcut';

const benchmark = process.argv.includes('--benchmark');
const recoveryProbe = process.argv.includes('--validate-native-recovery');
const test = process.argv.includes('--self-test') || benchmark || recoveryProbe;
const testRoot = process.env.CURSOR_CLIP_TEST_DIR;
const fixtureMarker = join(process.resourcesPath, 'native-migration-fixture-only');
const packageMetadata = JSON.parse(readFileSync(join(app.getAppPath(), 'package.json'), 'utf8'));
const fixtureOnly = existsSync(fixtureMarker) || packageMetadata.nativeMigrationFixtureOnly === true || String(packageMetadata.name).startsWith('cursor-clip-reference-fixture-');
if (fixtureOnly) {
  let valid = false;
  try {
    if (!lstatSync(fixtureMarker).isFile()) throw Error('Fixture marker is not a regular file');
    const marker = JSON.parse(readFileSync(fixtureMarker, 'utf8'));
    const id = packageMetadata.nativeMigrationFixtureBundleIdentifier;
    const library = resolve(homedir(), 'Library').normalize('NFC').toLowerCase();
    const isolated = (path: string) => {
      const candidate = resolve(path).normalize('NFC').toLowerCase();
      return candidate !== '/' && candidate !== library && !candidate.startsWith(library + '/') && !library.startsWith(candidate + '/');
    };
    valid = marker.version === 1 && marker.bundleIdentifier === id &&
      /^com\.cursorclipboard\.reference-fixture\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id) &&
      packageMetadata.nativeMigrationFixtureOnly === true &&
      (benchmark || recoveryProbe) && !process.argv.includes('--self-test') &&
      process.argv.includes('--use-mock-keychain') && Boolean(testRoot && isAbsolute(testRoot) && isolated(testRoot) && isolated(realpathSync(testRoot)));
  } catch { /* A missing or changed marker is refused. */ }
  if (!valid) { writeSync(2, 'CURSOR_CLIP_REFERENCE_FIXTURE_ONLY_REFUSED\n'); process.exit(78); }
}
if (test && !testRoot) throw Error('A separate test directory is required');
function stage(name: string) { if (test && testRoot) appendFileSync(join(testRoot, 'stages.log'), name+'\n'); }
const userData = test && testRoot ? testRoot : profileDirectory(app.getPath('appData'));
mkdirSync(userData, { recursive: true, mode: 0o700 });
app.setPath('userData', userData);
const ownsLock = app.requestSingleInstanceLock();
if (!ownsLock) app.quit();
let win: BrowserWindow, tray: Tray, history: History;
let settings: Settings, pasteAttempts = 0;
let recordingShortcut = false;
function shortcutPressed() { if (!recordingShortcut) { stage('hotkey'); void toggle(); } }
function setShortcut(next: string) {
  replaceShortcut(settings.shortcut, next, { registered: key => globalShortcut.isRegistered(key), register: key => globalShortcut.register(key, shortcutPressed), unregister: key => globalShortcut.unregister(key), save: key => settings.setShortcut(key) });
  error = ''; status(); menu(); update();
}
let paused = false, busy = false, last = '', error = '', previousPid = 0, lastExternalPid = 0, toggling = false;
const cipher = { encrypt: (s: string) => safeStorage.encryptStringAsync(s), decrypt: async (b: Buffer) => (await safeStorage.decryptStringAsync(b)).result };
const allowed = new Set(['text/plain', 'text/html', 'text/rtf', 'image/png', 'image/jpeg']);
function trusted(event: Electron.IpcMainInvokeEvent) { if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw Error('Untrusted sender'); }
function loginEnabled() { return benchmark ? false : app.getLoginItemSettings().openAtLogin; }
function state() { return { entries: history.entries.map(({payload, fingerprint, ...e}) => e), error, paused, shortcut:settings.shortcut, login:loginEnabled(), automaticPaste: settings.automaticPaste, accessibility: systemPreferences.isTrustedAccessibilityClient(false) }; }
function status() { writeFileSync(join(app.getPath('userData'), 'status.json'), JSON.stringify({login:loginEnabled(),shortcut:globalShortcut.isRegistered(settings.shortcut),keybind:settings.shortcut,accessibility:systemPreferences.isTrustedAccessibilityClient(false),automaticPaste:settings.automaticPaste}), {mode:0o600}); }
function update() { if (win && !win.isDestroyed()) win.webContents.send('state', state()); }
async function snapshot(): Promise<Payload[]> {
  if (fixtureOnly) return [];
  const items = await clipboard.read();
  if (items.some(i => i.types.some(t => /concealed|transient|password|exclude.*history|autogenerated/i.test(t)))) return [];
  const result: Payload[] = [];
  for (const item of items) {
    const payload: Payload = {};
    for (const type of [...item.types].sort()) {
      if (!allowed.has(type)) continue;
      const blob = await item.getType(type) as Blob;
      payload[type] = Buffer.from(await blob.arrayBuffer()).toString('base64');
    }
    if (Object.keys(payload).length) result.push(payload);
  }
  return result;
}
async function restore(payload: Payload[]) {
  if (fixtureOnly) throw Error('Synthetic reference cannot access the general clipboard.');
  await clipboard.write(payload.map(p => new ClipboardItem(Object.fromEntries(Object.entries(p).map(([type, data]) => [type, new Blob([Buffer.from(data, 'base64')], { type })])))));
}
async function capture() {
  if (paused || busy) return;
  busy = true;
  try {
    const payload = await snapshot();
    const hash = fingerprint(payload);
    if (hash === last) return;
    last = hash;
    if (!payload.length) return;
    const text = payload.map(p => p['text/plain'] ? Buffer.from(p['text/plain'], 'base64').toString('utf8') : '').join('\n');
    const picture = payload.find(p => p['image/png'] || p['image/jpeg']);
    const imageType = picture?.['image/png'] ? 'image/png' : 'image/jpeg';
    const image = picture ? `data:${imageType};base64,${picture[imageType]}` : undefined;
    if (!text.trim() && !image && !payload.some(p => p['text/html'] || p['text/rtf'])) return;
    await history.add(payload, text || (image ? 'Image' : 'Formatted text'), image);
    error = ''; update();
  } catch (err) { if (test) throw err; error = 'History could not be saved. Recording is paused; quit and reopen to retry. Existing history is preserved.'; paused = true; update(); }
  finally { busy = false; }
}
async function toggle() {
  if (toggling) return;
  if (win.isVisible()) { win.hide(); return; }
  toggling = true;
  try {
    const currentPid = frontmostPid();
    previousPid = currentPid && currentPid !== process.pid ? currentPid : lastExternalPid;
    error = '';
    stage('toggle target '+previousPid+' self '+process.pid);
    await history.prune();
    const cursor = screen.getCursorScreenPoint();
    const area = screen.getDisplayNearestPoint(cursor).workArea;
    const width = Math.min(330, area.width), height = Math.min(360, area.height);
    win.setBounds({ ...position(cursor, area, width, height), width, height });
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    update(); win.show(); app.focus({ steal: true }); win.focus(); win.webContents.send('focus-search');
  } catch { dialog.showErrorBox(displayName, 'History could not be read. Your saved history has not been overwritten.'); }
  finally { toggling = false; }
}
async function select(id: string) {
  stage('select target '+previousPid+' self '+process.pid);
  await history.prune();
  const entry = history.entries.find(e => e.id === id);
  if (!entry) { update(); return; }
  busy = true;
  try { await restore(entry.payload); last = fingerprint(entry.payload); } finally { busy = false; }
  if (!settings.automaticPaste) { win.hide(); return; }
  if (!systemPreferences.isTrustedAccessibilityClient(false)) {
    win.hide(); systemPreferences.isTrustedAccessibilityClient(true); return;
  }
  if (!previousPid || previousPid === process.pid) { win.hide(); return; }
  win.hide();
  try {
    pasteAttempts++;
    await pasteTo(previousPid);
  } catch { error = 'Paste unavailable.'; update(); win.show(); }
}
function setAutomaticPaste(enabled: boolean) { settings.setAutomaticPaste(enabled); status(); update(); menu(); return settings.automaticPaste; }
function menu() {
  const items: Electron.MenuItemConstructorOptions[] = [
    { label: 'Open history   '+shortcutLabel(settings.shortcut), click: () => void toggle() },
    { label: 'Settings…', click: async () => { if (!win.isVisible()) await toggle(); win.webContents.send('open-settings'); } },
    { type: 'separator' },
    { label: 'Quit '+displayName, click: () => app.quit() }
  ];
  tray.setContextMenu(Menu.buildFromTemplate(items));
  tray.setToolTip(displayName+' · '+shortcutLabel(settings.shortcut));
  Menu.setApplicationMenu(Menu.buildFromTemplate([{label:displayName,submenu:items}]));
}
app.on('window-all-closed', () => {});
app.on('second-instance', () => { if (win && !win.isDestroyed()) void toggle(); });
app.on('activate', () => { if (win && !win.isDestroyed() && !win.isVisible()) void toggle(); });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.whenReady().then(async () => {
  if (!ownsLock) return;
  stage('ready');
  app.dock?.hide();
  settings = new Settings(join(app.getPath('userData'), 'settings.json'));
  setInterval(() => { const pid = frontmostPid(); if (pid && pid !== process.pid) lastExternalPid = pid; }, 100);
  if (!await safeStorage.isAsyncEncryptionAvailable()) throw Error('macOS encryption is unavailable. No clipboard history was recorded.');
  stage('encryption available');
  history = new History(join(app.getPath('userData'), 'history.encrypted'), cipher);
  await history.load();
  stage('history loaded');
  if (recoveryProbe) {
    // Test-only reader for encrypted synthetic exports; never touches the pasteboard or login items.
    writeFileSync(join(testRoot!, 'recovery-read.json'), JSON.stringify({records:history.entries.length,ids:history.entries.map(e=>e.id),created:history.entries.map(e=>e.created),fingerprintsValid:history.entries.every(e=>e.fingerprint===fingerprint(e.payload))}), {mode:0o600});
    app.quit(); return;
  }
  win = new BrowserWindow({ width: 330, height: 360, show: false, frame: false, resizable: false, skipTaskbar: true, alwaysOnTop: true, roundedCorners: true, transparent: true, vibrancy: 'popover', visualEffectState: 'active', backgroundColor: '#00000000', webPreferences: { preload: join(app.getAppPath(), 'dist/preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  if (test) {
    win.webContents.on('preload-error', (_e, _path, err) => console.error('Preload:', err.message));
    win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) console.error('Renderer:', message); });
  }
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  win.webContents.session.webRequest.onBeforeRequest((details, callback) => callback({ cancel: /^https?:/i.test(details.url) }));
  win.on('blur', () => { if (!test) win.hide(); });
  win.on('hide', () => { recordingShortcut = false; win.webContents.setIgnoreMenuShortcuts(false); win.webContents.send('cancel-shortcut'); });
  ipcMain.handle('save-shortcut', (event, next) => {
    trusted(event);
    try { setShortcut(next); recordingShortcut = false; win.webContents.setIgnoreMenuShortcuts(false); return {ok:true}; }
    catch (err) { return {ok:false, error:err instanceof Error ? err.message : 'Couldn’t change shortcut.'}; }
  });
  ipcMain.handle('cancel-shortcut', event => { trusted(event); recordingShortcut = false; win.webContents.setIgnoreMenuShortcuts(false); });
  ipcMain.handle('get-state', event => { trusted(event); return state(); });
  ipcMain.handle('set-automatic-paste', (event, enabled) => { trusted(event); if (typeof enabled !== 'boolean') throw Error('Invalid paste setting'); return setAutomaticPaste(enabled); });
  ipcMain.handle('set-paused', (event, enabled) => { trusted(event); if (typeof enabled !== 'boolean') throw Error('Invalid setting'); paused = enabled; update(); return state(); });
  ipcMain.handle('set-login', (event, enabled) => { trusted(event); if (benchmark || typeof enabled !== 'boolean') throw Error('Invalid setting'); app.setLoginItemSettings({openAtLogin:enabled}); status(); update(); return state(); });
  ipcMain.handle('begin-shortcut', event => { trusted(event); recordingShortcut = true; win.webContents.setIgnoreMenuShortcuts(true); });
  ipcMain.handle('delete-entry', async (event, id) => { trusted(event); if (typeof id !== 'string') return; await history.delete(id); update(); });
  ipcMain.handle('select-entry', async (event, id) => { trusted(event); if (typeof id === 'string') await select(id); });
  ipcMain.handle('hide', event => { trusted(event); win.hide(); });
  ipcMain.handle('permission', event => { trusted(event); if (fixtureOnly) throw Error('Synthetic reference cannot change permissions.'); systemPreferences.isTrustedAccessibilityClient(true); return shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility'); });
  await win.loadURL('data:text/html;charset=utf-8,%20');
  stage('window loaded');
  const icon = nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAIElEQVQ4T2NkYGD4z0ABYBw1gGE0DBgNw4DRMBgNgwEAfAEf8JqZoQAAAABJRU5ErkJggg==');
  // Native text symbol stays legible in either menu bar appearance.
  tray = new Tray(icon); tray.setTitle('▤'); tray.setToolTip(displayName+' · ⌘⇧V'); menu();
  if (!globalShortcut.register(settings.shortcut, shortcutPressed)) { error = shortcutLabel(settings.shortcut)+' is unavailable. Change shortcut from the menu bar.'; update(); }
  if (benchmark) {
    // Synthetic benchmark mode never reads the real clipboard or changes login items.
    paused = true;
    for (const text of ['Project notes\nReview the prototype and send the final measurements.', 'The updated files are ready for review.', 'https://example.com/project/reference']) {
      await history.add([{'text/plain': Buffer.from(text).toString('base64')}], text);
    }
    await toggle();
    setInterval(() => void capture(), 500);
    setInterval(() => void history.prune(), 60_000);
    stage('benchmark-ready');
    await new Promise(resolve => setTimeout(resolve, 500));
    writeFileSync(join(testRoot!, 'popup.png'), (await win.webContents.capturePage()).toPNG());
    watch(testRoot!, {persistent:false}, (_event, name) => {
      if (name !== 'capture.request') return;
      const request = join(testRoot!, 'capture.request');
      try {
        if (!lstatSync(request).isFile()) return;
        unlinkSync(request);
        void win.webContents.capturePage().then(image => writeFileSync(join(testRoot!, 'current-view.png'), image.toPNG())).catch(() => {});
      } catch { /* No synthetic capture request is pending. */ }
    });
    return;
  }
  if (test) { await selfTest(); return; }
  let firstLaunch = false;
  if (!app.getLoginItemSettings().openAtLogin && !process.argv.includes('--no-login')) {
    const settings = join(app.getPath('userData'), 'configured');
    const { existsSync } = await import('node:fs');
    if (!existsSync(settings)) { firstLaunch = true; app.setLoginItemSettings({ openAtLogin: true }); writeFileSync(settings, '1', { mode: 0o600 }); menu(); }
  }
  // Do not retain clipboard contents from before the app started.
  last = fingerprint(await snapshot());
  status();
  setInterval(() => void capture(), 500);
  setInterval(() => void history.prune().then(update).catch(() => { error = 'Expired entries could not be removed. Reopen the app to retry.'; paused = true; update(); }), 60_000);
  if (firstLaunch) await toggle();
}).catch((err) => { if (test) { stage('failure: '+err.message); app.quit(); return; } dialog.showErrorBox(displayName+' could not start', 'Encrypted history could not be opened. Existing data has been preserved. Check Keychain access, then reopen the app.'); app.quit(); });

async function selfTest() {
  stage('selftest start');
  const root = testRoot!;
  const assertions: Record<string, boolean> = {};
  const original = await Promise.all((await clipboard.read()).map(async item => new ClipboardItem(Object.fromEntries(await Promise.all(item.types.map(async type => [type, await item.getType(type)]))))));
  stage('original captured');
  try {
    await clipboard.writeText('Cursor Clip integration probe'); last = ''; await capture();
    assertions.capture = history.entries[0]?.text === 'Cursor Clip integration probe';
    const reloaded = new History(history.file, cipher); await reloaded.load();
    assertions.encryptedRestart = reloaded.entries.length === 1 && reloaded.entries[0].text === history.entries[0].text;
    await clipboard.writeText('replacement'); await restore(history.entries[0].payload);
    assertions.clipboardRestore = await clipboard.readText() === 'Cursor Clip integration probe';
    settings.setAutomaticPaste(false);
    previousPid = Number(process.env.CURSOR_CLIP_TARGET_PID) || 1;
    const before = pasteAttempts;
    await clipboard.writeText('copy-only probe replacement');
    await select(history.entries[0].id);
    assertions.copyOnlyRestores = await clipboard.readText() === 'Cursor Clip integration probe';
    assertions.copyOnlyNeverPastes = pasteAttempts === before;
    assertions.copyOnlyPersists = new Settings(settings.path).automaticPaste === false;
    settings.setAutomaticPaste(true); menu();
    const img = nativeImage.createFromBitmap(Buffer.from([60, 100, 220, 255]), { width: 1, height: 1 });
    await clipboard.write([new ClipboardItem({'image/png': new Blob([new Uint8Array(img.toPNG())], { type: 'image/png' })})]); last = ''; await capture();
    assertions.imageCapture = Boolean(history.entries[0]?.image);
    const id = history.entries[0].id; await history.delete(id);
    await reloaded.load(); assertions.deletePersisted = !reloaded.entries.some(e => e.id === id);
    const oldShortcut = settings.shortcut;
    setShortcut('CommandOrControl+Alt+Shift+9');
    assertions.shortcutChanged = globalShortcut.isRegistered(settings.shortcut) && !globalShortcut.isRegistered(oldShortcut);
    assertions.shortcutPersists = new Settings(settings.path).shortcut === settings.shortcut;
    setShortcut(oldShortcut);
    assertions.shortcutRegistered = globalShortcut.isRegistered(settings.shortcut);
    assertions.rendererReady = await win.webContents.executeJavaScript('document.body.textContent.includes("Clipboard")');
    assertions.loginConfigured = app.getLoginItemSettings().openAtLogin;
    for (const text of ['Project notes\nReview the prototype and send the final measurements.', 'The updated files are ready for review.', 'https://example.com/project/reference']) {
      await history.add([{'text/plain': Buffer.from(text).toString('base64')}], text);
    }
    await toggle();
    await new Promise(resolve => setTimeout(resolve, 700));
    writeFileSync(join(root, 'popup.png'), (await win.webContents.capturePage()).toPNG());
    writeFileSync(join(root, 'results.json'), JSON.stringify({ assertions, accessibility: systemPreferences.isTrustedAccessibilityClient(false), bounds: win.getBounds() }, null, 2));
    const targetPid = Number(process.env.CURSOR_CLIP_TARGET_PID);
    if (Number.isSafeInteger(targetPid) && targetPid > 0) {
      previousPid = targetPid;
      await select(history.entries.find(e => e.text.startsWith('Project notes'))!.id);
      stage(error ? 'native paste: '+error : 'native paste dispatched');
    }
  } finally { await clipboard.write(original); }
  if (!process.argv.includes('--keep-open')) app.quit();
}
