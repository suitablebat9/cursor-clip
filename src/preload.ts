import { ipcRenderer } from 'electron';
import { stylesheet } from './style';
type Entry = { id: string; text: string; created: number; image?: string };
type State = { entries: Entry[]; error: string; paused: boolean; accessibility: boolean; automaticPaste: boolean };
window.addEventListener('DOMContentLoaded', () => {
  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string) => {
    const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e;
  };
  const style = element('style'); style.textContent = stylesheet; document.head.append(style);
  function icon(kind: 'search' | 'trash' | 'paste') {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    for (const [key, value] of Object.entries({viewBox:'0 0 24 24',width:'16',height:'16',fill:'none',stroke:'currentColor','stroke-width':'1.6','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'})) svg.setAttribute(key, value);
    const paths = kind === 'search' ? ['M21 21l-4.35-4.35','M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0'] : kind === 'paste' ? ['M8 5H5v16h14v-5','M9 3h6v4H9z','M12 12h9','M18 9l3 3-3 3'] : ['M3 6h18','M19 6l-1 14H6L5 6','M9 6V3h6v3','M10 10v7','M14 10v7'];
    for(const d of paths) { const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.append(p); } return svg;
  }
  document.title = 'Cursor Clipboard';
  const header = element('header');
  const searchWrap = element('div', undefined, 'search-wrap'), search = element('input');
  search.type = 'search'; search.setAttribute('aria-label', 'Search clipboard history');
  searchWrap.append(search); header.append(searchWrap); header.hidden = true;
  const notice = element('div', undefined, 'notice'); notice.setAttribute('role', 'status');
  const main = element('main'); main.setAttribute('aria-label', 'Clipboard history');
  const toolbar = element('div', undefined, 'toolbar'), searchToggle = element('button', undefined, 'search-toggle');
  searchToggle.append(icon('search')); searchToggle.title = 'Search history'; searchToggle.setAttribute('aria-label', 'Search history'); searchToggle.setAttribute('aria-expanded', 'false');
  searchToggle.onclick = () => { header.hidden = !header.hidden; searchToggle.setAttribute('aria-expanded', String(!header.hidden)); if(!header.hidden) search.focus(); else {search.value='';render();} };
  const pasteToggle = element('button', undefined, 'paste-toggle'); pasteToggle.append(icon('paste'));
  toolbar.append(searchToggle, pasteToggle); document.body.append(header, notice, main, toolbar);
  let state: State = { entries: [], error: '', paused: false, accessibility: false, automaticPaste: true }, localError = '';
  const pending = new Set<string>();
  let pasteTogglePending = false;
  pasteToggle.onclick = async () => {
    if (pasteTogglePending) return;
    pasteTogglePending = true; localError = ''; render();
    try { state.automaticPaste = await ipcRenderer.invoke('set-automatic-paste', !state.automaticPaste); }
    catch { localError = 'Couldn’t save paste setting. Try again.'; }
    finally { pasteTogglePending = false; render(); }
  };
  async function action(channel: string, id: string) {
    if (pending.has(id)) return;
    pending.add(id); localError = ''; render();
    try { await ipcRenderer.invoke(channel, id); }
    catch { localError = channel === 'delete-entry' ? 'Couldn’t delete this item. Try again.' : 'Couldn’t copy this item. Try again.'; }
    finally { pending.delete(id); render(); }
  }
  function render() {
    pasteToggle.setAttribute('aria-pressed', String(state.automaticPaste));
    pasteToggle.setAttribute('aria-label', state.automaticPaste ? 'Disable automatic paste' : 'Enable automatic paste');
    pasteToggle.title = state.automaticPaste ? 'Automatic paste on — click to disable' : 'Automatic paste off — click to enable';
    pasteToggle.disabled = pasteTogglePending;
    const query = search.value.toLocaleLowerCase(), entries = state.entries.filter(e => e.text.toLocaleLowerCase().includes(query));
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
    if (event.key === 'Escape') void ipcRenderer.invoke('hide');
    if (document.activeElement === search && ['Enter', 'ArrowDown'].includes(event.key)) {
      event.preventDefault(); const first = main.querySelector<HTMLButtonElement>('.pick'); if (event.key === 'Enter') first?.click(); else first?.focus();
    }
  });
  ipcRenderer.on('state', (_event, next: State) => { state = next; render(); });
  ipcRenderer.on('focus-search', () => { search.value = ''; header.hidden = true; searchToggle.setAttribute('aria-expanded','false'); localError = ''; render(); });
  void ipcRenderer.invoke('get-state').then(next => { state = next; render(); }).catch(() => { localError = 'History unavailable. Reopen the app.'; render(); });
});
