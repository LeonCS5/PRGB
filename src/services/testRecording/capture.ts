// Captures the guitar signal as the detector receives it (after the input trim and the channel choice, before the amp)
// without touching the engine: a second read of the same input, in the same AudioContext, so the audio clock of the
// recording is the clock of the pitch frames. Nothing is played: the capture ends in a silent gain.

import type { CaptureHandle } from './recorder';
import { MAX_RECORDING_SECONDS } from './format';

export interface CaptureRequest {
  context: AudioContext;
  deviceId: string;
  channelMode: 'ch1' | 'ch2' | 'both' | 'duo';
  inputGainDb: number;
}

const WORKLET_PATH = `${import.meta.env.BASE_URL}recorder-worklet.js`;
const SCRIPT_BUFFER = 4096;

const dbToGain = (db: number): number => 10 ** (db / 20);

const MIX_LABEL: Record<CaptureRequest['channelMode'], string> = {
  ch1: 'canal 1',
  ch2: 'canal 2',
  both: 'canais 1 e 2 somados',
  duo: 'duo: canal 1 e canal 2 separados'
};

const openStream = async (deviceId: string): Promise<MediaStream> => {
  const constraints = (id: string): MediaStreamConstraints => ({
    audio: {
      deviceId: id ? { exact: id } : undefined,
      channelCount: { ideal: 2 },
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      sampleRate: { ideal: 48000 }
    },
    video: false
  });
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Este navegador não deixa gravar o som da entrada.');
  try {
    return await navigator.mediaDevices.getUserMedia(constraints(deviceId));
  } catch (error) {
    const missing = error instanceof DOMException && (error.name === 'OverconstrainedError' || error.name === 'NotFoundError');
    if (!deviceId || !missing) throw error;
    return navigator.mediaDevices.getUserMedia(constraints(''));
  }
};

export const startCapture = async (request: CaptureRequest): Promise<CaptureHandle> => {
  const { context, channelMode } = request;
  const channels = channelMode === 'duo' ? 2 : 1;
  const stream = await openStream(request.deviceId);
  const nodes: AudioNode[] = [];
  const release = (): void => {
    for (const node of nodes) { try { node.disconnect(); } catch { /* already disconnected */ } }
    for (const track of stream.getTracks()) track.stop();
  };

  try {
    const source = context.createMediaStreamSource(stream);
    const trim = context.createGain();
    trim.gain.value = dbToGain(request.inputGainDb);
    const splitter = context.createChannelSplitter(2);
    const merger = context.createChannelMerger(channels);
    const silent = context.createGain();
    silent.gain.value = 0;
    nodes.push(source, trim, splitter, merger, silent);

    source.connect(trim);
    trim.connect(splitter);
    // The same routing the detector gets (see audioEngine.connectStream)
    if (channelMode === 'duo') {
      splitter.connect(merger, 0, 0);
      splitter.connect(merger, 1, 1);
    } else if (channelMode === 'ch1') {
      splitter.connect(merger, 0, 0);
    } else if (channelMode === 'ch2') {
      splitter.connect(merger, 1, 0);
    } else {
      splitter.connect(merger, 0, 0);
      splitter.connect(merger, 1, 0);
    }

    const chunks: Int16Array[] = [];
    let frames = 0;
    let firstTime: number | null = null;
    const maxFrames = Math.floor(MAX_RECORDING_SECONDS * context.sampleRate);
    let limit = false;
    let stopped = false;

    const accept = (samples: Int16Array, time: number): void => {
      if (stopped || limit) return;
      const room = maxFrames - frames;
      const available = samples.length / channels;
      const take = Math.min(room, available);
      if (take <= 0) { limit = true; return; }
      if (firstTime === null) firstTime = time;
      chunks.push(take === available ? samples : samples.slice(0, take * channels));
      frames += take;
      if (frames >= maxFrames) limit = true;
    };

    let source_: CaptureHandle['source'] = 'worklet';
    let workletNode: AudioWorkletNode | null = null;
    let script: ScriptProcessorNode | null = null;

    if (context.audioWorklet) {
      try {
        await context.audioWorklet.addModule(WORKLET_PATH);
        workletNode = new AudioWorkletNode(context, 'prgb-recorder', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [1],
          channelCount: channels,
          channelCountMode: 'explicit',
          processorOptions: { channels }
        });
        workletNode.port.onmessage = (event: MessageEvent<{ type: string; time?: number; samples?: Int16Array }>) => {
          if (event.data.type === 'block' && event.data.samples) accept(event.data.samples, event.data.time ?? context.currentTime);
        };
        nodes.push(workletNode);
        merger.connect(workletNode);
        workletNode.connect(silent);
        source_ = 'worklet';
      } catch {
        workletNode = null;
      }
    }
    if (!workletNode) {
      // Browsers without a usable worklet: the older node does the same job on the main thread
      script = context.createScriptProcessor(SCRIPT_BUFFER, channels, 1);
      script.onaudioprocess = (event) => {
        const input = event.inputBuffer;
        const length = input.length;
        const out = new Int16Array(length * channels);
        for (let c = 0; c < channels; c++) {
          const data = input.getChannelData(c);
          for (let i = 0; i < length; i++) {
            const value = Math.max(-1, Math.min(1, data[i]));
            out[i * channels + c] = value < 0 ? value * 0x8000 : value * 0x7fff;
          }
        }
        accept(out, event.playbackTime - length / context.sampleRate);
      };
      nodes.push(script);
      merger.connect(script);
      script.connect(silent);
      source_ = 'script-processor';
    }
    silent.connect(context.destination);

    if (context.state === 'suspended') await context.resume();

    return {
      sampleRate: context.sampleRate,
      channels,
      source: source_,
      mix: MIX_LABEL[channelMode],
      inputTrimDb: request.inputGainDb,
      channelMode,
      chunks: () => chunks,
      frames: () => frames,
      firstSampleTime: () => firstTime,
      limitReached: () => limit,
      stop: () => {
        if (stopped) return;
        // The block still being filled in the worklet is lost: at most 4096 frames (~85 ms) of the end
        stopped = true;
        if (script) script.onaudioprocess = null;
        if (workletNode) workletNode.port.onmessage = null;
        release();
      }
    };
  } catch (error) {
    release();
    throw error;
  }
};
