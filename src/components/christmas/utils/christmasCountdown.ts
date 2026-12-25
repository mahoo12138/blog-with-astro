/**
 * December-only Christmas countdown logic.
 * Strictly hidden in January through November; activates automatically every December.
 */

export type CountdownPhase = 'hidden' | 'countdown' | 'eve' | 'christmas' | 'post-christmas';

export interface ChristmasCountdownState {
  visible: boolean;
  phase: CountdownPhase;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  year: number;
  headline: string;
  shortLabel: string;
}

export function padTwo(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(2, '0');
}

export function getChristmasCountdown(now: Date = new Date()): ChristmasCountdownState {
  const year = now.getFullYear();

  // Month is 0-indexed: 11 === December.
  if (now.getMonth() !== 11) {
    return {
      visible: false,
      phase: 'hidden',
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      year,
      headline: '',
      shortLabel: '',
    };
  }

  const dayOfMonth = now.getDate();

  if (dayOfMonth === 25) {
    return {
      visible: true,
      phase: 'christmas',
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      year,
      headline: 'Merry Christmas · Today Is Our Day',
      shortLabel: 'Merry Christmas',
    };
  }

  if (dayOfMonth > 25) {
    return {
      visible: true,
      phase: 'post-christmas',
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      year,
      headline: 'Merry Christmas · Winter of Light',
      shortLabel: 'Season of Light',
    };
  }

  const target = new Date(year, 11, 25, 0, 0, 0, 0);
  const diffMs = Math.max(0, target.getTime() - now.getTime());
  const totalSeconds = Math.floor(diffMs / 1000);

  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const isEve = dayOfMonth === 24;

  return {
    visible: true,
    phase: isEve ? 'eve' : 'countdown',
    days,
    hours,
    minutes,
    seconds,
    year,
    headline: isEve ? 'Christmas Eve · Until Midnight' : 'Until Christmas Day',
    shortLabel: isEve ? 'Christmas Eve' : 'Until Christmas',
  };
}
