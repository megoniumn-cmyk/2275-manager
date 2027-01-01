/**
 * Free-text search only. Never use for login, authorization, identifiers,
 * CSV matching, or persisted values.
 */
export function normalizeSearch(value: unknown): string {
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u30A1-\u30F6\u30FD-\u30FE]/g, (character) =>
      String.fromCharCode(character.charCodeAt(0) - 0x60),
    )
    .normalize('NFC')
    .trim();
}
