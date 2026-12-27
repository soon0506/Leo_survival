/**
 * Web Audio API 절차적 효과음 합성기 (외부 오디오 파일 0개)
 * 첫 사용자 터치/클릭 시 AudioContext를 활성화하며 Safari에서도 안전하게 동작한다.
 */

const MUTE_KEY = 'leo_survival_muted_v1';

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = this._readMute();
    this._lastChopAt = 0;
    this._lastBearAt = 0;
    this._lastPickupAt = 0;
  }

  _readMute() {
    try {
      return localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  }

  isMuted() {
    return this.muted;
  }

  setMuted(value) {
    this.muted = Boolean(value);
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  unlock() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _ready() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  _tone({ freq = 440, endFreq = null, type = 'triangle', duration = 0.08, volume = 0.12, delay = 0 }) {
    const ctx = this._ready();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  playChop() {
    const now = performance.now();
    if (now - this._lastChopAt < 75) return;
    this._lastChopAt = now;
    this._tone({ freq: 210 + Math.random() * 40, endFreq: 95, type: 'square', duration: 0.055, volume: 0.065 });
    this._tone({ freq: 520 + Math.random() * 80, endFreq: 260, type: 'triangle', duration: 0.04, volume: 0.04 });
  }

  playStoneHit() {
    const now = performance.now();
    if (now - this._lastChopAt < 75) return;
    this._lastChopAt = now;
    this._tone({ freq: 680 + Math.random() * 120, endFreq: 310, type: 'triangle', duration: 0.06, volume: 0.07 });
  }

  playBearHit() {
    const now = performance.now();
    if (now - this._lastBearAt < 85) return;
    this._lastBearAt = now;
    this._tone({ freq: 145 + Math.random() * 20, endFreq: 68, type: 'sawtooth', duration: 0.085, volume: 0.06 });
  }

  playDefeat() {
    this._tone({ freq: 340, endFreq: 180, type: 'triangle', duration: 0.1, volume: 0.09 });
    this._tone({ freq: 520, endFreq: 690, type: 'sine', duration: 0.11, volume: 0.07, delay: 0.04 });
  }

  playPickup() {
    const now = performance.now();
    if (now - this._lastPickupAt < 50) return;
    this._lastPickupAt = now;
    this._tone({ freq: 520 + Math.random() * 70, endFreq: 780, type: 'sine', duration: 0.07, volume: 0.07 });
  }

  playPadTick(step = 0) {
    const scale = [330, 370, 415, 494, 554, 659, 740, 831];
    const freq = scale[step % scale.length];
    this._tone({ freq, endFreq: freq * 1.03, type: 'triangle', duration: 0.07, volume: 0.08 });
  }

  playBuild() {
    const notes = [392, 494, 587, 784];
    notes.forEach((n, idx) => {
      this._tone({ freq: n, type: 'triangle', duration: 0.16, volume: 0.11, delay: idx * 0.065 });
    });
  }

  playCash() {
    this._tone({ freq: 880, type: 'sine', duration: 0.08, volume: 0.085 });
    this._tone({ freq: 1175, type: 'sine', duration: 0.14, volume: 0.085, delay: 0.05 });
  }

  playAlert() {
    this._tone({ freq: 620, endFreq: 520, type: 'sawtooth', duration: 0.15, volume: 0.07 });
    this._tone({ freq: 620, endFreq: 520, type: 'sawtooth', duration: 0.15, volume: 0.07, delay: 0.22 });
  }

  playBoost() {
    const notes = [440, 554, 659, 880, 1108];
    notes.forEach((n, idx) => {
      this._tone({ freq: n, type: 'triangle', duration: 0.15, volume: 0.1, delay: idx * 0.055 });
    });
  }

  playError() {
    this._tone({ freq: 210, endFreq: 140, type: 'square', duration: 0.14, volume: 0.07 });
  }

  playVictory() {
    const notes = [523, 659, 784, 659, 1046];
    const delays = [0, 0.11, 0.22, 0.34, 0.46];
    notes.forEach((n, idx) => {
      this._tone({ freq: n, type: 'triangle', duration: idx === 4 ? 0.42 : 0.14, volume: 0.12, delay: delays[idx] });
    });
  }

  playEngineStart() {
    this._tone({ freq: 95, endFreq: 165, type: 'sawtooth', duration: 0.18, volume: 0.06 });
    this._tone({ freq: 165, endFreq: 130, type: 'sawtooth', duration: 0.14, volume: 0.05, delay: 0.16 });
  }

  playRadarPing() {
    this._tone({ freq: 780, endFreq: 1220, type: 'sine', duration: 0.22, volume: 0.08 });
    this._tone({ freq: 1040, endFreq: 680, type: 'sine', duration: 0.32, volume: 0.05, delay: 0.12 });
  }
}

export const sound = new SoundEngine();
