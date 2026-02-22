import { useEffect, useMemo, useState } from 'react';
import { useNuiEvent } from './useNuiEvent';
import { usePhoneUiConfigStore } from '../stores/phoneUiConfig';

type GameTimePayload = {
  hours?: number;
  minutes?: number;
  seconds?: number;
  dayOfWeek?: number;
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function formatGameTimeLabel(hours: number, minutes: number): string {
  const h = Math.max(0, Math.min(23, Math.floor(hours)));
  const m = Math.max(0, Math.min(59, Math.floor(minutes)));
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatGameDateLabel(dayOfWeek: number): string {
  const dayIndex = Math.max(0, Math.min(6, Math.floor(dayOfWeek)));
  return WEEKDAYS[dayIndex] ?? 'Unknown';
}

export function usePhoneTime() {
  const { timeDisplay } = usePhoneUiConfigStore();
  const [gameTime, setGameTime] = useState<GameTimePayload>({ hours: 0, minutes: 0, dayOfWeek: 0 });
  const [localDate, setLocalDate] = useState(() => new Date());

  useNuiEvent<GameTimePayload>('gameTimeUpdate', (data) => {
    if (data && typeof data === 'object') {
      setGameTime({
        hours: typeof data.hours === 'number' ? data.hours : 0,
        minutes: typeof data.minutes === 'number' ? data.minutes : 0,
        seconds: typeof data.seconds === 'number' ? data.seconds : 0,
        dayOfWeek: typeof data.dayOfWeek === 'number' ? data.dayOfWeek : 0,
      });
    }
  });

  useEffect(() => {
    if (timeDisplay !== 'local') return;
    const timer = window.setInterval(() => setLocalDate(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [timeDisplay]);

  return useMemo(() => {
    if (timeDisplay === 'game') {
      return {
        timeLabel: formatGameTimeLabel(gameTime.hours ?? 0, gameTime.minutes ?? 0),
        dateLabel: formatGameDateLabel(gameTime.dayOfWeek ?? 0),
      };
    }
    return {
      timeLabel: new Intl.DateTimeFormat(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(localDate),
      dateLabel: new Intl.DateTimeFormat(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      }).format(localDate),
    };
  }, [timeDisplay, gameTime.hours, gameTime.minutes, gameTime.dayOfWeek, localDate]);
}
