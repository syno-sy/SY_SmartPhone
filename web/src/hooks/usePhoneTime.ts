import { useEffect, useMemo, useState } from 'react';
import { usePhoneUiConfigStore } from '../stores/phoneUiConfig';
import { useNuiEvent } from './useNuiEvent';

type GameTimePayload = {
  hours?: number;
  minutes?: number;
  dayOfWeek?: number;
};

const timeFormats = {
  '12': new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: true }),
  '24': new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: false }),
};
const dateFormats = {
  long: new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }),
  short: new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
};

/** Minute-precision key: the phone shows no seconds, so a new second must not re-render it. */
const minuteOf = (date: Date) => Math.floor(date.getTime() / 60000);

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function formatGameTimeLabel(hours: number, minutes: number, hour12: boolean): string {
  const h = Math.max(0, Math.min(23, Math.floor(hours)));
  const m = String(Math.max(0, Math.min(59, Math.floor(minutes)))).padStart(2, '0');
  if (hour12) return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
  return `${String(h).padStart(2, '0')}:${m}`;
}

function formatGameDateLabel(dayOfWeek: number, short: boolean): string {
  const dayIndex = Math.max(0, Math.min(6, Math.floor(dayOfWeek)));
  const day = WEEKDAYS[dayIndex] ?? 'Unknown';
  return short ? day.slice(0, 3) : day;
}

export function usePhoneTime() {
  const { timeDisplay, timeFormat, dateFormat } = usePhoneUiConfigStore();
  const hour12 = timeFormat === '12';
  const [gameTime, setGameTime] = useState<GameTimePayload>({ hours: 0, minutes: 0, dayOfWeek: 0 });
  const [localDate, setLocalDate] = useState(() => new Date());

  useNuiEvent<GameTimePayload>('gameTimeUpdate', (data) => {
    if (!data || typeof data !== 'object') return;
    const next = {
      hours: typeof data.hours === 'number' ? data.hours : 0,
      minutes: typeof data.minutes === 'number' ? data.minutes : 0,
      dayOfWeek: typeof data.dayOfWeek === 'number' ? data.dayOfWeek : 0,
    };
    // Same state object keeps React from re-rendering every reader on each Lua tick.
    setGameTime((prev) =>
      prev.hours === next.hours &&
      prev.minutes === next.minutes &&
      prev.dayOfWeek === next.dayOfWeek
        ? prev
        : next
    );
  });

  useEffect(() => {
    if (timeDisplay !== 'local') return;
    const timer = window.setInterval(() => {
      const now = new Date();
      setLocalDate((prev) => (minuteOf(prev) === minuteOf(now) ? prev : now));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [timeDisplay]);

  return useMemo(() => {
    if (timeDisplay === 'game') {
      return {
        hour12,
        timeLabel: formatGameTimeLabel(gameTime.hours ?? 0, gameTime.minutes ?? 0, hour12),
        dateLabel: formatGameDateLabel(gameTime.dayOfWeek ?? 0, dateFormat === 'short'),
        hours: gameTime.hours ?? 0,
        minutes: gameTime.minutes ?? 0,
      };
    }
    return {
      hour12,
      timeLabel: timeFormats[hour12 ? '12' : '24'].format(localDate),
      dateLabel: dateFormats[dateFormat].format(localDate),
      hours: localDate.getHours(),
      minutes: localDate.getMinutes(),
    };
  }, [
    timeDisplay,
    hour12,
    dateFormat,
    gameTime.hours,
    gameTime.minutes,
    gameTime.dayOfWeek,
    localDate,
  ]);
}
