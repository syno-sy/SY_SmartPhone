import type { ReactNode } from 'react';
import classes from './Clock.module.css';

type T = (key: string, params?: Record<string, string | number>) => string;

const pad = (value: number) => String(value).padStart(2, '0');

/** "06:45", or "6:45" with "AM" for the 12-hour clock. */
export function clockTime(t: T, hour: number, minute: number, hour12: boolean) {
  if (!hour12) return { time: `${pad(hour)}:${pad(minute)}`, period: '' };
  return {
    time: `${hour % 12 || 12}:${pad(minute)}`,
    period: t(hour < 12 ? 'clock.am' : 'clock.pm'),
  };
}

/** "Weekdays", "Every day" or "Mon, Wed"; empty for a one-off alarm. */
export function repeatText(t: T, days: number[]) {
  const key = days.join();
  if (key === '0,1,2,3,4,5,6') return t('clock.everyDay');
  if (key === '1,2,3,4,5') return t('clock.weekdays');
  if (key === '0,6') return t('clock.weekends');
  return days.map((day) => t(`clock.day${day}`)).join(', ');
}

/** "49 min" or "3 h 5 min". */
export function waitText(t: T, minutes: number) {
  return minutes < 60
    ? t('clock.inMinutes', { count: minutes })
    : t('clock.inHours', { hours: Math.floor(minutes / 60), minutes: minutes % 60 });
}

/** Timer time: "4:05" or "1:02:03", rounded up to the second. */
export function timerText(ms: number) {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Stopwatch time: "01:23.45". */
export function stopwatchText(ms: number) {
  const cs = Math.floor(ms / 10);
  const h = Math.floor(cs / 360000);
  const rest = `${pad(Math.floor(cs / 6000) % 60)}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}`;
  return h ? `${h}:${rest}` : rest;
}

/** codem clk-head: the large title over the list, with its buttons. */
export function ClockHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className={classes.head}>
      <h1>{title}</h1>
      {children && <div className={classes.headActions}>{children}</div>}
    </header>
  );
}

/** codem clk-round: the big Start / Stop / Lap circles. */
export function RoundButton({
  tone,
  disabled,
  onClick,
  children,
}: {
  tone: 'gray' | 'green' | 'red';
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={classes.round}
      data-tone={tone}
      disabled={disabled}
      onClick={onClick}
    >
      <span>{children}</span>
    </button>
  );
}
