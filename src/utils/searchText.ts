/**
 * Ignores case and accents: "zoe" finds "Zoé". The result keeps the same length
 * as the text, so a position found in one is valid in the other.
 */
export function fold(text: string): string {
  const lower = text.toLowerCase()
  const sameLength =
    lower.length === text.length
      ? lower
      : Array.from({ length: text.length }, (_, i) => text[i].toLowerCase()[0]).join('')
  return sameLength.replace(/[^\x00-\x7f]/g, char => char.normalize('NFD')[0])
}

/** Every word has to be there, in any order. */
export function matchesWords(text: string, search: string): boolean {
  const folded = fold(text)
  return fold(search)
    .split(/\s+/)
    .every(word => folded.includes(word))
}
