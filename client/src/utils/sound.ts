import { loadMuted, saveMuted } from './session';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = loadMuted();

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    saveMuted(this.muted);
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private beep(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.08, delay = 0) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playDeal() {
    this.beep(520, 0.07, 'triangle', 0.06, 0);
    this.beep(660, 0.07, 'triangle', 0.05, 0.05);
  }

  public playChip() {
    this.beep(980, 0.06, 'sine', 0.07, 0);
    this.beep(1320, 0.05, 'sine', 0.05, 0.04);
  }

  public playCheck() {
    this.beep(260, 0.06, 'triangle', 0.08, 0);
    this.beep(240, 0.06, 'triangle', 0.06, 0.07);
  }

  public playFold() {
    this.beep(310, 0.09, 'sine', 0.05, 0);
    this.beep(220, 0.1, 'sine', 0.04, 0.05);
  }

  public playTurn() {
    this.beep(740, 0.08, 'sine', 0.06, 0);
    this.beep(988, 0.11, 'sine', 0.06, 0.08);
  }

  public playWin() {
    this.beep(523.25, 0.12, 'triangle', 0.08, 0);
    this.beep(659.25, 0.12, 'triangle', 0.08, 0.09);
    this.beep(783.99, 0.18, 'triangle', 0.09, 0.18);
    this.beep(1046.5, 0.25, 'triangle', 0.08, 0.28);
  }
}

export const soundEngine = new SoundEngine();
