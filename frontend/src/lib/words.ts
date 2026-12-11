/** "1 deal", "3 deals", "1 activity", "2 activities". */
export function plural(count: number, noun: string): string {
  if (count === 1) return `1 ${noun}`;
  const many = noun.endsWith("y") ? `${noun.slice(0, -1)}ies` : `${noun}s`;
  return `${count} ${many}`;
}

export function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * Text compared without case, close to Python's str.casefold(), which the top-bar search
 * uses. Lowercasing alone leaves "ß" as it is, so "STRASSE" wouldn't find "Straße";
 * upper-casing first turns it into "SS".
 */
export function fold(text: string): string {
  return text.toUpperCase().toLowerCase();
}
