// Neural amp models (.nam) and cabinet impulse responses from the player's own files. Both are read in the
// browser and never leave it, and no model ships with the app. The engine stays out of the bundle and out of
// the network until someone loads a model.

import type { NamModelInfo } from '../vendor/nam-engine/index.js';

export const NEURAL_FILE_MAX_BYTES = 50 * 1024 * 1024;
const TARGET_LOUDNESS_DB = -18; // the level models are normalized to, so changing model doesn't change the volume

// A cabinet impulse response is a fraction of a second to a few seconds; a minutes-long file is a recording, not an
// IR, and convolving it froze the page and broke the sound
export const IR_MAX_SECONDS = 10;
// Shorter than this carries no cabinet to speak of (a click)
export const IR_MIN_SECONDS = 0.02;

export type NeuralFileError =
  | 'too_big'
  | 'not_a_model'
  | 'not_audio'
  | 'ir_too_long'
  | 'ir_too_short'
  | 'engine_unavailable'; // the separate engine file did not load: the connection, not the player's file

export class NeuralFileRefused extends Error {
  readonly code: NeuralFileError;

  constructor(code: NeuralFileError, options?: ErrorOptions) {
    super(code, options);
    this.name = 'NeuralFileRefused';
    this.code = code;
  }
}

/** Refuses what can't be a model before it reaches the audio thread. */
export const checkModelText = (text: string): void => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new NeuralFileRefused('not_a_model', { cause: error });
  }
  const isModel = typeof parsed === 'object' && parsed !== null && 'architecture' in parsed;
  if (!isModel) throw new NeuralFileRefused('not_a_model');
};

export const checkFileSize = (bytes: number): void => {
  if (bytes > NEURAL_FILE_MAX_BYTES) throw new NeuralFileRefused('too_big');
};

/** Refuses an impulse response that is too long or too short to be a cabinet. */
export const checkImpulseDuration = (seconds: number): void => {
  if (seconds > IR_MAX_SECONDS) throw new NeuralFileRefused('ir_too_long');
  if (seconds < IR_MIN_SECONDS) throw new NeuralFileRefused('ir_too_short');
};

/**
 * Length in seconds that a WAV file states in its header (data size over byte rate), or null when the bytes are not
 * a plain RIFF/WAVE or the header does not say. Reads a few bytes and never decodes.
 */
export const impulseSecondsInHeader = (bytes: ArrayBuffer): number | null => {
  if (bytes.byteLength < 44) return null;
  const view = new DataView(bytes);
  const tag = (offset: number) => String.fromCharCode(view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
  let byteRate = 0;
  let offset = 12;
  while (offset + 8 <= bytes.byteLength) {
    const id = tag(offset);
    const size = view.getUint32(offset + 4, true);
    if (id === 'fmt ' && offset + 20 <= bytes.byteLength) byteRate = view.getUint32(offset + 16, true);
    // A stream's data chunk may say 0 or 0xFFFFFFFF; then the size is what is left of the file
    if (id === 'data') {
      const dataSize = size === 0 || size === 0xffffffff ? bytes.byteLength - offset - 8 : size;
      return byteRate > 0 ? dataSize / byteRate : null;
    }
    offset += 8 + size + (size % 2);
  }
  return null;
};

export const modelGainDb =(info: Pick<NamModelInfo, 'hasLoudness' | 'loudness'>): number =>
  info.hasLoudness ? TARGET_LOUDNESS_DB - info.loudness : 0;

/** A model trained at another rate plays at the wrong pitch and tone. -1 means the file doesn't say. */
export const modelRateMatches = (info: Pick<NamModelInfo, 'expectedSampleRate'>, sampleRate: number): boolean =>
  info.expectedSampleRate <= 0 || info.expectedSampleRate === sampleRate;
