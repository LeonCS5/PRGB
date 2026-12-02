// The offline harness behind the thresholds of chordMatch: synthetic chords through the real module. Heavy, so it only
// runs when HARNESS=1 (`$env:HARNESS=1; $env:HARNESS_OUT=<file>; npx vitest run C:/.../chordHarness.test.ts`); vitest
// swallows console output in this project, so the tables go to HARNESS_OUT. The fixed subset that runs on every
// `npm test` is in chordMatch.test.ts. The audio is a model of a guitar (chordSynth.ts), not a recording.
import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { CHORD_WINDOW, ChordMatcher, FOUND_RATIO, FOREIGN_RATIO } from '../src/services/detection/chordMatch';
import { playChord, SYNTH_RATE, windowEndingAt, type ChordPlay } from '../src/services/detection/chordSynth';
import { TUNING } from '../src/services/musicTheory';
import { TRAINER_CHORDS, chordById } from '../src/services/chordTrainer';

type OpenChordName = string;

export const HARNESS_CHORDS: OpenChordName[] = TRAINER_CHORDS.map((c) => c.id);
const voicingOf = (name: OpenChordName) => {
  const chord = chordById(name);
  if (!chord) throw new Error('unknown chord ' + name);
  return chord.voicing;
};

// Open strings of the voicing's silent strings, which ring a little when the pick or the hand touches them
export function silentOpenStrings(name: OpenChordName): number[] {
  const played = new Set(voicingOf(name).notes.map((n) => n.string));
  // `string` indexes TUNING (0 = high e)
  return TUNING.filter((_, i) => !played.has(i));
}

export const notesOf = (name: OpenChordName): number[] => voicingOf(name).notes.map((n) => n.midi);

export interface Condition { label: string; gapMs: number; levelDb: number; noiseDb: number; detune: number; symp: number; sympDb: number; tuning: number }

export const CONDITIONS: Condition[] = [
  { label: 'strum 12ms', gapMs: 12, levelDb: -20, noiseDb: -45, detune: 8, symp: 0, sympDb: -28, tuning: 0 },
  { label: 'strum 25ms', gapMs: 25, levelDb: -20, noiseDb: -45, detune: 8, symp: 0, sympDb: -28, tuning: 0 },
  { label: 'arpeggio 90ms', gapMs: 90, levelDb: -20, noiseDb: -45, detune: 8, symp: 0, sympDb: -28, tuning: 0 },
  { label: 'strum, quiet -34dB', gapMs: 15, levelDb: -34, noiseDb: -45, detune: 8, symp: 0, sympDb: -28, tuning: 0 },
  { label: 'strum, noisy (floor -30dB)', gapMs: 15, levelDb: -26, noiseDb: -30, detune: 8, symp: 0, sympDb: -28, tuning: 0 },
  { label: 'strum, open strings ring -22dB', gapMs: 15, levelDb: -20, noiseDb: -45, detune: 8, symp: 1, sympDb: -22, tuning: 0 },
  { label: 'strum, out of tune +-25c', gapMs: 15, levelDb: -20, noiseDb: -45, detune: 25, symp: 0, sympDb: -28, tuning: 0 },
  { label: 'strum, whole guitar 30c flat', gapMs: 15, levelDb: -20, noiseDb: -45, detune: 8, symp: 0, sympDb: -28, tuning: -30 }
];

interface Rendered { audio: Float32Array; lastPickMs: number }
const cache = new Map<string, Rendered>();
export function audioFor(name: OpenChordName, c: Condition, seed: number): Rendered {
  const key = `${name}|${c.label}|${seed}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const notes = notesOf(name);
  const play: ChordPlay = {
    notes, gapMs: c.gapMs, levelDb: c.levelDb, noiseDb: c.noiseDb, detuneCents: c.detune, tuningCents: c.tuning, seed,
    sympathetic: c.symp ? silentOpenStrings(name) : [], sympatheticDb: c.sympDb
  };
  const { audio, firstPickMs } = playChord(play);
  const made = { audio, lastPickMs: firstPickMs + (notes.length - 1) * c.gapMs };
  cache.set(key, made);
  return made;
}

const HOP = 1000 / 60;
const WIN = Number(process.env.HARNESS_WIN ?? CHORD_WINDOW);

export interface Tick { tMs: number; weakest: number; stranger: number; foreign: number[] }

// What the matcher measures at each analysis tick from 30 ms after the last pick until 600 ms after it
export function ticksOver(matcher: ChordMatcher, target: OpenChordName, audio: Float32Array, lastPickMs: number): Tick[] {
  const out: Tick[] = [];
  const notes = notesOf(target);
  for (let t = lastPickMs + 30; t <= lastPickMs + 600; t += HOP) {
    const r = matcher.read(windowEndingAt(audio, t, WIN), notes);
    out.push({ tMs: t - lastPickMs, weakest: r.weakestToneRatio, stranger: r.strangerRatio, foreign: r.foreign });
  }
  return out;
}

// The verdict rule of chordMatch, applied to the measurements, so a grid of thresholds needs no new analysis
export const isPresent = (tick: Tick, found: number, foreign: number): boolean => tick.weakest >= found && tick.stranger < foreign;

// Recognised after `run` analyses in a row; returns the ms of the first of them, or -1
export function recognisedAt(ticks: readonly Tick[], found: number, foreign: number, run: number): number {
  let streak = 0;
  for (let i = 0; i < ticks.length; i++) {
    streak = isPresent(ticks[i], found, foreign) ? streak + 1 : 0;
    if (streak >= run) return ticks[i - run + 1].tMs;
  }
  return -1;
}

const SEEDS = [11, 23, 37];
interface Trial { target: OpenChordName; played: OpenChordName; ticks: Tick[] }

export function collect(condition: Condition, matcher: ChordMatcher): { right: Trial[]; wrong: Trial[] } {
  const right: Trial[] = [];
  const wrong: Trial[] = [];
  for (const target of HARNESS_CHORDS) {
    for (const seed of SEEDS) {
      const a = audioFor(target, condition, seed);
      right.push({ target, played: target, ticks: ticksOver(matcher, target, a.audio, a.lastPickMs) });
    }
    for (const played of HARNESS_CHORDS) {
      if (played === target) continue;
      const a = audioFor(played, condition, SEEDS[0]);
      wrong.push({ target, played, ticks: ticksOver(matcher, target, a.audio, a.lastPickMs) });
    }
  }
  return { right, wrong };
}

const rootOf = (name: OpenChordName): number => voicingOf(name).rootClass;
const familyOf = (target: OpenChordName, played: OpenChordName): string =>
  rootOf(target) === rootOf(played) ? 'same root (maj/min/7th...)' : 'other root';

const pct = (n: number, d: number): string => `${((100 * n) / d).toFixed(1)}%`;

describe.skipIf(!process.env.HARNESS)('harness', () => {
  it('prints the tables', () => {
    const matcher = new ChordMatcher(SYNTH_RATE, WIN);
    const lines: string[] = [];
    const all = CONDITIONS.filter((_, i) => (process.env.HARNESS_ONLY ?? '0,1,2,3,4,5,6,7').split(',').includes(String(i))).map((c) => ({ c, ...collect(c, matcher) }));
    const RUN = Number(process.env.HARNESS_RUN ?? 3);
    const found = Number(process.env.HARNESS_FOUND ?? FOUND_RATIO);
    const foreign = Number(process.env.HARNESS_FOREIGN ?? FOREIGN_RATIO);

    lines.push(`window ${WIN} samples (${((1000 * WIN) / SYNTH_RATE).toFixed(0)} ms)`);
    lines.push(`thresholds: found >= ${found}, stranger < ${foreign}, recognised after ${RUN} analyses in a row (about ${(RUN * HOP).toFixed(0)} ms)`);
    for (const { c, right, wrong } of all) {
      const times = right.map((t) => recognisedAt(t.ticks, found, foreign, RUN));
      const ok = times.filter((t) => t >= 0);
      const falseHits = wrong.filter((t) => recognisedAt(t.ticks, found, foreign, RUN) >= 0);
      const sameRoot = wrong.filter((t) => rootOf(t.target) === rootOf(t.played));
      const sameRootHits = falseHits.filter((t) => rootOf(t.target) === rootOf(t.played));
      const missed = right.filter((_, i) => times[i] < 0).map((t) => t.target);
      lines.push(`${c.label.padEnd(32)} right ${ok.length}/${right.length} (${pct(ok.length, right.length)}) first at ${ok.length ? Math.round(ok.reduce((a, b) => a + b, 0) / ok.length) : '-'} ms after the last string | false accept ${falseHits.length}/${wrong.length} (${pct(falseHits.length, wrong.length)}); same root ${sameRootHits.length}/${sameRoot.length} | false: ${falseHits.map((t) => `${t.played}>${t.target}`).slice(0, 10).join(' ')} | missed: ${[...new Set(missed)].join(' ')}`);
    }

    // Which thresholds? Pooled over conditions: the worst right rate and the worst false-accept rate of any condition
    lines.push('', 'grid (found x stranger): worst right rate / worst false-accept rate over the conditions, same-root false accepts');
    const pool = (f: number, s: number) => {
      let worstRight = 1, worstFalse = 0, sameRootFalse = 0;
      for (const { right, wrong } of all) {
        worstRight = Math.min(worstRight, right.filter((t) => recognisedAt(t.ticks, f, s, RUN) >= 0).length / right.length);
        const hits = wrong.filter((t) => recognisedAt(t.ticks, f, s, RUN) >= 0);
        worstFalse = Math.max(worstFalse, hits.length / wrong.length);
        sameRootFalse = Math.max(sameRootFalse, hits.filter((t) => rootOf(t.target) === rootOf(t.played)).length);
      }
      return { worstRight, worstFalse, sameRootFalse };
    };
    for (const f of [0.15, 0.25, 0.4, 0.55, 0.7]) {
      lines.push(`found ${f}: ` + [0.15, 0.25, 0.35, 0.5, 0.7, 1.0].map((s) => {
        const p = pool(f, s);
        return `S${s}=${(100 * p.worstRight).toFixed(0)}/${(100 * p.worstFalse).toFixed(1)}/${p.sameRootFalse}`;
      }).join('  '));
    }

    // Where the remaining false accepts are, at the chosen thresholds
    const byFamily = new Map<string, { n: number; hits: number }>();
    const pairs = new Map<string, number>();
    for (const { wrong } of all) {
      for (const t of wrong) {
        const k = familyOf(t.target, t.played);
        const e = byFamily.get(k) ?? { n: 0, hits: 0 };
        e.n++;
        if (recognisedAt(t.ticks, found, foreign, RUN) >= 0) { e.hits++; pairs.set(`${t.played}>${t.target}`, (pairs.get(`${t.played}>${t.target}`) ?? 0) + 1); }
        byFamily.set(k, e);
      }
    }
    lines.push('', 'false accepts by family (all conditions): ' + [...byFamily].map(([k, e]) => `${k}: ${e.hits}/${e.n} (${pct(e.hits, e.n)})`).join(' | '));
    lines.push('pairs accepted by mistake (played>target: conditions out of ' + all.length + '): ' + [...pairs].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}:${n}`).join(' '));
    writeFileSync(process.env.HARNESS_OUT ?? 'harness.out.txt', lines.join('\n') + '\n');
  }, 1800000);
});
