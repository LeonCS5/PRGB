// 16-bit PCM WAV: the format of the test recording. Pure functions, so they can be tested without a browser.

export const WAV_HEADER_BYTES = 44;

// Float samples (-1..1) to 16-bit integers, clipped
export const floatToInt16 = (input: Float32Array, output: Int16Array = new Int16Array(input.length)): Int16Array => {
  for (let index = 0; index < input.length; index++) {
    const clipped = Math.max(-1, Math.min(1, input[index]));
    output[index] = clipped < 0 ? Math.round(clipped * 0x8000) : Math.round(clipped * 0x7fff);
  }
  return output;
};

export const int16ToFloat = (input: Int16Array): Float32Array => {
  const output = new Float32Array(input.length);
  for (let index = 0; index < input.length; index++) output[index] = input[index] / (input[index] < 0 ? 0x8000 : 0x7fff);
  return output;
};

const writeText = (view: DataView, offset: number, text: string): void => {
  for (let index = 0; index < text.length; index++) view.setUint8(offset + index, text.charCodeAt(index));
};

export const wavHeader = (frames: number, sampleRate: number, channels: number): Uint8Array => {
  const dataBytes = frames * channels * 2;
  const header = new Uint8Array(WAV_HEADER_BYTES);
  const view = new DataView(header.buffer);
  writeText(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeText(view, 8, 'WAVE');
  writeText(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // size of the fmt block
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true); // bytes per second
  view.setUint16(32, channels * 2, true); // bytes per frame
  view.setUint16(34, 16, true);
  writeText(view, 36, 'data');
  view.setUint32(40, dataBytes, true);
  return header;
};

// The chunks hold interleaved samples (frame by frame, channel by channel)
export const buildWav = (chunks: readonly Int16Array[], sampleRate: number, channels: number): Uint8Array => {
  let samples = 0;
  for (const chunk of chunks) samples += chunk.length;
  const frames = Math.floor(samples / channels);
  const bytes = new Uint8Array(WAV_HEADER_BYTES + frames * channels * 2);
  bytes.set(wavHeader(frames, sampleRate, channels), 0);
  const view = new DataView(bytes.buffer);
  let offset = WAV_HEADER_BYTES;
  let remaining = frames * channels;
  for (const chunk of chunks) {
    const take = Math.min(chunk.length, remaining);
    for (let index = 0; index < take; index++, offset += 2) view.setInt16(offset, chunk[index], true);
    remaining -= take;
    if (remaining === 0) break;
  }
  return bytes;
};

export interface WavInfo {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  frames: number;
  dataOffset: number;
}

export const parseWav = (bytes: Uint8Array): WavInfo | null => {
  if (bytes.length < WAV_HEADER_BYTES) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (offset: number) => String.fromCharCode(view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3));
  if (text(0) !== 'RIFF' || text(8) !== 'WAVE' || text(12) !== 'fmt ' || text(36) !== 'data') return null;
  if (view.getUint16(20, true) !== 1) return null;
  const channels = view.getUint16(22, true);
  const bitsPerSample = view.getUint16(34, true);
  const dataBytes = view.getUint32(40, true);
  if (channels < 1 || bitsPerSample !== 16 || dataBytes + WAV_HEADER_BYTES > bytes.length) return null;
  return { sampleRate: view.getUint32(24, true), channels, bitsPerSample, frames: dataBytes / (channels * 2), dataOffset: WAV_HEADER_BYTES };
};

// The samples of a WAV this module wrote, as integers
export const wavSamples = (bytes: Uint8Array, info: WavInfo): Int16Array => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const samples = new Int16Array(info.frames * info.channels);
  for (let index = 0; index < samples.length; index++) samples[index] = view.getInt16(info.dataOffset + index * 2, true);
  return samples;
};
