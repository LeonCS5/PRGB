// Helpers of the golden test of the tab parser (tabNormalizer.golden.test.ts).

/**
 * JSON with the keys sorted and `undefined` dropped, so two objects that mean the same thing give the same text
 * whatever order their keys were written in. Arrays keep their order.
 */
export function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) return JSON.stringify(String(value));
    // Math.pow (the note frequencies) can differ in the last digit between V8 versions: 9 significant digits are
    // plenty to tell two parser outputs apart and make the snapshot the same on Node 22 and 24
    if (typeof value === 'number' && !Number.isInteger(value)) return JSON.stringify(Number(value.toPrecision(9)));
    return JSON.stringify(value) ?? 'null';
  }
  if (Array.isArray(value)) return `[${value.map((item) => (item === undefined ? 'null' : canonical(item))).join(',')}]`;
  const record = value as Record<string, unknown>;
  const parts = Object.keys(record)
    .sort()
    .filter((key) => record[key] !== undefined)
    .map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`);
  return `{${parts.join(',')}}`;
}

/** cyrb53: a small, fast 53 bit hash. It only has to tell two parser outputs apart, not resist anybody. */
export function hash53(text: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const value = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return value.toString(16).padStart(14, '0');
}

/** The short fingerprint of anything the parser returns. */
export const fingerprint = (value: unknown): string => hash53(canonical(value));
