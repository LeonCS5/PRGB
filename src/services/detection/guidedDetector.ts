// What guided detection knows about the live sound, tick by tick (one tick = one analysis of the engine): the newest
// 4096 samples, the level, and the attacks. The engine fills `window` and calls `feed`; the judge reads the result.
import { GUIDED_WINDOW } from './expectedPitch';
import { ONSET_FFT_SIZE, OnsetDetector } from './onsetFlux';

// Below this level (RMS) nothing is confirmed: the floor of the sound card. The blind detector needs 0.01; knowing the
// note to look for, a quiet one is still found
export const GUIDED_GATE_RMS = 0.0015;
// The same attack rule as the blind path (audioEngine), for a pick that jumps in level
const ATTACK_MIN_RMS = 0.02;
const ATTACK_QUIET_RMS = 0.01;
const ATTACK_RISE = 1.3;
// Analyses that must pass between two attacks
export const GUIDED_ATTACK_DEBOUNCE = 3;

// Ids are never reused, across players, restarts and runs, so a spent attack can't be mistaken for a new one
let attackCounter = 0;
let changeCounter = 0;
export const nextAttackId = (): number => ++attackCounter;
export const nextChangeId = (): number => ++changeCounter;

export class GuidedDetector {
  /** The newest GUIDED_WINDOW samples (more when a longer window was asked for), the newest last. The engine writes them; `feed` takes the DC offset out. */
  readonly window: Float32Array<ArrayBuffer>;
  readonly sampleRate: number;
  /** Level (RMS) of the newest 2048 samples: the window the blind path measures, so the attack rule is the same. */
  rms = 0;
  /** Counts every analysis; the judge verifies a note once per tick. */
  tickId = 0;
  tickPerfMs = 0;
  attackId = 0;
  /** `performance.now()` of the tick that found the attack; -Infinity until there is one. */
  attackPerfMs = -Infinity;
  private previousRms = 0;
  private sinceAttack = GUIDED_ATTACK_DEBOUNCE;
  private readonly onset: OnsetDetector;

  constructor(sampleRate: number, windowSize: number = GUIDED_WINDOW) {
    this.sampleRate = sampleRate;
    this.window = new Float32Array(Math.max(GUIDED_WINDOW, windowSize));
    this.onset = new OnsetDetector(sampleRate);
  }

  reset(): void {
    this.rms = 0;
    this.previousRms = 0;
    this.sinceAttack = GUIDED_ATTACK_DEBOUNCE;
    this.attackPerfMs = -Infinity;
    this.onset.reset();
  }

  /** One analysis of the samples in `window`; `perfNowMs` is `performance.now()` when they were read. */
  feed(perfNowMs: number): void {
    const w = this.window;
    let sum = 0;
    for (let i = 0; i < w.length; i++) sum += w[i];
    const mean = sum / w.length;
    for (let i = 0; i < w.length; i++) w[i] -= mean;
    const start = w.length - ONSET_FFT_SIZE;
    let squares = 0;
    for (let i = start; i < w.length; i++) squares += w[i] * w[i];
    const rms = Math.sqrt(squares / ONSET_FFT_SIZE);
    this.rms = rms;
    this.tickId++;
    this.tickPerfMs = perfNowMs;

    const spectralOnset = this.onset.update(w, start);
    const levelJump = rms >= ATTACK_MIN_RMS && (this.previousRms < ATTACK_QUIET_RMS || rms > this.previousRms * ATTACK_RISE);
    this.previousRms = rms;
    this.sinceAttack = Math.min(this.sinceAttack + 1, GUIDED_ATTACK_DEBOUNCE);
    if ((levelJump || (spectralOnset && rms >= GUIDED_GATE_RMS)) && this.sinceAttack >= GUIDED_ATTACK_DEBOUNCE) {
      this.attackId = nextAttackId();
      this.sinceAttack = 0;
      this.attackPerfMs = perfNowMs;
    }
  }
}
