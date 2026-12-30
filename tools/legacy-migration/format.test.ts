import {test,expect} from 'bun:test';
import {defaultShortcut,validShortcut} from './format';
test('legacy shortcut format accepts persisted values and rejects unsafe or ambiguous forms',()=>{
  expect(defaultShortcut).toBe('CommandOrControl+Shift+V');
  for(const value of [defaultShortcut,'Control+Alt+9','CommandOrControl+F24','Alt+Space'])expect(validShortcut(value)).toBe(true);
  for(const value of [null,4,'Shift+A','A','Control+Control+A','CommandOrControl+F25','Alt+Enter','Control+'])expect(validShortcut(value)).toBe(false);
});
