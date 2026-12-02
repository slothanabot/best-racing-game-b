// Synthesised sound, no audio files: a wind-and-engine hum that follows speed,
// countdown beeps and a finish jingle. All WebAudio, started on first input.

export class Sound {
  constructor() {
    this.ctx = null;
    this.engine = null;
    this.engineGain = null;
    this.muted = false;
    this.started = false;
  }

  /** Create the audio graph on the first user gesture (browsers require one). */
  start() {
    if (this.started) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
      this.engine = this.ctx.createOscillator();
      this.engine.type = 'sawtooth';
      this.engine.frequency.value = 60;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engine.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engine.start();
      this.started = true;
    } catch {
      this.ctx = null;
    }
  }

  /** Engine pitch and volume follow speed; silent on the title screen. */
  setEngine(speed, racing) {
    if (!this.ctx || !this.engineGain) return;
    const target = this.muted || !racing ? 0 : 0.045 + Math.min(0.05, Math.abs(speed) / 640 * 0.05);
    this.engineGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    this.engine.frequency.setTargetAtTime(55 + Math.abs(speed) * 0.16, this.ctx.currentTime, 0.08);
  }

  /** One short beep: `freq` Hz for `seconds`. */
  beep(freq, seconds = 0.12, when = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.12, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  /** Countdown: low beeps, then a high GO beep. */
  countdownBeep(step) {
    this.beep(step >= 3 ? 880 : 440, 0.18);
  }

  /** Little finish fanfare: four rising notes. */
  fanfare() {
    [523, 659, 784, 1047].forEach((freq, i) => this.beep(freq, 0.22, i * 0.14));
  }
}
