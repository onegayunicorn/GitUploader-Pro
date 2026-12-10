export class Oscillator {
  constructor({ frequency = 440, amplitude = 0.15, waveform = 'sine' } = {}) {
    this.phase = 0;
    this.set({ frequency, amplitude, waveform });
  }

  set({ frequency, amplitude, waveform } = {}) {
    if (frequency !== undefined) {
      const value = Number(frequency);
      if (!Number.isFinite(value) || value < 20 || value > 20000) throw new RangeError('Frequency must be between 20 and 20000 Hz.');
      this.frequency = value;
    }
    if (amplitude !== undefined) {
      const value = Number(amplitude);
      if (!Number.isFinite(value) || value < 0 || value > 1) throw new RangeError('Amplitude must be between 0 and 1.');
      this.amplitude = value;
    }
    if (waveform !== undefined) {
      if (!['sine', 'triangle', 'square', 'sawtooth'].includes(waveform)) throw new RangeError('Choose a supported waveform.');
      this.waveform = waveform;
    }
  }

  tick(seconds) {
    const dt = Number(seconds);
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Time step must be a non-negative number.');
    this.phase = (this.phase + 2 * Math.PI * this.frequency * dt) % (2 * Math.PI);
    const cycle = this.phase / (2 * Math.PI);
    const sample = this.waveform === 'square' ? (cycle < 0.5 ? 1 : -1)
      : this.waveform === 'triangle' ? 1 - 4 * Math.abs(cycle - 0.5)
        : this.waveform === 'sawtooth' ? 2 * cycle - 1 : Math.sin(this.phase);
    return sample * this.amplitude;
  }

  toJSON() {
    return { frequency: this.frequency, amplitude: this.amplitude, waveform: this.waveform };
  }
}
