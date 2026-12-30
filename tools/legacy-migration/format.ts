// Compatibility validation for the one-time encrypted-data bridge, not app UI.
export const defaultShortcut = 'CommandOrControl+Shift+V';
export function validShortcut(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const parts=value.split('+'),key=parts.pop()!;
  return /^(?:[A-Z0-9]|F(?:[1-9]|1[0-9]|2[0-4])|Space|Up|Down|Left|Right|Home|End|PageUp|PageDown)$/.test(key)
    && parts.length>0 && new Set(parts).size===parts.length
    && parts.every(p=>['CommandOrControl','Control','Alt','Shift'].includes(p)) && parts.some(p=>p!=='Shift');
}
