// Reads the provider's raw tab JSON into a PrgbScore. This is the only place that touches raw keys; every key it reads
// must be listed in readKeys.ts (a test fails otherwise). Behaviour, arithmetic and failure modes are those of the
// parser it replaced, down to the order floating point sums are made in: the game, the ranking limits and every saved
// record depend on the same milliseconds. Pure TypeScript, relative imports only, with the .ts extension.

import type { SongMeta } from '../tabNormalizer.ts';
import { TICKS_PER_WHOLE, type PrgbScore, type ScoreBeat, type ScoreBeatMark, type ScoreMeasure, type ScoreNote } from './types.ts';

const ticksOf = (num: number, den: number): number => Math.round((TICKS_PER_WHOLE * num) / den);

/**
 * Raw measure/beat hierarchy of one track -> PrgbScore.
 * `any` on purpose: the JSON is reverse-engineered and untyped; fields are checked where they are read.
 */
export function parseRawTab(rawTab: any, songMeta: SongMeta, trackIndex: number): PrgbScore {
  const track = songMeta.tracks[trackIndex] || songMeta.tracks[0];
  const tuning: number[] = rawTab.tuning || track?.tuning || [64, 59, 55, 50, 45, 40];
  const stringCount = tuning.length;

  // Tempo automation map: measure index -> bpm
  const tempoMap = new Map<number, number>();
  let currentBpm = 120;
  if (rawTab.automations?.tempo && Array.isArray(rawTab.automations.tempo)) {
    for (const t of rawTab.automations.tempo) {
      tempoMap.set(t.measure, t.bpm);
      if (t.measure === 0) currentBpm = t.bpm;
    }
  }
  const initialBpm = currentBpm;

  const scoreMeasures: ScoreMeasure[] = [];
  let currentTimeMs = 0;
  let currentTick = 0;
  const beatGrid: ScoreBeatMark[] = [];
  // Raw tabs only repeat the signature on measures where it changes
  let signature: [number, number] = [4, 4];

  const measures = rawTab.measures || [];

  for (let mIdx = 0; mIdx < measures.length; mIdx++) {
    if (tempoMap.has(mIdx)) {
      currentBpm = tempoMap.get(mIdx)!;
    }

    const measure = measures[mIdx];
    if (Array.isArray(measure.signature) && measure.signature[0] > 0 && measure.signature[1] > 0) {
      signature = [measure.signature[0], measure.signature[1]];
    }
    const voices = measure.voices || [];
    const primaryVoice = voices[0];
    if (!primaryVoice) continue;

    const measureStartMs = currentTimeMs;
    const measureStartTick = currentTick;
    const pulseMs = ((60000 / currentBpm) * 4) / signature[1];
    const scoreBeats: ScoreBeat[] = [];

    const beats = primaryVoice.beats || [];
    for (let bIdx = 0; bIdx < beats.length; bIdx++) {
      const beat = beats[bIdx];

      // Beat duration: [numerator, denominator], e.g. [1, 4] for quarter note, [1, 8] for eighth note
      const [num, den] = beat.duration || [1, 4];
      // At currentBpm: 1 whole note (4/4) = 4 beats = (60000 / BPM) * 4 ms
      const wholeNoteMs = (60000 / currentBpm) * 4;
      // Raw durations already include dots and tuplets (checked against time signatures)
      const beatDurationMs = (wholeNoteMs * num) / den;
      // Grace notes sit just before the next real beat and don't shift the rest of the measure.
      // A run of graces is laid out back from that beat so they keep their written order.
      const isGrace = !!beat.graceNote;
      let graceLeadMs = 0;
      if (isGrace) {
        for (let g = bIdx; g < beats.length && beats[g].graceNote; g++) {
          const [gNum, gDen] = beats[g].duration || [1, 4];
          graceLeadMs += (wholeNoteMs * gNum) / gDen;
        }
      }
      const placedMs = isGrace ? Math.max(0, currentTimeMs - graceLeadMs) : currentTimeMs;

      const scoreNotes: ScoreNote[] = [];
      if (beat.notes && Array.isArray(beat.notes) && !beat.rest) {
        for (const rawNote of beat.notes) {
          if (rawNote.rest) continue;

          // Bend tone follows the source format's units: 100 = full step (2 semitones)
          const bendTone = typeof rawNote.bend?.tone === 'number' ? rawNote.bend.tone : 0;
          scoreNotes.push({
            stringIndex: typeof rawNote.string === 'number' ? rawNote.string : 0,
            fret: typeof rawNote.fret === 'number' ? rawNote.fret : 0,
            tie: !!rawNote.tie,
            hammerOnOrPullOff: !!rawNote.hp,
            slide: rawNote.slide,
            vibrato: !!(rawNote.leftHandVibrato || rawNote.vibrato || beat.vibrato),
            palmMute: !!(beat.palmMute || rawNote.palmMute),
            dead: !!rawNote.dead,
            ghost: !!rawNote.ghost,
            harmonic: typeof rawNote.harmonic === 'string' ? rawNote.harmonic : undefined,
            harmonicFret: rawNote.harmonicFret,
            bendSemitones: bendTone > 0 ? bendTone / 50 : undefined
          });
        }
      }

      scoreBeats.push({
        duration: [num, den],
        ticks: ticksOf(num, den),
        startMs: currentTimeMs,
        durationMs: beatDurationMs,
        startTick: currentTick,
        grace: isGrace,
        placedMs,
        tapping: !!beat.tapping,
        notes: scoreNotes
      });

      if (!isGrace) {
        currentTimeMs += beatDurationMs;
        currentTick += ticksOf(num, den);
      }
    }

    scoreMeasures.push({
      index: mIdx,
      bpm: currentBpm,
      signature: [signature[0], signature[1]],
      startMs: measureStartMs,
      startTick: measureStartTick,
      beats: scoreBeats
    });

    // A short measure (pickup/anacrusis) holds only the last pulses of the bar, so align the
    // pulses to its end; this keeps the grid ordered and the next downbeat accented.
    const fullMeasureMs = signature[0] * pulseMs;
    const shiftMs = Math.min(0, currentTimeMs - measureStartMs - fullMeasureMs);
    for (let pulse = 0; pulse < signature[0]; pulse++) {
      const timeMs = measureStartMs + shiftMs + pulse * pulseMs;
      if (timeMs < measureStartMs - 1) continue;
      beatGrid.push({ timeMs: Math.round(timeMs), accent: pulse === 0 });
    }
  }

  return {
    songId: songMeta.songId,
    title: songMeta.title,
    artist: songMeta.artist,
    trackName: track.name || track.instrument || 'Guitar',
    tuning,
    stringCount,
    initialBpm,
    totalMs: currentTimeMs,
    totalTicks: currentTick,
    measures: scoreMeasures,
    beatGrid
  };
}
