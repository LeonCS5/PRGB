// Fails the build when what the browser downloads grows past the budget. Run after `npm run build`.
// Limits are gzip bytes (what the visitor downloads) with some headroom over the current sizes; raise one on
// purpose, in the same commit that explains why, never to make the check pass.
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const DIR = new URL('../dist/assets/', import.meta.url);
const KB = 1024;
const BUDGETS = [
  // 75 -> 86 kB: see FIRST_LOAD_MAX (the legal text moved here from a chunk the page already preloaded; 85.9 kB)
  // 86 -> 86.5 kB: the compact landing with its quick access strip (86.2 kB)
  { name: 'entry (index-*)', test: (file) => file.startsWith('index-'), max: 86.5 * KB },
  { name: 'react', test: (file) => file.startsWith('react-'), max: 75 * KB },
  { name: 'supabase client (supabase-*)', test: (file) => file.startsWith('supabase-'), max: 65 * KB },
  // 30 -> 31 kB: the notice that asks to turn a phone and the one line bars of a phone on its side (30.9 kB)
  // 31 -> 31.8 kB: redesign of the HUD and of the result panel it carries (stars, accuracy ring, next step)
  // 31 -> 31.8 kB: redesign of the HUD and of the result panel it carries (stars, accuracy ring, next step; 31.7 kB)
  // 31.8 -> 33 kB: the rhythm ruler and the subdivisions of the beat drawn on the track (rhythmGrid.ts; 32.6 kB)
  // 31.8 -> 33 kB for the studies: the plaque of the block on the lane and the result part by part (32.5 kB)
  // 33 -> 34 kB when both came together in v2.1.0-beta: the rhythm ruler plus the study plaque and parts
  { name: 'game screen (PracticeGame-*)', test: (file) => file.startsWith('PracticeGame-'), max: 34 * KB }
];
const OTHER_CHUNK_MAX = 30 * KB; // every other lazy chunk (screens, pieces, engines)
// Every chunk together: only matters for the offline precache, not for the first visit.
// 340 -> 350 kB for the lane techniques (blocks, slides, palm mute), the spacing map, the guide shadow and its options.
// 350 -> 360 kB for the test recorder ("Gravar teste", a lazy chunk of ~9 kB: panel, capture, WAV, zip) and the guided detection.
// 360 -> 365 kB for training on every song, the marked stretch (practiceLoop.ts) and the wider, comfort-driven Auto spacing.
// 365 -> 366 kB for the Auto spacing modes (preference, control and a second ramp table), after merging the infinite phrases.
// 366 -> 375 kB for the chord trainer (a lazy chunk of ~8 kB: screen, diagram, spectral chord matcher, rules), merged with the above.
// 375 -> 376 kB for the shared track cards (guest of the room and local pair got the same list as the search; 375.6 kB).
// 376 -> 378 kB for the count-in entry animation on top of the shared track picker (376.0 kB).
// 378 -> 379 kB for hiding the contact address (reveal button and its component; 378.4 kB).
// 379 -> 382 kB for the redesign: screen header, compact landing with the quick access strip, HUD and result (380.9 kB).
// 382 -> 390 kB for the "lambe-lambe" redesign (docs/design/direcao-de-arte.md): the menu on every screen with its sheets,
// the poster pieces and inline art, the landing sections and the records and data tabs of the progress screen (387.3 kB).
// The first load did not grow: entry + react went from 151.7 kB on main to 147.8 kB.
// 390 -> 400 kB for the studies: their catalog of 163 tracks (a lazy chunk of ~8.8 kB, precached for offline), the
// list screen and the plaque on the lane (393.7 kB). The first load stayed at 147.2 kB.
const TOTAL_MAX = 400 * KB;
// 140 -> 152 kB when the contact address was hidden: the bundler moved the legal text (~12 kB) from a shared chunk,
// which index.html already preloaded and this sum never counted, into the entry (151.7 kB). What a first visitor
// really downloads (entry plus every modulepreload) went only from 177.0 to 177.7 kB.
// 152 -> 152.5 kB for the compact landing (quick access strip, one line of records): 152.0 kB, 0.3 kB more than main.
const FIRST_LOAD_MAX = 152.5 * KB; // entry + react: what a first visitor downloads before the page works

const files = readdirSync(DIR).filter((file) => file.endsWith('.js'));
if (files.length === 0) {
  console.error('No JS files in dist/assets: run `npm run build` first.');
  process.exit(1);
}
const sizes = files.map((file) => ({ file, gzip: gzipSync(readFileSync(new URL(file, DIR))).length }));
const failures = [];
const firstLoad = sizes.filter(({ file }) => file.startsWith('index-') || file.startsWith('react-')).reduce((sum, item) => sum + item.gzip, 0);
console.log(`     ${(firstLoad / KB).toFixed(1).padStart(7)} kB  max ${(FIRST_LOAD_MAX / KB).toFixed(0).padStart(3)} kB  first load (entry + react)`);
if (firstLoad > FIRST_LOAD_MAX) failures.push(`first load: ${(firstLoad / KB).toFixed(1)} kB gzip > ${(FIRST_LOAD_MAX / KB).toFixed(0)} kB`);
for (const { file, gzip } of sizes) {
  const budget = BUDGETS.find((item) => item.test(file));
  const max = budget ? budget.max : OTHER_CHUNK_MAX;
  const status = gzip > max ? 'OVER' : 'ok';
  console.log(`${status.padEnd(4)} ${(gzip / KB).toFixed(1).padStart(7)} kB  max ${(max / KB).toFixed(0).padStart(3)} kB  ${file}`);
  if (gzip > max) failures.push(`${file}: ${(gzip / KB).toFixed(1)} kB gzip > ${(max / KB).toFixed(0)} kB`);
}
const total = sizes.reduce((sum, item) => sum + item.gzip, 0);
console.log(`     ${(total / KB).toFixed(1).padStart(7)} kB  max ${(TOTAL_MAX / KB).toFixed(0).padStart(3)} kB  total JS`);
if (total > TOTAL_MAX) failures.push(`total JS: ${(total / KB).toFixed(1)} kB gzip > ${(TOTAL_MAX / KB).toFixed(0)} kB`);
if (failures.length > 0) {
  console.error('\nBundle budget exceeded:\n  ' + failures.join('\n  '));
  process.exit(1);
}
