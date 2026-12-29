export function matchesSearch(text: string, lowercaseQuery: string, locale?: string): boolean {
  return text.toLocaleLowerCase(locale).includes(lowercaseQuery);
}
