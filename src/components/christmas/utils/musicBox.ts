/**
 * Procedural Web Audio Christmas Music Box & Celestial Chime Synthesizer.
 * Zero external audio files (zero 404s); unlocks synchronously inside user gestures
 * so Chrome, Safari, iOS, and Android all play reliably without autoplay blocks.
 */

interface NoteEvent {
  freq: number;
  beats: number;
  bass?: number;
}

// Gentle music-box arrangement inspired by "Silent Night" in warm C major
const MELODY_SEQUENCE: NoteEvent[] = [
  { freq: 392.0, beats: 1.5, bass: 130.81 }, // G4
  { freq: 440.0, beats: 0.5 },               // A4
  { freq: 392.0, beats: 1.0 },               // G4
  { freq: 329.63, beats: 3.0, bass: 164.81 },// E4

  { freq: 392.0, beats: 1.5, bass: 130.81 }, // G4
  { freq: 440.0, beats: 0.5 },               // A4
  { freq: 392.0, beats: 1.0 },               // G4
  { freq: 329.63, beats: 3.0, bass: 164.81 },// E4

  { freq: 587.33, beats: 2.0, bass: 196.0 }, // D5
  { freq: 587.33, beats: 1.0 },              // D5
  { freq: 493.88, beats: 3.0, bass: 146.83 },// B4

  { freq: 523.25, beats: 2.0, bass: 130.81 },// C5
  { freq: 523.25, beats: 1.0 },              // C5
  { freq: 392.0, beats: 3.0, bass: 164.81 }, // G4

  { freq: 440.0, beats: 2.0, bass: 174.61 }, // A4
  { freq: 440.0, beats: 1.0 },               // A4
  { freq: 523.25, beats: 1.5, bass: 174.61 },// C5
  { freq: 493.88, beats: 0.5 },              // B4
  { freq: 440.0, beats: 1.0 },               // A4

  { freq: 392.0, beats: 1.5, bass: 130.81 }, // G4
  { freq: 440.0, beats: 0.5 },               // A4
  { freq: 392.0, beats: 1.0 },               // G4
  { freq: 329.63, beats: 3.0, bass: 164.81 },// E4

  { freq: 587.33, beats: 2.0, bass: 196.0 }, // D5
  { freq: 587.33, beats: 1.0 },              // D5
  { freq: 659.25, beats: 1.5, bass: 196.0 }, // E5
  { freq: 587.33, beats: 0.5 },              // D5
  { freq: 493.88, beats: 1.0 },              // B4

  { freq: 523.25, beats: 3.0, bass: 130.81 },// C5
  { freq: 659.25, beats: 3.0, bass: 164.81 },// E5
  { freq: 523.25, beats: 1.5, bass: 130.81 },// C5
  { freq: 392.0, beats: 0.5 },               // G4
  { freq: 329.63, beats: 1.0 },              // E4
  { freq: 392.0, beats: 1.5, bass: 196.0 },  // G4
  { freq: 349.23, beats: 0.5 },              // F4
  { freq: 293.66, beats: 1.0 },              // D4
  { freq: 261.63, beats: 4.0, bass: 130.81 },// C4
];

class ChristmasMusicBox {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private playing = false;
  private userMuted = false;
  private stepIndex = 0;
  private timerId: number | null = null;
  private readonly beatMs = 620;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.0001;
      this.musicGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.62;
      this.sfxGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  /**
   * Synchronously creates and resumes AudioContext inside a direct user gesture
   * (such as clicking "Ignite Our Stars" or an astrolabe dial) so subsequent async
   * chimes and music playback are never blocked by Safari/Chrome autoplay rules.
   */
  prime(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  isPlaying(): boolean {
    return this.playing;
  }

  private playBellTone(
    freq: number,
    durationSec: number,
    volume: number,
    target: 'music' | 'sfx' = 'music',
    delaySec = 0
  ): void {
    const dest = target === 'music' ? this.musicGain : this.sfxGain;
    if (!this.ctx || !dest) return;
    const startAt = this.ctx.currentTime + delaySec;

    // Warm celesta fundamental (sine)
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startAt);

    // Delicate music-box crystalline overtone (octave + shimmer)
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, startAt);

    const toneGain = this.ctx.createGain();
    toneGain.gain.setValueAtTime(0.0001, startAt);
    toneGain.gain.linearRampToValueAtTime(volume, startAt + 0.022);
    toneGain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.0001, startAt);
    overtoneGain.gain.linearRampToValueAtTime(volume * 0.24, startAt + 0.014);
    overtoneGain.gain.exponentialRampToValueAtTime(
      0.0001,
      startAt + durationSec * 0.55
    );

    osc1.connect(toneGain);
    osc2.connect(overtoneGain);
    toneGain.connect(dest);
    overtoneGain.connect(dest);

    osc1.start(startAt);
    osc2.start(startAt);
    osc1.stop(startAt + durationSec + 0.05);
    osc2.stop(startAt + durationSec + 0.05);
  }

  private scheduleNext(): void {
    if (!this.playing) return;
    const note = MELODY_SEQUENCE[this.stepIndex % MELODY_SEQUENCE.length];
    this.stepIndex = (this.stepIndex + 1) % MELODY_SEQUENCE.length;

    const durSec = Math.max(1.2, ((note.beats * this.beatMs) / 1000) * 1.45);
    this.playBellTone(note.freq * 2, durSec, 0.17, 'music');
    if (note.bass) {
      this.playBellTone(note.bass * 2, durSec * 1.3, 0.08, 'music');
    }

    this.timerId = window.setTimeout(() => {
      this.scheduleNext();
    }, note.beats * this.beatMs);
  }

  async toggle(): Promise<boolean> {
    if (this.playing) {
      this.userMuted = true;
      this.stop();
      return false;
    }
    this.userMuted = false;
    await this.start();
    return this.playing;
  }

  async start(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return false;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    if (this.playing) return true;

    this.userMuted = false;
    this.playing = true;
    const now = ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setValueAtTime(
      Math.max(0.0001, this.musicGain.gain.value),
      now
    );
    this.musicGain.gain.linearRampToValueAtTime(0.54, now + 0.75);

    this.scheduleNext();
    return true;
  }

  stop(): void {
    this.playing = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (this.ctx && this.musicGain) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(
        Math.max(0.0001, this.musicGain.gain.value),
        now
      );
      this.musicGain.gain.linearRampToValueAtTime(0.0001, now + 0.45);
    }
  }

  /**
   * Soft gilded clockwork tick when turning the Twin Star Astrolabe rings.
   */
  playDialTick(): void {
    if (this.userMuted) return;
    this.prime();
    if (!this.ctx) return;
    this.playBellTone(1174.66, 0.16, 0.045, 'sfx');
  }

  /**
   * Rising twin-starbeam crystalline arpeggio when the two birthdays unlock the sky.
   */
  playUnlockFanfare(): void {
    if (this.userMuted) return;
    this.prime();
    if (!this.ctx) return;
    // Warm Cmaj9 celestial arpeggio rising across the winter sky
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
    notes.forEach((freq, idx) => {
      this.playBellTone(freq, 1.55, 0.095, 'sfx', idx * 0.11);
    });
  }

  /**
   * Subtle crystalline sparkle chime when opening a memory or tapping the crown star.
   * Works immediately on user interaction unless the user explicitly muted audio.
   */
  playChime(high = false): void {
    if (this.userMuted) return;
    this.prime();
    if (!this.ctx) return;
    const base = high ? 1046.5 : 880;
    this.playBellTone(base, 1.35, 0.11, 'sfx', 0);
    this.playBellTone(base * 1.25, 1.25, 0.085, 'sfx', 0.095);
    if (high) {
      this.playBellTone(base * 1.5, 1.45, 0.075, 'sfx', 0.19);
    }
  }

  dispose(): void {
    this.stop();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.musicGain = null;
      this.sfxGain = null;
    }
  }
}

export const musicBox = new ChristmasMusicBox();
