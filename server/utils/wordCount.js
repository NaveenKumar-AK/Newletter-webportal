export const YEAR_AT_A_GLANCE_MIN_WORDS = 50;
export const YEAR_AT_A_GLANCE_MAX_WORDS = 70;
export const CAPTION_MIN_WORDS = 20;
export const CAPTION_MAX_WORDS = 40;

/**
 * Normalizes repeated whitespace and returns trimmed text.
 */
export function normalizeTextWhitespace(text) {
  if (typeof text !== 'string') return '';
  return text.trim().replace(/\s+/g, ' ');
}

/**
 * Counts words consistently after normalizing whitespace.
 * Repeated spaces, tabs, or newlines are never counted as extra words.
 */
export function countWords(text) {
  const normalized = normalizeTextWhitespace(text);
  if (!normalized) return 0;
  return normalized.split(' ').length;
}

export function isWithinWordRange(text, min, max) {
  const words = countWords(text);
  return words >= min && words <= max;
}
