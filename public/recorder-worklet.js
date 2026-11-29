// Worklet of the test recorder ("Gravar teste"): copies the guitar signal into blocks of 16-bit samples and hands
// them to the page. It never writes to its output, so it cannot change what is heard. Nothing leaves the device.
class PrgbRecorderProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const channels = (options && options.processorOptions && options.processorOptions.channels) || 1;
    this.channels = channels;
    this.blockFrames = 4096;
    this.buffer = new Int16Array(this.blockFrames * channels);
    this.filled = 0;
    this.blockStart = 0;
    this.active = true;
    this.port.onmessage = (event) => {
      if (event.data === 'flush') {
        this.flush();
        this.active = false;
        this.port.postMessage({ type: 'flushed' });
      }
    };
  }

  flush() {
    if (this.filled === 0) return;
    const samples = this.buffer.slice(0, this.filled * this.channels);
    this.port.postMessage({ type: 'block', time: this.blockStart, samples }, [samples.buffer]);
    this.filled = 0;
  }

  process(inputs) {
    if (!this.active) return false;
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const frames = input[0].length;
    for (let i = 0; i < frames; i++) {
      if (this.filled === 0) this.blockStart = currentTime + i / sampleRate;
      for (let c = 0; c < this.channels; c++) {
        const channel = input[c] || input[0];
        const value = Math.max(-1, Math.min(1, channel[i]));
        this.buffer[this.filled * this.channels + c] = value < 0 ? value * 0x8000 : value * 0x7fff;
      }
      this.filled++;
      if (this.filled === this.blockFrames) this.flush();
    }
    return true;
  }
}

registerProcessor('prgb-recorder', PrgbRecorderProcessor);
