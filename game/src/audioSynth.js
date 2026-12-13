/** Pure offline Web Audio foley synthesizer for Sunstep Bastion. */

export class TacticalAudioSynth {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  playTone(freqStart, freqEnd, duration, type = 'triangle', gainPeak = 0.08, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playMoveStep() {
    this.playTone(170, 115, 0.07, 'triangle', 0.045);
  }

  playSelect() {
    this.playTone(460, 640, 0.075, 'sine', 0.04);
  }

  playUndo() {
    this.playTone(520, 310, 0.09, 'sine', 0.05);
  }

  playImpact(heavy = false) {
    this.playTone(heavy ? 185 : 260, 58, heavy ? 0.2 : 0.13, 'sawtooth', heavy ? 0.11 : 0.075);
    this.playTone(heavy ? 110 : 140, 48, 0.16, 'triangle', 0.08, 0.02);
  }

  playRicochetMiss() {
    this.playTone(1350, 720, 0.11, 'sine', 0.07);
    this.playTone(1920, 980, 0.09, 'triangle', 0.045, 0.03);
  }

  playElementalCombo(kind = 'fire') {
    if (kind === 'shock') {
      this.playTone(880, 320, 0.16, 'sawtooth', 0.065);
      this.playTone(1240, 540, 0.18, 'square', 0.045, 0.04);
    } else {
      this.playTone(220, 95, 0.24, 'sawtooth', 0.085);
      this.playTone(440, 160, 0.2, 'triangle', 0.05, 0.03);
    }
  }

  playTurnChime(isHero) {
    if (isHero) {
      this.playTone(440, 554, 0.14, 'triangle', 0.055);
      this.playTone(554, 659, 0.16, 'triangle', 0.055, 0.09);
    } else {
      this.playTone(280, 196, 0.16, 'sawtooth', 0.045);
    }
  }

  playVictory() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((f, idx) => this.playTone(f, f * 1.01, 0.24, 'triangle', 0.06, idx * 0.09));
  }
}
