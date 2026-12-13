// audio.js — tiny WebAudio synth: every sound is an oscillator, no audio files.
// The context is created lazily on the first user gesture, as browsers require.

export class SoundBox {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  /** Create/resume the context; call from any click or key press. */
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  /** One enveloped tone, optionally sliding to another pitch. */
  tone(freq, seconds, { type = 'sine', gain = 0.16, slideTo = null, delay = 0 } = {}) {
    if (this.muted || !this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    amp.gain.setValueAtTime(0, t0);
    amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(amp).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  step() { this.tone(150 + Math.random() * 40, 0.05, { type: 'triangle', gain: 0.025 }); }
  bump() { this.tone(90, 0.09, { type: 'square', gain: 0.05, slideTo: 60 }); }
  click() { this.tone(660, 0.06, { type: 'triangle', gain: 0.08 }); }
  gem() { [880, 1174, 1568].forEach((f, i) => this.tone(f, 0.16, { gain: 0.1, delay: i * 0.055 })); }
  oil() { this.tone(320, 0.3, { type: 'sine', gain: 0.12, slideTo: 640 }); }
  key() { [587, 880, 1174].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', gain: 0.13, delay: i * 0.09 })); }
  compass() { [523, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.3, { gain: 0.09, delay: i * 0.1 })); }
  unlock() {
    this.tone(196, 0.35, { type: 'square', gain: 0.07, slideTo: 98 });
    this.tone(784, 0.4, { type: 'triangle', gain: 0.12, delay: 0.16 });
    this.tone(1046, 0.5, { type: 'triangle', gain: 0.12, delay: 0.3 });
  }
  trap() { this.tone(220, 0.3, { type: 'sawtooth', gain: 0.1, slideTo: 55 }); }
  hurt() { this.tone(392, 0.35, { type: 'sawtooth', gain: 0.11, slideTo: 130 }); }
  portal() { this.tone(240, 0.45, { type: 'sine', gain: 0.13, slideTo: 1440 }); }
  lowOil() { this.tone(1046, 0.14, { gain: 0.07 }); this.tone(1046, 0.14, { gain: 0.07, delay: 0.2 }); }
  win() {
    [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) =>
      this.tone(f, 0.42, { type: 'triangle', gain: 0.14, delay: i * 0.13 }));
  }
}
