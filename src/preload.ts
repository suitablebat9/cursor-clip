import { ipcRenderer } from 'electron';
import { stylesheet } from './style';
import { defaultShortcut, recordedShortcut, shortcutLabel } from './shortcut';
import { matchesSearch } from './search';
type Entry = { id: string; text: string; created: number; image?: string };
type State = { entries: Entry[]; error: string; paused: boolean; accessibility: boolean; automaticPaste: boolean; shortcut:string; login:boolean };
window.addEventListener('DOMContentLoaded', () => {
  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string) => {
    const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e;
  };
  const style = element('style'); style.textContent = stylesheet; document.head.append(style);
  function icon(kind: 'search' | 'trash' | 'settings') {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    for (const [key, value] of Object.entries({viewBox:'0 0 24 24',width:'16',height:'16',fill:'none',stroke:'currentColor','stroke-width':'1.6','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'})) svg.setAttribute(key, value);
    const paths = kind === 'search' ? ['M21 21l-4.35-4.35','M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0'] : kind === 'settings' ? ['M9 3h6l1 4 4 1v8l-4 1-1 4H9l-1-4-4-1V8l4-1 1-4Z','M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0'] : ['M3 6h18','M19 6l-1 14H6L5 6','M9 6V3h6v3','M10 10v7','M14 10v7'];
    for(const d of paths) { const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.append(p); } return svg;
  }
  document.title = 'Cursor Clip';
  const header = element('header');
  const searchWrap = element('div', undefined, 'search-wrap'), search = element('input');
  search.type = 'search'; search.setAttribute('aria-label', 'Search clipboard history');
  searchWrap.append(search); header.append(searchWrap); header.hidden = true;
  const notice = element('div', undefined, 'notice'); notice.setAttribute('role', 'status');
  const main = element('main'); main.setAttribute('aria-label', 'Clipboard history');
  const toolbar = element('div', undefined, 'toolbar'), searchToggle = element('button', undefined, 'search-toggle');
  searchToggle.append(icon('search')); searchToggle.title = 'Search history'; searchToggle.setAttribute('aria-label', 'Search history'); searchToggle.setAttribute('aria-expanded', 'false');
  searchToggle.onclick = () => { if(settingsOpen) showSettings(false); header.hidden = !header.hidden; searchToggle.setAttribute('aria-expanded', String(!header.hidden)); if(!header.hidden) search.focus(); else {search.value='';render();} };
  const gear = element('button', undefined, 'settings-toggle'); gear.append(icon('settings')); gear.title = 'Settings'; gear.setAttribute('aria-label','Settings');
  const panel = element('section', undefined, 'settings'); panel.hidden = true; panel.setAttribute('aria-label','Settings');
  const pasteToggle = element('input'), pauseToggle = element('input'), loginToggle = element('input');
  for(const [input, text] of [[pasteToggle,'Automatic paste'], [pauseToggle,'Pause recording'], [loginToggle,'Start at login']] as const) {
    input.type = 'checkbox'; const label = element('label',undefined,'setting-row'); label.append(element('span',text), input); panel.append(label);
  }
  const shortcutCaption = element('label','Open shortcut'); shortcutCaption.htmlFor = 'shortcut';
  const shortcutButton = element('button',undefined,'shortcut'); shortcutButton.id = 'shortcut'; shortcutButton.setAttribute('aria-label','Change open shortcut');
  const permission = element('button','Paste permission…','permission');
  permission.onclick = () => void ipcRenderer.invoke('permission').catch(()=>{localError='Couldn’t open System Settings. Try again.';render();});
  panel.append(shortcutCaption, shortcutButton, permission);
  toolbar.append(searchToggle, gear); document.body.append(header, notice, main, panel, toolbar);
  let settingsOpen = false;
  function showSettings(open:boolean) {
    if(saving) return;
    if(!recorder.hidden) {closeRecorder();void ipcRenderer.invoke('cancel-shortcut');}
    settingsOpen = open; panel.hidden = !open; main.hidden = open; header.hidden = true; search.value = '';
    searchToggle.setAttribute('aria-expanded','false'); gear.setAttribute('aria-pressed',String(open));
    render();
  }
  gear.onclick = () => showSettings(!settingsOpen);
  shortcutButton.onclick = () => { void ipcRenderer.invoke('begin-shortcut').then(()=>showRecorder(state.shortcut)).catch(()=>{localError='Couldn’t record shortcut. Try again.';render();}); };
  const recorder = element('section', undefined, 'recorder'); recorder.hidden = true;
  recorder.setAttribute('aria-label', 'Change keyboard shortcut');
  const chord = element('button', 'Press a shortcut', 'chord'), hint = element('p', 'Hold Command, Control or Option and press a key.'), recorderError = element('p');
  recorderError.setAttribute('role','status');
  const controls = element('div', undefined, 'recorder-controls'), cancel = element('button','Cancel'), reset = element('button','Default'), save = element('button','Save');
  controls.append(cancel, reset, save); recorder.append(element('h3','Keyboard shortcut'), hint, chord, recorderError, controls); document.body.insertBefore(recorder, toolbar);
  let candidate = '', saving = false;
  function closeRecorder() { recorder.hidden = true; panel.hidden = !settingsOpen; main.hidden = settingsOpen; notice.hidden = false; }
  function showRecorder(current:string) { candidate = current; chord.textContent = shortcutLabel(current); recorderError.textContent = ''; recorder.hidden = false; header.hidden = true; main.hidden = true; panel.hidden = true; notice.hidden = true; chord.focus(); }
  cancel.onclick = () => { if (!saving) { closeRecorder(); void ipcRenderer.invoke('cancel-shortcut'); } };
  reset.onclick = () => { candidate = defaultShortcut; chord.textContent = shortcutLabel(candidate); recorderError.textContent = ''; };
  save.onclick = async () => {
    if(saving) return;
    saving = true; save.disabled = cancel.disabled = reset.disabled = true;
    try { const result = await ipcRenderer.invoke('save-shortcut', candidate); if(result.ok) closeRecorder(); else recorderError.textContent = result.error; }
    catch { recorderError.textContent = 'Couldn’t save shortcut. Try again.'; }
    finally { saving = false; save.disabled = cancel.disabled = reset.disabled = false; }
  };
  ipcRenderer.on('record-shortcut', (_event, current:string) => showRecorder(current));
  ipcRenderer.on('cancel-shortcut', closeRecorder);
  let state: State = { entries: [], error: '', paused: false, accessibility: false, automaticPaste: true, shortcut:defaultShortcut, login:false }, localError = '';
  const pending = new Set<string>();
  let pasteTogglePending = false;
  pasteToggle.onclick = async () => {
    if (pasteTogglePending) return;
    pasteTogglePending = true; localError = ''; render();
    try { state.automaticPaste = await ipcRenderer.invoke('set-automatic-paste', !state.automaticPaste); }
    catch { localError = 'Couldn’t save paste setting. Try again.'; }
    finally { pasteTogglePending = false; render(); }
  };
  for(const [input, channel] of [[pauseToggle,'set-paused'],[loginToggle,'set-login']] as const) input.onchange = async () => {
    input.disabled = true; localError = '';
    try { state = await ipcRenderer.invoke(channel,input.checked); }
    catch {localError='Couldn’t save setting. Try again.';}
    finally {input.disabled=false;render();}
  };
  async function action(channel: string, id: string) {
    if (pending.has(id)) return;
    pending.add(id); localError = ''; render();
    try { await ipcRenderer.invoke(channel, id); }
    catch { localError = channel === 'delete-entry' ? 'Couldn’t delete this item. Try again.' : 'Couldn’t copy this item. Try again.'; }
    finally { pending.delete(id); render(); }
  }
  function render() {
    pasteToggle.checked = state.automaticPaste; pauseToggle.checked = state.paused; loginToggle.checked = state.login;
    shortcutButton.textContent = shortcutLabel(state.shortcut);
    permission.textContent = state.accessibility ? 'Paste permission ✓' : 'Paste permission…';
    pasteToggle.disabled = pasteTogglePending;
    const query = search.value.toLocaleLowerCase(), entries = state.entries.filter(e => matchesSearch(e.text, query));
    main.replaceChildren(); notice.replaceChildren();
    const message = localError || state.error || (state.paused ? 'Recording paused.' : '');
    notice.classList.toggle('show', !!message);
    if (message) notice.append(element('span', message));
    if (!entries.length) {
      const empty = element('div', undefined, 'empty'), symbol = element('span', undefined, 'clipboard-mark'); symbol.setAttribute('aria-hidden', 'true');
      empty.setAttribute('aria-label', query ? 'No matching items' : 'Nothing copied yet'); empty.append(symbol); main.append(empty);
    }
    for (const entry of entries) {
      const row = element('div', undefined, 'row'), pick = element('button', undefined, 'pick');
      pick.title = state.automaticPaste && state.accessibility ? 'Paste item' : 'Copy item';
      if (entry.image) { const img = element('img'); img.src = entry.image; img.alt = 'Copied image'; pick.append(img); }
      const copy = element('div', undefined, 'copy'); copy.append(element('div', entry.text.slice(0, 300), 'preview'));
      pick.append(copy);
      pick.disabled = pending.has(entry.id); pick.onclick = () => void action('select-entry', entry.id);
      const del = element('button', undefined, 'delete'); del.append(icon('trash')); del.title = 'Delete item'; del.setAttribute('aria-label', 'Delete ' + entry.text.slice(0, 40));
      del.disabled = pending.has(entry.id); del.onclick = () => void action('delete-entry', entry.id); row.append(pick, del); main.append(row);
    }
  }
  search.oninput = render;
  document.addEventListener('keydown', event => {
    if (!recorder.hidden) {
      if (event.key === 'Tab') return;
      event.preventDefault();
      if (saving || event.repeat) return;
      if (event.key === 'Escape') { cancel.click(); return; }
      if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey && !event.altKey) { (document.activeElement as HTMLButtonElement)?.click(); return; }
      const next = recordedShortcut(event);
      if(next) { candidate = next; chord.textContent = shortcutLabel(next); recorderError.textContent = ''; }
      else if(!['Meta','Control','Alt','Shift'].includes(event.key)) recorderError.textContent = 'Use Command, Control or Option with a key.';
      return;
    }
    if (event.key === 'Escape') { if(settingsOpen) showSettings(false); else void ipcRenderer.invoke('hide'); }
    if (document.activeElement === search && ['Enter', 'ArrowDown'].includes(event.key)) {
      event.preventDefault(); const first = main.querySelector<HTMLButtonElement>('.pick'); if (event.key === 'Enter') first?.click(); else first?.focus();
    }
  });
  ipcRenderer.on('state', (_event, next: State) => { state = next; render(); });
  ipcRenderer.on('open-settings', () => {showSettings(true);render();});
  ipcRenderer.on('focus-search', () => { showSettings(false); search.value = ''; header.hidden = true; searchToggle.setAttribute('aria-expanded','false'); localError = ''; render(); });
  void ipcRenderer.invoke('get-state').then(next => { state = next; render(); }).catch(() => { localError = 'History unavailable. Reopen the app.'; render(); });
});
