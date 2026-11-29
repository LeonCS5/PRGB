// The judge of guided detection: for a pending note it answers with the pitch the player is playing *if it is the
// expected note*, shaped like the pitch the blind detector gives so `judgeNote` (windows, ledger, legato rules, chord
// rules) stays the only place that decides points. Nothing is ever claimed that was not verified in the sound: no
// confirmation, no pitch, and the note stays pending until it is missed.
import type { DetectedPitch } from '../audioEngine';
import type { JudgeContext } from '../scoring';
import { CHORD_READ_DELAY_MS, HIT_EARLY_MS, HIT_LATE_MS, LEGATO_HELD_FRAMES } from '../scoring';
import type { NoteEvent } from '../tabsApi';
import { AttackAttribution } from './attackAttribution';
import { ExpectedPitchVerifier, windowFor } from './expectedPitch';
import { GUIDED_GATE_RMS, nextChangeId, type GuidedDetector } from './guidedDetector';

// How much later than the line a pick may still be taken as the attack of a note, besides the window itself
const ATTACK_SLACK_MS = 30;
// A tick missed by the game's frame is still the same run of confirmations, up to this many ticks apart
const RUN_MAX_TICK_GAP = 2;

/** The moment of the game frame that asks, in the clocks the judge needs. */
export interface GuidedFrame {
  /** Song position (of the lap the note belongs to), ms. */
  positionMs: number;
  /** `performance.now()` of the frame. */
  perfNowMs: number;
  /** Song ms per real ms. */
  speed: number;
}

interface NoteRun {
  tick: number;
  run: number;
  ok: boolean;
  startMs: number;
}

export class GuidedJudge {
  private readonly attribution: AttackAttribution;
  private readonly verifier: ExpectedPitchVerifier;
  private readonly runs = new Map<string, NoteRun>();
  private readonly chordTones = new Map<number, { tones: number[]; classes: number[] }>();
  private readonly pitch: DetectedPitch = {
    frequency: 0, midiNote: 0, noteName: '', cents: 0, clarity: 1, volume: 1, attackId: 0, changeId: undefined, heldFrames: 2
  };

  private readonly detector: GuidedDetector;

  constructor(notes: readonly NoteEvent[], detector: GuidedDetector) {
    this.detector = detector;
    this.attribution = new AttackAttribution(notes);
    this.verifier = new ExpectedPitchVerifier(detector.sampleRate);
    for (const note of notes) {
      if (!note.chord) continue;
      const tones = notes.filter((other) => other.timeMs === note.timeMs).map((other) => other.midiNote);
      this.chordTones.set(note.timeMs, { tones, classes: [...new Set(tones.map((midi) => midi % 12))] });
    }
  }

  /**
   * The pitch to judge `note` with, or null while the expected note is not confirmed in the sound. The returned object
   * is reused: `judgeNote` and the ledger read it at once and keep nothing of it.
   */
  pitchFor(note: NoteEvent, context: JudgeContext | undefined, timeDiffMs: number, frame: GuidedFrame): DetectedPitch | null {
    const detector = this.detector;
    if (detector.tickId === 0 || detector.rms < GUIDED_GATE_RMS) return null;
    // Far from the line nothing needs reading yet (a chord is read later than a note)
    if (timeDiffMs > HIT_EARLY_MS + CHORD_READ_DELAY_MS + 2 * ATTACK_SLACK_MS) return null;

    const state = this.confirm(note, frame);
    if (!state.ok) return null;

    const pitch = this.pitch;
    pitch.frequency = note.freqHz;
    pitch.midiNote = note.midiNote;
    pitch.stringEstimate = note.string;
    pitch.fretEstimate = note.fret;
    if (context?.requirement === 'pitch-change') {
      // Reached without a pick: confirmed in two analyses in a row, and the start of that run is its change of note
      if (state.run < LEGATO_HELD_FRAMES || !this.attribution.isNearest(note, state.startMs)) return null;
      pitch.attackId = detector.attackId;
      pitch.changeId = nextChangeId();
      pitch.heldFrames = LEGATO_HELD_FRAMES;
      return pitch;
    }
    // A pick: the attack has to belong to this note (inside its window, and nearer to it than to its neighbours)
    const attackAge = (frame.perfNowMs - detector.attackPerfMs) * frame.speed;
    const atAttack = timeDiffMs + attackAge;
    const limit = (note.chord ? HIT_EARLY_MS + CHORD_READ_DELAY_MS : HIT_EARLY_MS) + ATTACK_SLACK_MS;
    if (!(atAttack <= limit && atAttack >= -HIT_LATE_MS)) return null;
    if (!this.attribution.isNearest(note, frame.positionMs - attackAge)) return null;
    pitch.attackId = detector.attackId;
    pitch.changeId = undefined;
    pitch.heldFrames = undefined;
    return pitch;
  }

  /** To call after a hit on `note` with a pick: teaches how late the player's attacks arrive. */
  recordHit(note: NoteEvent, context: JudgeContext | undefined, frame: GuidedFrame): void {
    if (note.chord || context?.requirement === 'pitch-change') return;
    const attackAge = (frame.perfNowMs - this.detector.attackPerfMs) * frame.speed;
    if (Number.isFinite(attackAge)) this.attribution.recordHit(note, frame.positionMs - attackAge);
  }

  /** Forget the runs of notes: a new run of the same song starts clean. */
  reset(): void {
    this.runs.clear();
  }

  // Confirms the note once per analysis tick, however many game frames ask, and counts the confirmations in a row
  private confirm(note: NoteEvent, frame: GuidedFrame): NoteRun {
    const detector = this.detector;
    let state = this.runs.get(note.id);
    if (!state) {
      state = { tick: -1, run: 0, ok: false, startMs: 0 };
      this.runs.set(note.id, state);
    }
    if (state.tick === detector.tickId) return state;
    const previousTick = state.tick;
    let ok: boolean;
    if (note.chord) {
      const target = this.chordTones.get(note.timeMs);
      ok = !!target && this.verifier.verifyChord(detector.window, detector.tickId, target.tones, target.classes);
    } else {
      ok = this.verifier.verifyNote(detector.window, windowFor(note.freqHz, detector.sampleRate), note.freqHz);
    }
    const continuing = state.ok && previousTick >= 0 && detector.tickId - previousTick <= RUN_MAX_TICK_GAP;
    state.run = ok ? (continuing ? state.run + 1 : 1) : 0;
    if (ok && state.run === 1) {
      const tickAge = (frame.perfNowMs - detector.tickPerfMs) * frame.speed;
      state.startMs = frame.positionMs - tickAge;
    }
    state.ok = ok;
    state.tick = detector.tickId;
    return state;
  }
}
