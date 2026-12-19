import type { CSSProperties } from 'react';
// Free stand-ins for the iPhone lock-screen fonts (SF Pro, SF Pro Rounded, New York, SF Pro Rail), SIL OFL, from @fontsource, latin only; the browser loads a file when a clock uses it.
import '@fontsource/inter/latin-300.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/nunito/latin-300.css';
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-500.css';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/newsreader/latin-300.css';
import '@fontsource/newsreader/latin-400.css';
import '@fontsource/newsreader/latin-500.css';
import '@fontsource/newsreader/latin-600.css';
import '@fontsource/newsreader/latin-700.css';
import '@fontsource/saira-stencil-one/latin-400.css';

/** The lock-screen clock's look, picked in Wallpaper > Font & Color. server/functions.lua checks the same values. */
export type LockClockFont = 'classic' | 'rounded' | 'serif' | 'stencil';
export type LockClock = { font: LockClockFont; weight: number; color: string };

export const LOCK_CLOCK_FONTS: readonly LockClockFont[] = [
  'classic',
  'rounded',
  'serif',
  'stencil',
];
/** 300–700: the weights bundled for Classic, Rounded and Serif. */
export const LOCK_CLOCK_WEIGHTS = [300, 400, 500, 600, 700] as const;
export const LOCK_CLOCK_COLORS = [
  '#ffffff',
  '#f9a8d4',
  '#a5b4fc',
  '#99f6e4',
  '#a7f3d0',
  '#fde68a',
] as const;
export const DEFAULT_LOCK_CLOCK: LockClock = { font: 'classic', weight: 500, color: '#ffffff' };

const FAMILIES: Record<LockClockFont, string> = {
  classic: 'Inter, Roboto, sans-serif',
  rounded: 'Nunito, Quicksand, Roboto, sans-serif',
  serif: 'Newsreader, Georgia, serif',
  stencil: "'Saira Stencil One', Roboto, sans-serif",
};

/** Stencil comes in one weight only: the weight slider does nothing for it. */
export const singleWeight = (font: LockClockFont) => font === 'stencil';

export function normalizeLockClock(
  value: unknown,
  fallback: LockClock = DEFAULT_LOCK_CLOCK
): LockClock {
  const record = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const font = LOCK_CLOCK_FONTS.includes(record.font as LockClockFont)
    ? (record.font as LockClockFont)
    : fallback.font;
  const weight = LOCK_CLOCK_WEIGHTS.includes(record.weight as (typeof LOCK_CLOCK_WEIGHTS)[number])
    ? (record.weight as number)
    : fallback.weight;
  const color =
    typeof record.color === 'string' && /^#[0-9a-f]{6}$/i.test(record.color)
      ? record.color.toLowerCase()
      : fallback.color;
  return { font, weight, color };
}

/** Font, weight and colour for the clock and date text. */
export function lockClockStyle(clock: LockClock): CSSProperties {
  return {
    fontFamily: FAMILIES[clock.font],
    fontWeight: singleWeight(clock.font) ? 400 : clock.weight,
    color: clock.color,
  };
}
