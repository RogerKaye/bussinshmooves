/**
 * Lightweight procedural Web Audio synthesizer for crisp arcade SFX.
 * Unlocks automatically on the user's first pointer/keyboard interaction (mobile-safe).
 */
class SoundManager {
  private ctx: AudioContext | null = null;
  public muted = false;

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    delay = 0
  ): void {
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playShoot(): void {
    this.playTone(260, 580, 0.1, 'triangle', 0.14);
  }

  playBounce(): void {
    this.playTone(520, 380, 0.05, 'sine', 0.09);
  }

  playSnap(): void {
    this.playTone(190, 120, 0.07, 'sine', 0.12);
  }

  playPop(count: number): void {
    const notes = Math.min(count, 6);
    for (let i = 0; i < notes; i++) {
      const base = 420 + i * 95;
      this.playTone(base, base * 1.35, 0.09, 'sine', 0.14, i * 0.04);
    }
  }

  playDrop(count: number): void {
    const notes = Math.min(count, 5);
    for (let i = 0; i < notes; i++) {
      this.playTone(640 - i * 65, 220, 0.14, 'triangle', 0.1, i * 0.045);
    }
  }

  playSwap(): void {
    this.playTone(340, 480, 0.06, 'sine', 0.08);
  }

  playCeilingDrop(): void {
    this.playTone(140, 75, 0.22, 'sawtooth', 0.08);
  }

  playWin(): void {
    const melody = [523.25, 659.25, 783.99, 1046.5];
    melody.forEach((freq, i) => {
      this.playTone(freq, freq, 0.18, 'triangle', 0.14, i * 0.09);
    });
  }

  playLose(): void {
    const melody = [392, 349.23, 311.13, 261.63];
    melody.forEach((freq, i) => {
      this.playTone(freq, freq * 0.92, 0.22, 'sawtooth', 0.09, i * 0.12);
    });
  }
}

export const sound = new SoundManager();
