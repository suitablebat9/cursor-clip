export const defaultShortcut = 'CommandOrControl+Shift+V';
const keys = /^(?:[A-Z0-9]|F(?:[1-9]|1[0-9]|2[0-4])|Space|Up|Down|Left|Right|Home|End|PageUp|PageDown)$/;
export function validShortcut(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const parts = value.split('+'), key = parts.pop()!;
  return keys.test(key) && parts.length > 0 && new Set(parts).size === parts.length &&
    parts.every(p => ['CommandOrControl', 'Control', 'Alt', 'Shift'].includes(p)) &&
    parts.some(p => p !== 'Shift');
}
export function recordedShortcut(event: Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>): string | null {
  const key = /^Key[A-Z]$/.test(event.code) ? event.code.slice(3) : /^Digit[0-9]$/.test(event.code) ? event.code.slice(5) :
    ({ArrowUp:'Up', ArrowDown:'Down', ArrowLeft:'Left', ArrowRight:'Right', ' ':'Space'} as Record<string,string>)[event.key] || event.key;
  const value = [...(event.metaKey ? ['CommandOrControl'] : []), ...(event.ctrlKey ? ['Control'] : []), ...(event.altKey ? ['Alt'] : []), ...(event.shiftKey ? ['Shift'] : []), key].join('+');
  return validShortcut(value) ? value : null;
}
export function shortcutLabel(value: string) { return value.replace('CommandOrControl+', '⌘').replace('Control+', '⌃').replace('Alt+', '⌥').replace('Shift+', '⇧'); }
export function replaceShortcut(current: string, next: string, backend: { registered(key:string):boolean; register(key:string):boolean; unregister(key:string):void; save(key:string):void }) {
  if (!validShortcut(next)) throw Error('Use Command, Control or Option with a letter, number, arrow or function key.');
  if (next === current && backend.registered(current)) return;
  if (!backend.register(next)) throw Error('That shortcut is unavailable. Choose another.');
  try { backend.save(next); } catch { backend.unregister(next); throw Error('Couldn’t save. Your previous shortcut is unchanged.'); }
  if (next !== current) backend.unregister(current);
}
