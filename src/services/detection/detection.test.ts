import { describe, expect, it } from 'vitest';
import { Fft } from './fft';
import { ONSET_FFT_SIZE, OnsetDetector } from './onsetFlux';
import { ExpectedPitchVerifier, GUIDED_WINDOW, midiToHz, windowFor } from './expectedPitch';
import { AttackAttribution, DEFAULT_ARRIVAL_MS } from './attackAttribution';
import { GuidedDetector } from './guidedDetector';
import { GuidedJudge, type GuidedFrame } from './guidedJudge';
import { tallyShadow } from './shadow';
import { buildJudgeContexts, consumeAttack, createAttackLedger, judgeNote, type AttackLedger } from '../scoring';
import type { NoteEvent } from '../tabsApi';

const SR = 48000;
const HOP = SR / 60;

// A plucked string: decaying harmonics with a little inharmonicity, deterministic
function pluck(out: Float32Array, startMs: number, midi: number, amp: number, lengthMs = 1500): void {
  const f0 = midiToHz(midi);
  const start = Math.round((startMs / 1000) * SR);
  const length = Math.min(out.length - start, Math.round((lengthMs / 1000) * SR));
  const harmonics = Math.max(1, Math.min(12, Math.floor(6000 / f0)));
  for (let k = 1; k <= harmonics; k++) {
    const w = (2 * Math.PI * k * f0 * Math.sqrt(1 + 1.2e-4 * k * k)) / SR;
    const gain = amp / Math.pow(k, 1.1) / 1.8;
    const decay = Math.pow(10, -3 / (2.2 / (1 + 0.12 * (k - 1)) * SR));
    let env = gain;
    for (let i = 0; i < length; i++) {
      const attack = Math.min(1, i / (0.0015 * SR));
      out[start + i] += env * attack * Math.sin(w * i + k);
      env *= decay;
    }
  }
}

function silence(ms: number): Float32Array {
  return new Float32Array(Math.ceil((ms / 1000) * SR));
}

// The newest GUIDED_WINDOW samples ending at `endMs`
function windowAt(audio: Float32Array, endMs: number): Float32Array {
  const end = Math.round((endMs / 1000) * SR);
  return audio.subarray(end - GUIDED_WINDOW, end);
}

describe('Fft', () => {
  it('puts a sine in the bin of its frequency', () => {
    const fft = new Fft(2048);
    const input = new Float32Array(2048);
    const bin = 100;
    for (let i = 0; i < 2048; i++) input[i] = Math.sin((2 * Math.PI * bin * i) / 2048);
    const out = new Float64Array(1024);
    fft.powerSpectrum(input, 0, out);
    let best = 0;
    for (let k = 1; k < 1024; k++) if (out[k] > out[best]) best = k;
    expect(best).toBe(bin);
  });

  it('refuses a size that is not a power of two', () => {
    expect(() => new Fft(1000)).toThrow(RangeError);
  });
});

describe('windowFor', () => {
  it('holds about four periods of the note, from 1024 to 4096 samples', () => {
    expect(windowFor(midiToHz(40), SR)).toBe(4096); // E2: 4 periods are ~2300 samples, 4096 is the next power of two
    expect(windowFor(midiToHz(64), SR)).toBe(1024); // E4: ~580 samples
    expect(windowFor(midiToHz(30), SR)).toBe(4096); // never above the window the engine keeps
    expect(windowFor(midiToHz(100), SR)).toBe(1024);
  });
});

describe('ExpectedPitchVerifier', () => {
  const verifier = new ExpectedPitchVerifier(SR);
  const heard = (midi: number, db = -18): Float32Array => {
    const audio = silence(400);
    pluck(audio, 20, midi, Math.pow(10, db / 20));
    return audio;
  };
  const check = (played: number, expected: number, db?: number): boolean => {
    const audio = heard(played, db);
    const window = Float32Array.from(windowAt(audio, 300));
    return verifier.verifyNote(window, windowFor(midiToHz(expected), SR), midiToHz(expected));
  };

  it('confirms the expected note, high and low and weak', () => {
    for (const midi of [40, 45, 52, 60, 64, 72, 79]) expect(check(midi, midi)).toBe(true);
    expect(check(60, 60, -40)).toBe(true);
  });

  it('does not confirm a note a semitone or a tone away, nor silence', () => {
    for (const midi of [45, 52, 60, 67]) {
      expect(check(midi + 1, midi)).toBe(false);
      expect(check(midi - 1, midi)).toBe(false);
      expect(check(midi + 2, midi)).toBe(false);
    }
    const quiet = Float32Array.from(windowAt(silence(400), 300));
    expect(verifier.verifyNote(quiet, 2048, midiToHz(60))).toBe(false);
  });

  it('takes the same note an octave below as the note, as the judge does', () => {
    expect(check(48, 60)).toBe(true);
  });

  it('tells a major chord from a minor one by the third', () => {
    const tones = (root: number, minor: boolean) => [0, 7, 12, minor ? 15 : 16, 19].map((i) => root + i);
    const strum = (chord: number[]): Float32Array => {
      const audio = silence(500);
      chord.forEach((midi, i) => pluck(audio, 20 + i * 10, midi, 0.12));
      return Float32Array.from(windowAt(audio, 400));
    };
    const expectedMajor = tones(45, false);
    const classes = [...new Set(expectedMajor.map((m) => m % 12))];
    expect(verifier.verifyChord(strum(tones(45, false)), 1, expectedMajor, classes)).toBe(true);
    expect(verifier.verifyChord(strum(tones(45, true)), 2, expectedMajor, classes)).toBe(false);
    expect(verifier.verifyChord(strum(tones(47, false)), 3, expectedMajor, classes)).toBe(false);
  });
});

describe('OnsetDetector', () => {
  const run = (audio: Float32Array): number[] => {
    const detector = new OnsetDetector(SR);
    const onsets: number[] = [];
    for (let end = 2048; end < audio.length; end += HOP) {
      if (detector.update(audio, end - ONSET_FFT_SIZE)) onsets.push(Math.round((end / SR) * 1000));
    }
    return onsets;
  };

  it('finds each pick, also of a repeated note whose level does not rise, and stays quiet on a steady sound', () => {
    const audio = silence(2500);
    for (let i = 0; i < 6; i++) pluck(audio, 300 + i * 300, 60, 0.15, 1800);
    const onsets = run(audio);
    for (let i = 0; i < 6; i++) {
      const near = onsets.filter((t) => t >= 300 + i * 300 && t <= 300 + i * 300 + 120);
      expect(near.length).toBeGreaterThan(0);
    }
    // The ring after the last pick makes no onset
    expect(onsets.filter((t) => t > 2200)).toEqual([]);
  });

  it('finds nothing in silence', () => {
    expect(run(silence(1000))).toEqual([]);
  });
});

describe('AttackAttribution', () => {
  const note = (id: string, timeMs: number, extra: Partial<NoteEvent> = {}): NoteEvent => ({
    id, timeMs, durationMs: 200, string: 1, fret: 0, midiNote: 64, freqHz: 329.6, noteName: 'E4', ...extra
  } as NoteEvent);
  const notes = [note('a', 1000), note('b', 1200), note('c', 1400)];

  it('gives an attack to the nearest note, with the usual arrival delay at first', () => {
    const attribution = new AttackAttribution(notes);
    expect(attribution.arrivalMs()).toBe(DEFAULT_ARRIVAL_MS);
    expect(attribution.isNearest(notes[0], 1050)).toBe(true);
    expect(attribution.isNearest(notes[1], 1050)).toBe(false); // nearer to the one before
    expect(attribution.isNearest(notes[1], 1260)).toBe(true);
    expect(attribution.isNearest(notes[0], 1260)).toBe(false);
  });

  it('learns how late the attacks arrive from the hits', () => {
    const attribution = new AttackAttribution(notes);
    for (const n of notes) attribution.recordHit(n, n.timeMs + 90);
    expect(attribution.arrivalMs()).toBe(90);
    // an attack at +100 ms of the first note is still its own, not the second's
    expect(attribution.isNearest(notes[0], 1100)).toBe(true);
  });

  it('ignores the other notes of a chord as neighbours', () => {
    const chord = [note('x', 1000), note('y', 1000, { chordMember: true }), note('z', 1200)];
    const attribution = new AttackAttribution(chord);
    expect(attribution.isNearest(chord[2], 1250)).toBe(true);
  });
});

// The whole thing: a stream of audio, fed tick by tick as the engine does, and the judge asked every tick as the game does
describe('GuidedJudge with the real judging rules', () => {
  const tabNote = (id: string, timeMs: number, midi: number, extra: Partial<NoteEvent> = {}): NoteEvent => ({
    id, timeMs, durationMs: 250, string: 3, fret: midi - 55, midiNote: midi, freqHz: midiToHz(midi), noteName: '', ...extra
  } as NoteEvent);

  interface Outcome { id: string; outcome: string | null }
  const play = (notes: NoteEvent[], audio: Float32Array): Outcome[] => {
    const detector = new GuidedDetector(SR);
    const judge = new GuidedJudge(notes, detector);
    const contexts = buildJudgeContexts(notes);
    const state = new Map<string, string>();
    let ledger: AttackLedger = createAttackLedger();
    for (let end = GUIDED_WINDOW; end < audio.length; end += HOP) {
      const T = (end / SR) * 1000;
      detector.window.set(audio.subarray(end - GUIDED_WINDOW, end));
      detector.feed(T);
      const frame: GuidedFrame = { positionMs: T, perfNowMs: T, speed: 1 };
      for (const note of notes) {
        if (state.has(note.id) || note.chordMember) continue;
        const diff = note.timeMs - T;
        if (diff > 250) break;
        const context = contexts.get(note.id);
        const pitch = judge.pitchFor(note, context, diff, frame);
        const outcome = judgeNote(note, diff, pitch, ledger, context, 1);
        if (outcome === null) continue;
        state.set(note.id, outcome);
        if ((outcome === 'perfect' || outcome === 'good') && pitch) {
          judge.recordHit(note, context, frame);
          ledger = consumeAttack(ledger, pitch.attackId, note.timeMs, pitch.changeId);
        }
      }
    }
    return notes.filter((n) => !n.chordMember).map((n) => ({ id: n.id, outcome: state.get(n.id) ?? null }));
  };

  const song = [tabNote('n1', 1000, 57), tabNote('n2', 1400, 60), tabNote('n3', 1800, 64), tabNote('n4', 2200, 60)];
  const stream = (midis: number[], dbDelay = 30, db = -20): Float32Array => {
    const audio = silence(3200);
    song.forEach((n, i) => pluck(audio, n.timeMs + dbDelay, midis[i], Math.pow(10, db / 20), 380));
    return audio;
  };

  it('hits every note played right, perfect when on time', () => {
    const result = play(song, stream([57, 60, 64, 60]));
    expect(result.map((r) => r.outcome)).toEqual(['perfect', 'perfect', 'perfect', 'perfect']);
  });

  it('hits weak notes the blind detector would never read', () => {
    const result = play(song, stream([57, 60, 64, 60], 30, -40));
    expect(result.every((r) => r.outcome === 'perfect' || r.outcome === 'good')).toBe(true);
  });

  it('misses a note played a semitone away, and the note played right still counts', () => {
    const result = play(song, stream([58, 60, 65, 60]));
    expect(result.map((r) => r.outcome)).toEqual(['miss', 'perfect', 'miss', 'perfect']);
  });

  it('misses every note in silence', () => {
    const result = play(song, silence(3200));
    expect(result.every((r) => r.outcome === 'miss')).toBe(true);
  });

  it('does not let one pick hit two notes, nor a held note hit the repeats after it', () => {
    const repeats = [tabNote('r1', 1000, 60), tabNote('r2', 1200, 60), tabNote('r3', 1400, 60)];
    const audio = silence(2600);
    pluck(audio, 1030, 60, 0.1, 1500); // one pick, ringing through all three
    const result = play(repeats, audio);
    expect(result.map((r) => r.outcome)).toEqual(['perfect', 'miss', 'miss']);
  });

  it('hits a hammer-on only when the new note sounds without a pick', () => {
    const linked = [tabNote('h1', 1000, 57), tabNote('h2', 1300, 59, { hammerOnOrPullOff: true })];
    const played = silence(2400);
    pluck(played, 1030, 57, 0.1, 270);
    pluck(played, 1330, 59, 0.05, 700); // no pick noise, only the note
    expect(play(linked, played).map((r) => r.outcome)).toEqual(['perfect', 'perfect']);
    const held = silence(2400);
    pluck(held, 1030, 57, 0.1, 1400); // the first note keeps ringing: no change of note
    expect(play(linked, held).map((r) => r.outcome)).toEqual(['perfect', 'miss']);
  });

  it('judges a chord by its notes', () => {
    const tones = [45, 52, 57, 61, 64];
    const chord: NoteEvent[] = tones.map((midi, i) => tabNote(`c${i}`, 1000, midi, i === 0
      ? { chord: { label: 'A', rootClass: 9, toneClasses: [...new Set(tones.map((m) => m % 12))] } }
      : { chordMember: true }));
    const right = silence(2400);
    tones.forEach((midi, i) => pluck(right, 1030 + i * 10, midi, 0.1, 700));
    expect(play(chord, right)[0].outcome).toBe('perfect');
    const minor = silence(2400);
    [45, 52, 57, 60, 64].forEach((midi, i) => pluck(minor, 1030 + i * 10, midi, 0.1, 700));
    expect(play(chord, minor)[0].outcome).toBe('miss');
  });
});

describe('tallyShadow', () => {
  it('counts what each path hit', () => {
    expect(tallyShadow([
      { guided: true, blind: true }, { guided: true, blind: false }, { guided: false, blind: true }, { guided: false, blind: false }, { guided: true, blind: false }
    ])).toEqual({ total: 5, both: 1, onlyGuided: 2, onlyBlind: 1, neither: 1 });
  });
});

describe('GuidedDetector', () => {
  it('gives a new, never reused attack id to each pick, and none while a note rings', () => {
    const audio = silence(3000);
    for (let i = 0; i < 4; i++) pluck(audio, 500 + i * 500, 60, 0.15, 1800);
    const a = new GuidedDetector(SR);
    const b = new GuidedDetector(SR);
    const idsOf = (d: GuidedDetector): number[] => {
      const ids = new Set<number>();
      for (let end = GUIDED_WINDOW; end < audio.length; end += HOP) {
        d.window.set(audio.subarray(end - GUIDED_WINDOW, end));
        d.feed((end / SR) * 1000);
        if (d.attackId) ids.add(d.attackId);
      }
      return [...ids];
    };
    const first = idsOf(a);
    const second = idsOf(b);
    expect(first.length).toBe(4);
    expect(second.length).toBe(4);
    expect(Math.min(...second)).toBeGreaterThan(Math.max(...first));
  });
});
