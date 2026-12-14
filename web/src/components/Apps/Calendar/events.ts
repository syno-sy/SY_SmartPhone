import { useEffect } from 'react';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';

export type Entry = {
  id: string;
  title: string;
  date: string;
  time: string;
  allDay: boolean;
  color: string;
  repeat: string;
  reminder: number;
  note: string;
};
export const dateKey = (day: Date) =>
  [
    day.getFullYear(),
    String(day.getMonth() + 1).padStart(2, '0'),
    String(day.getDate()).padStart(2, '0'),
  ].join('-');
export const start = (entry: Entry, date: string) =>
  new Date(date + 'T' + (entry.allDay ? '00:00' : entry.time));
export function occurs(entry: Entry, date: string) {
  if (date <= entry.date) return date === entry.date;
  switch (entry.repeat) {
    case 'daily':
      return true;
    case 'weekly':
      return new Date(date).getUTCDay() === new Date(entry.date).getUTCDay();
    case 'monthly':
      return date.slice(8) === entry.date.slice(8);
    default:
      return false;
  }
}
export function useCalendarKey() {
  const { phoneAccount } = usePhoneUiConfigStore();
  return 'sy-calendar:' + phoneAccount.number.trim();
}
export function readEntries(key: string): Entry[] {
  const list = JSON.parse(localStorage.getItem(key) ?? '[]');
  if (!Array.isArray(list)) throw new Error('Invalid calendar');
  return list;
}
export function CalendarRunner() {
  const key = useCalendarKey();
  const { t } = useLocales();
  useEffect(() => {
    let minute = -1;
    function check() {
      const now = Math.floor(Date.now() / 60000);
      if (now === minute) return;
      minute = now;
      let entries: Entry[];
      try {
        entries = readEntries(key);
      } catch {
        return;
      }
      for (const e of entries) {
        if (e.reminder < 0) continue;
        const date = dateKey(new Date((now + e.reminder) * 60000));
        if (occurs(e, date) && start(e, date).getTime() === (now + e.reminder) * 60000)
          window.postMessage(
            {
              action: 'phoneNotification',
              data: { appId: 'calendar', title: t('apps.calendar'), message: e.title },
            },
            '*'
          );
      }
    }
    const timer = window.setInterval(check, 5000);
    return () => clearInterval(timer);
  }, [key, t]);
  return null;
}
