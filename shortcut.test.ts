import { test, expect } from 'bun:test';
import { defaultShortcut, validShortcut, recordedShortcut, replaceShortcut } from './src/shortcut';
import { Settings } from './src/settings';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
test('record physical keys with modifiers; reject typing and malformed accelerators', () => {
  expect(recordedShortcut({key:'√',code:'KeyV',metaKey:true,ctrlKey:false,altKey:true,shiftKey:false})).toBe('CommandOrControl+Alt+V');
  for(const value of ['V','Shift+V','Alt+Alt+V','CommandOrControl+Invalid','Control++','Control+V+Q']) expect(validShortcut(value)).toBe(false);
  expect(validShortcut('Control+Shift+F12')).toBe(true);
});
test('shortcut and paste preference survive alternating saves and legacy settings', () => {
  const file = join(mkdtempSync(join(tmpdir(),'cursor-shortcut-')),'settings.json');
  writeFileSync(file, JSON.stringify({automaticPaste:false}));
  const settings = new Settings(file); expect(settings.shortcut).toBe(defaultShortcut);
  settings.setShortcut('CommandOrControl+Alt+V');
  expect(new Settings(file).automaticPaste).toBe(false);
  new Settings(file).setAutomaticPaste(true);
  expect(new Settings(file).shortcut).toBe('CommandOrControl+Alt+V');
});
test('failed registration and disk writes preserve old binding; successful replacement releases it', () => {
  const old = defaultShortcut, next = 'Control+Alt+V', bindings = new Set([old]);
  let failRegistration = true, failSave = false, saved = old;
  const backend = {registered:(key:string)=>bindings.has(key), register:(key:string)=>{if(failRegistration)return false;bindings.add(key);return true;},unregister:(key:string)=>{bindings.delete(key);},save:(key:string)=>{if(failSave)throw Error('disk full');saved=key;}};
  expect(()=>replaceShortcut(old,next,backend)).toThrow('unavailable'); expect([...bindings]).toEqual([old]); expect(saved).toBe(old);
  failRegistration=false; failSave=true;
  expect(()=>replaceShortcut(old,next,backend)).toThrow('previous shortcut'); expect([...bindings]).toEqual([old]); expect(saved).toBe(old);
  failSave=false; replaceShortcut(old,next,backend); expect([...bindings]).toEqual([next]);expect(saved).toBe(next);
});
