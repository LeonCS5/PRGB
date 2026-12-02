import { describe, expect, it } from 'vitest';
import { CHORD_WINDOW, ChordMatcher, type ChordVerdict } from './chordMatch';
import { playChord, SYNTH_RATE, windowEndingAt } from './chordSynth';
import { TUNING } from '../musicTheory';
import { HEARD_RUN, chordById } from '../chordTrainer';
import { GUIDED_WINDOW } from './expectedPitch';
import { GuidedDetector } from './guidedDetector';

// The fixed subset of the offline harness (scripts/chordHarness.test.ts has the whole sweep and the tables): a strummed
// chord from the synthetic guitar, read like the trainer reads it, one analysis every 1/60 s
const HOP = 1000 / 60;
const matcher = new ChordMatcher(SYNTH_RATE, CHORD_WINDOW);

const notesOf = (id: string): number[] => {
  const chord = chordById(id);
  if (!chord) throw new Error(`unknown chord ${id}`);
  return chord.voicing.notes.map((note) => note.midi);
};

const silentStrings = (id: string): number[] => {
  const played = new Set(chordById(id)?.voicing.notes.map((note) => note.string));
  return TUNING.filter((_, index) => !played.has(index));
};

interface Options { gapMs?: number; levelDb?: number; noiseDb?: number; seed?: number; ring?: boolean; tuningCents?: number }

// A strummed chord is synthesised once and read for every target asked of it
const strums = new Map<string, { audio: Float32Array; last: number }>();
const strum = (played: string, o: Options): { audio: Float32Array; last: number } => {
  const key = `${played}|${JSON.stringify(o)}`;
  const hit = strums.get(key);
  if (hit) return hit;
  const notes = notesOf(played);
  const gap = o.gapMs ?? 15;
  const { audio, firstPickMs } = playChord({
    notes, gapMs: gap, levelDb: o.levelDb ?? -20, noiseDb: o.noiseDb ?? -45, seed: o.seed ?? 11, tuningCents: o.tuningCents ?? 0,
    sympathetic: o.ring ? silentStrings(played) : [], sympatheticDb: -22
  });
  const made = { audio, last: firstPickMs + (notes.length - 1) * gap };
  strums.set(key, made);
  return made;
};

// The verdicts of the analyses from 60 ms to 400 ms after the last string, for `target`, while `played` is strummed
const verdicts = (played: string, target: string, o: Options = {}): ChordVerdict[] => {
  const { audio, last } = strum(played, o);
  const out: ChordVerdict[] = [];
  for (let t = last + 60; t <= last + 400; t += HOP) out.push(matcher.read(windowEndingAt(audio, t, CHORD_WINDOW), notesOf(target)).verdict);
  return out;
};

// What the trainer needs: HEARD_RUN present analyses in a row
const heard = (list: ChordVerdict[]): boolean => {
  let run = 0;
  for (const verdict of list) {
    run = verdict === 'present' ? run + 1 : 0;
    if (run >= HEARD_RUN) return true;
  }
  return false;
};

describe('ChordMatcher on synthetic strums', () => {
  const EASY = ['Em', 'Am', 'C', 'G', 'D', 'A', 'E', 'Dm'];

  it('hears the chord that was played, for the open chords of the easy and medium levels', () => {
    for (const id of EASY) expect(heard(verdicts(id, id)), id).toBe(true);
  });

  it('hears it with a quiet strum, noise, open strings ringing and a guitar 30 cents flat', () => {
    for (const id of ['Em', 'Am', 'D', 'G']) {
      expect(heard(verdicts(id, id, { levelDb: -34 })), `${id} quiet`).toBe(true);
      expect(heard(verdicts(id, id, { levelDb: -26, noiseDb: -30 })), `${id} noisy`).toBe(true);
      expect(heard(verdicts(id, id, { ring: true })), `${id} ringing`).toBe(true);
      expect(heard(verdicts(id, id, { tuningCents: -30 })), `${id} flat`).toBe(true);
    }
  });

  it('tells major from minor of the same root, both ways (the third decides)', () => {
    for (const [a, b] of [['A', 'Am'], ['D', 'Dm'], ['E', 'Em']]) {
      expect(heard(verdicts(a, b)), `${a} for ${b}`).toBe(false);
      expect(heard(verdicts(b, a)), `${b} for ${a}`).toBe(false);
    }
  });

  it('tells a seventh from the plain chord of the same root, both ways', () => {
    for (const [plain, seventh] of [['A', 'A7'], ['D', 'D7'], ['E', 'E7'], ['C', 'C7'], ['G', 'G7']]) {
      expect(heard(verdicts(plain, seventh)), `${plain} for ${seventh}`).toBe(false);
      expect(heard(verdicts(seventh, plain)), `${seventh} for ${plain}`).toBe(false);
    }
  });

  it('does not take a chord of another root for the asked one', { timeout: 120_000 }, () => {
    for (const id of EASY) {
      for (const other of EASY) {
        if (other === id) continue;
        expect(heard(verdicts(other, id)), `${other} for ${id}`).toBe(false);
      }
    }
  });

  it('says absent for silence and for noise alone', () => {
    const quiet = new Float32Array(CHORD_WINDOW);
    expect(matcher.read(quiet, notesOf('Am')).verdict).toBe('absent');
    const noise = new Float32Array(CHORD_WINDOW).map((_, i) => 0.05 * Math.sin(i * i * 0.37));
    expect(matcher.read(noise, notesOf('Am')).verdict).not.toBe('present');
  });

  it('KNOWN LIMIT: a chord that holds all the notes of the asked one, plus a low one, is sometimes accepted (Am7 for C)', () => {
    // C = C E G is inside Am7 = A C E G, and the extra A is a low string whose semitone the window cannot tell from the
    // next: the screen says so. If a better detector makes this false, change this test on purpose.
    expect([11, 23, 37].filter((seed) => heard(verdicts('Am7', 'C', { gapMs: 12, seed }))).length).toBeGreaterThanOrEqual(1); // in some strums, not in all: it depends on how loud the extra note is
  });

  it('is not fooled by a window with only the start of the chord (the first string of an arpeggio)', () => {
    const notes = notesOf('Am');
    const { audio, firstPickMs } = playChord({ notes, gapMs: 200, seed: 5 });
    const early = windowEndingAt(audio, firstPickMs + 120, CHORD_WINDOW);
    expect(matcher.read(early, notesOf('Am')).verdict).not.toBe('present');
  });
});

describe('the guided detector window', () => {
  it('is 4096 (the game) by default and as long as asked for the chord trainer, never shorter', () => {
    expect(new GuidedDetector(SYNTH_RATE).window.length).toBe(GUIDED_WINDOW);
    expect(new GuidedDetector(SYNTH_RATE, CHORD_WINDOW).window.length).toBe(CHORD_WINDOW);
    expect(new GuidedDetector(SYNTH_RATE, 1024).window.length).toBe(GUIDED_WINDOW);
  });

  it('still finds its attacks over the longer window', () => {
    const detector = new GuidedDetector(SYNTH_RATE, CHORD_WINDOW);
    const { audio, firstPickMs } = playChord({ notes: [57, 64, 69], gapMs: 10, seed: 3 }, 1200);
    const before = detector.attackId;
    for (let t = 20; t <= firstPickMs + 200; t += HOP) {
      detector.window.set(windowEndingAt(audio, Math.max(t, 200), CHORD_WINDOW));
      detector.feed(t);
    }
    expect(detector.attackId).toBeGreaterThan(before);
  });
});
