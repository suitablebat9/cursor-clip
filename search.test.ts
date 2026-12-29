import {expect, test} from 'bun:test';
import {readFileSync} from 'node:fs';
import {matchesSearch} from './src/search';

test('locale-lowercase search keeps literal substrings across the shared Unicode matrix', () => {
  const cases = JSON.parse(readFileSync(new URL('./search-parity.json', import.meta.url), 'utf8')) as {text:string;query:string;locale:string;expected:boolean}[];
  for (const row of cases) expect(matchesSearch(row.text, row.query.toLocaleLowerCase(row.locale), row.locale)).toBe(row.expected);
  expect(matchesSearch('Straße', 'STRASSE'.toLocaleLowerCase())).toBe(false);
  expect(matchesSearch('café', 'CAFE\u0301'.toLocaleLowerCase())).toBe(false);
  expect(matchesSearch('Hello WORLD', 'WORLD'.toLocaleLowerCase())).toBe(true);
});
