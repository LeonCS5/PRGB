// The keys of the provider's raw tab JSON that parseRawTab reads, by place in the tree ("[]" = one item of a list).
// A test (score/readKeys.test.ts) records every property the parser reads and fails if one is missing here, so this
// list is the honest answer to "what do we use from the raw tab". inspectRawTabKeys compares a real tab against it
// to show which keys the provider sends that we ignore. It reports key names, counts and value TYPES only: never a
// title, artist, lyric or note. Not imported by the parser, so it never reaches the production bundle by itself.

export const READ_KEYS: Readonly<Record<string, readonly string[]>> = {
  '': ['tuning', 'automations', 'measures'],
  'automations': ['tempo'],
  'automations.tempo[]': ['measure', 'bpm'],
  'measures[]': ['signature', 'voices'],
  'measures[].voices[]': ['beats'],
  'measures[].voices[].beats[]': ['duration', 'graceNote', 'notes', 'rest', 'vibrato', 'palmMute', 'tapping'],
  'measures[].voices[].beats[].notes[]': ['rest', 'fret', 'string', 'bend', 'leftHandVibrato', 'vibrato', 'tie', 'palmMute', 'hp', 'slide', 'dead', 'ghost', 'harmonic', 'harmonicFret'],
  'measures[].voices[].beats[].notes[].bend': ['tone']
};

export interface KeyReport {
  /** Place in the tree, as in READ_KEYS ("" is the root). */
  path: string;
  key: string;
  /** In how many objects of that place the key appears. */
  count: number;
  /** Types seen for its value: string, number, boolean, null, array, object. Never the values. */
  types: string[];
  /** True when the parser reads it. */
  read: boolean;
}

const MAX_DEPTH = 12;
const MAX_KEYS_PER_PATH = 80;

const typeOf = (value: unknown): string => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value);

/**
 * Walks a raw tab and lists every key at every place with how often it shows up and what type it holds, flagging the ones
 * the parser reads. Values are never copied into the report.
 */
export function inspectRawTabKeys(raw: unknown): KeyReport[] {
  const found = new Map<string, Map<string, { count: number; types: Set<string> }>>();

  const visit = (value: unknown, path: string, depth: number): void => {
    if (depth > MAX_DEPTH || value === null || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item, `${path}[]`, depth + 1);
      return;
    }
    let keys = found.get(path);
    if (!keys) {
      keys = new Map();
      found.set(path, keys);
    }
    for (const [key, child] of Object.entries(value)) {
      let entry = keys.get(key);
      if (!entry) {
        if (keys.size >= MAX_KEYS_PER_PATH) continue;
        entry = { count: 0, types: new Set() };
        keys.set(key, entry);
      }
      entry.count += 1;
      entry.types.add(typeOf(child));
      visit(child, path === '' ? key : `${path}.${key}`, depth + 1);
    }
  };
  visit(raw, '', 0);

  const reports: KeyReport[] = [];
  for (const [path, keys] of found) {
    const read = READ_KEYS[path] ?? [];
    for (const [key, entry] of keys) {
      reports.push({ path, key, count: entry.count, types: [...entry.types].sort(), read: read.includes(key) });
    }
  }
  // Unread keys first: they are what somebody came to look for
  return reports.sort((a, b) => Number(a.read) - Number(b.read) || a.path.localeCompare(b.path) || a.key.localeCompare(b.key));
}

/** The report as plain text, ready to paste: one line per key, no values. */
export function formatKeyReport(reports: readonly KeyReport[]): string {
  return reports
    .map((r) => `${r.read ? 'read  ' : 'UNREAD'} ${r.path === '' ? '(root)' : r.path} . ${r.key}  x${r.count}  ${r.types.join('|')}`)
    .join('\n');
}
