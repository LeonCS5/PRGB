import { describe, expect, it } from 'vitest';
import {
  ChordRecognizer, COUNTDOWN_MS, DEFAULT_CONFIG, DIFFICULTIES, HEARD_RUN, TRAINER_CHORDS, chordById, chordHeard, countdownLeft, elapsedMs,
  finishRun, newRun, nextChordIndex, pauseRun, resolveChords, resumeRun, skipChord, summarize, tickRun, timeLeftMs,
  type TrainerConfig
} from './chordTrainer';

const seeded = (values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};
const challenge = (seconds: 30 | 60 | 90 = 30): TrainerConfig => ({ ...DEFAULT_CONFIG, mode: 'desafio', seconds, order: 'sequence' });
const playing = (config: TrainerConfig) => tickRun(newRun(config, 1000), 1000 + COUNTDOWN_MS, Math.random);
const T0 = 1000 + COUNTDOWN_MS;

describe('catalogue', () => {
  it('has unique ids and every difficulty names chords that exist', () => {
    expect(new Set(TRAINER_CHORDS.map((c) => c.id)).size).toBe(TRAINER_CHORDS.length);
    for (const d of DIFFICULTIES) for (const id of d.chordIds) expect(chordById(id), id).toBeDefined();
  });

  it('gives every chord a playable voicing with notes and a name', () => {
    for (const chord of TRAINER_CHORDS) {
      expect(chord.voicing.notes.length, chord.id).toBeGreaterThanOrEqual(3);
      expect(chord.label.length).toBeGreaterThan(0);
    }
  });

  it('names the barre chords by their key and puts them in the barre group', () => {
    expect(chordById('barre-Bm')?.label).toBe('Bm');
    expect(chordById('barre-F#m')?.label).toBe('F#m');
    expect(chordById('barre-Bb')?.label).toBe('Bb');
  });
});

describe('order', () => {
  it('goes through the list in sequence and wraps around', () => {
    expect(nextChordIndex(3, null, 'sequence', Math.random)).toBe(0);
    expect(nextChordIndex(3, 0, 'sequence', Math.random)).toBe(1);
    expect(nextChordIndex(3, 2, 'sequence', Math.random)).toBe(0);
  });

  it('never repeats a chord in a row at random, whatever the dice say', () => {
    for (const n of [2, 3, 8]) {
      for (let previous = 0; previous < n; previous++) {
        for (const r of [0, 0.2, 0.5, 0.99, 0.999999]) {
          const next = nextChordIndex(n, previous, 'random', () => r);
          expect(next).not.toBe(previous);
          expect(next).toBeGreaterThanOrEqual(0);
          expect(next).toBeLessThan(n);
        }
      }
    }
  });

  it('reaches every other chord at random', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 100; i++) seen.add(nextChordIndex(5, 2, 'random', () => i / 100));
    expect([...seen].sort()).toEqual([0, 1, 3, 4]);
  });

  it('handles one chord only', () => {
    expect(nextChordIndex(1, 0, 'random', Math.random)).toBe(0);
  });
});

describe('a run', () => {
  it('counts down 3 s, then plays, and the clock starts at the end of the countdown', () => {
    const run = newRun(challenge(), 1000);
    expect(run.phase).toBe('ready');
    expect(countdownLeft(run, 2000)).toBe(COUNTDOWN_MS - 1000);
    expect(tickRun(run, 2000, Math.random).phase).toBe('ready');
    const started = tickRun(run, 4000, Math.random);
    expect(started.phase).toBe('playing');
    expect(elapsedMs(started, 4000)).toBe(0);
    expect(elapsedMs(started, 9000)).toBe(5000);
    expect(timeLeftMs(started, 9000)).toBe(25000);
  });

  it('counts chords heard, the streak, and the change time of each', () => {
    let run = playing(challenge());
    run = chordHeard(run, T0 + 2000, Math.random);
    run = chordHeard(run, T0 + 3500, Math.random);
    expect(run.played.map((p) => p.changeMs)).toEqual([2000, 1500]);
    expect(run.streak).toBe(2);
    expect(summarize(finishRun(run, T0 + 4000))).toMatchObject({ chords: 2, avgChangeMs: 1750, fastestChangeMs: 1500, bestStreak: 2 });
  });

  it('breaks the streak on a skip but keeps the best one', () => {
    let run = playing(challenge());
    run = chordHeard(run, T0 + 1000, Math.random);
    run = chordHeard(run, T0 + 2000, Math.random);
    run = skipChord(run, T0 + 3000, Math.random);
    run = chordHeard(run, T0 + 4000, Math.random);
    expect(run.streak).toBe(1);
    expect(run.bestStreak).toBe(2);
    expect(run.skips).toBe(1);
    // the change time of the chord after a skip counts from the skip, not from the one before
    expect(run.played[2].changeMs).toBe(1000);
  });

  it('ends a challenge when the time is up, and a chord heard after that does not count', () => {
    let run = playing(challenge(30));
    run = chordHeard(run, T0 + 10000, Math.random);
    expect(tickRun(run, T0 + 29999, Math.random).phase).toBe('playing');
    const over = tickRun(run, T0 + 30000, Math.random);
    expect(over.phase).toBe('result');
    expect(over.endedMs).toBe(30000);
    const late = chordHeard(run, T0 + 30500, Math.random);
    expect(late.phase).toBe('result');
    expect(late.played).toHaveLength(1);
  });

  it('has no clock in training: it never ends by itself', () => {
    const run = playing({ ...DEFAULT_CONFIG, mode: 'treino' });
    expect(timeLeftMs(run, T0 + 9_999_999)).toBeNull();
    expect(tickRun(run, T0 + 9_999_999, Math.random).phase).toBe('playing');
  });

  it('does not count the time paused', () => {
    let run = playing(challenge(30));
    run = pauseRun(run, T0 + 5000);
    expect(elapsedMs(run, T0 + 20000)).toBe(5000);
    expect(tickRun(run, T0 + 60000, Math.random).phase).toBe('playing'); // paused: the clock is stopped
    expect(chordHeard(run, T0 + 20000, Math.random).played).toHaveLength(0);
    run = resumeRun(run, T0 + 20000);
    expect(elapsedMs(run, T0 + 25000)).toBe(10000);
    run = chordHeard(run, T0 + 25000, Math.random);
    expect(run.played[0].changeMs).toBe(10000);
  });

  it('can be left at any time, even during the countdown', () => {
    const early = finishRun(newRun(challenge(), 0), 500);
    expect(early.phase).toBe('result');
    expect(summarize(early).chords).toBe(0);
    expect(summarize(early).avgChangeMs).toBe(0);
    const mid = finishRun(playing(challenge(30)), T0 + 7000);
    expect(mid.endedMs).toBe(7000);
  });

  it('reports changes per minute only after 5 s of play', () => {
    let run = playing(challenge(60));
    run = chordHeard(run, T0 + 2000, Math.random);
    expect(summarize(finishRun(run, T0 + 4000)).perMinute).toBe(0);
    expect(summarize(finishRun(run, T0 + 10000)).perMinute).toBe(6);
  });

  it('uses only the chosen chords and never asks the same one twice at random', () => {
    const config: TrainerConfig = { ...DEFAULT_CONFIG, chordIds: ['Am', 'C'], order: 'random' };
    expect(resolveChords(config).map((c) => c.id)).toEqual(['C', 'Am']);
    let run = tickRun(newRun(config, 0), COUNTDOWN_MS, seeded([0.3]));
    const shown: string[] = [run.chords[run.current].id];
    for (let i = 0; i < 6; i++) {
      run = chordHeard(run, COUNTDOWN_MS + 1000 * (i + 1), seeded([0.7, 0.1, 0.9]));
      shown.push(run.chords[run.current].id);
    }
    for (let i = 1; i < shown.length; i++) expect(shown[i]).not.toBe(shown[i - 1]);
  });
});

describe('ChordRecognizer', () => {
  it('needs a pick after the chord appeared and HEARD_RUN present analyses in a row', () => {
    const r = new ChordRecognizer();
    r.show(7);
    // the sound of the chord before: present, but no new pick
    for (let t = 1; t <= 10; t++) expect(r.feed(t, 'present', 7)).toBe(false);
    // a new pick, then a verdict that flickers
    expect(r.feed(11, 'present', 8)).toBe(false);
    expect(r.feed(12, 'ambiguous', 8)).toBe(false);
    for (let t = 13; t < 13 + HEARD_RUN - 1; t++) expect(r.feed(t, 'present', 8)).toBe(false);
    expect(r.feed(13 + HEARD_RUN - 1, 'present', 8)).toBe(true);
  });

  it('counts an analysis tick once, however many frames ask', () => {
    const r = new ChordRecognizer();
    r.show(0);
    r.feed(1, 'present', 1);
    r.feed(1, 'present', 1);
    r.feed(1, 'present', 1);
    expect(r.feed(2, 'present', 1)).toBe(false);
    expect(r.feed(3, 'present', 1)).toBe(true);
  });

  it('starts over for the next chord', () => {
    const r = new ChordRecognizer();
    r.show(0);
    r.feed(1, 'present', 1);
    r.feed(2, 'present', 1);
    r.show(1);
    expect(r.feed(3, 'present', 1)).toBe(false);
  });
});
