/**
 * Procedural Web Audio Christmas Music Box Synthesizer.
 * Zero external audio files (zero 404s) and strictly user-initiated
 * so browser autoplay policies are always respected.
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
  private masterGain: GainNode | null = null;
  private playing = false;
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
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  private playBellTone(freq: number, durationSec: number, volume: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Warm celesta fundamental (sine)
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    // Delicate music-box crystalline overtone (octave + shimmer)
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);

    const toneGain = this.ctx.createGain();
    toneGain.gain.setValueAtTime(0.0001, now);
    toneGain.gain.linearRampToValueAtTime(volume, now + 0.025);
    toneGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.0001, now);
    overtoneGain.gain.linearRampToValueAtTime(volume * 0.22, now + 0.015);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec * 0.55);

    osc1.connect(toneGain);
    osc2.connect(overtoneGain);
    toneGain.connect(this.masterGain);
    overtoneGain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + durationSec + 0.05);
    osc2.stop(now + durationSec + 0.05);
  }

  private scheduleNext(): void {
    if (!this.playing) return;
    const note = MELODY_SEQUENCE[this.stepIndex % MELODY_SEQUENCE.length];
    this.stepIndex = (this.stepIndex + 1) % MELODY_SEQUENCE.length;

    const durSec = Math.max(1.2, (note.beats * this.beatMs) / 1000 * 1.45);
    this.playBellTone(note.freq * 2, durSec, 0.16);
    if (note.bass) {
      this.playBellTone(note.bass * 2, durSec * 1.3, 0.075);
    }

    this.timerId = window.setTimeout(() => {
      this.scheduleNext();
    }, note.beats * this.beatMs);
  }

  async toggle(): Promise<boolean> {
    if (this.playing) {
      this.stop();
      return false;
    }
    await this.start();
    return this.playing;
  }

  async start(): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (this.playing) return;

    this.playing = true;
    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.linearRampToValueAtTime(0.52, now + 0.65);

    this.scheduleNext();
  }

  stop(): void {
    this.playing = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.45);
    }
  }

  /**
   * Subtle crystalline sparkle chime when opening a memory or tapping the crown star
   * (only sounds if user already enabled audio).
   */
  playChime(high = false): void {
    if (!this.playing || !this.ctx) return;
    const base = high ? 1046.5 : 880;
    this.playBellTone(base, 1.35, 0.11);
    window.setTimeout(() => {
      if (this.playing) {
        this.playBellTone(base * 1.25, 1.2, 0.08);
      }
    }, 95);
  }

  dispose(): void {
    this.stop();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}

export const musicBox = new ChristmasMusicBox();
