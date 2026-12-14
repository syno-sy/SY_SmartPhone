import { useSyncExternalStore } from 'react';
import { appDefaults, resolveAppId } from '../appConfig';
import { fetchNui } from '../utils/fetchNui';
import { isEnvBrowser } from '../utils/misc';

const MAX_LOCKSCREEN_NOTIFICATIONS = 30;

export type PhoneNotificationEntry = {
  id: string;
  title: string;
  message: string;
  iconUrl?: string;
  appId: string | null;
  createdAt: number;
  /** Phone clock when it arrived (game or local time); older entries have none. */
  time?: string;
};

let notifications: PhoneNotificationEntry[] = [];
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

let pending = Promise.resolve();
function sync(task: () => Promise<void>) {
  if (isEnvBrowser()) return;
  pending = pending.then(task).catch(() => {});
}

export function loadPhoneNotifications() {
  const before = notifications;
  sync(async () => {
    const response = await fetchNui<{ ok: boolean; items: PhoneNotificationEntry[] }>(
      'phoneNotification:list'
    );
    if (!response.ok) return;
    const incoming = notifications.filter((item) => !before.includes(item));
    const removed = new Set(
      before.filter((item) => !notifications.includes(item)).map((item) => item.id)
    );
    const saved = (Array.isArray(response.items) ? response.items : [])
      .map((item) => ({ ...item, appId: resolveAppId(item.appId) }))
      .filter((item) => appDefaults(item.appId)?.notification !== false);
    notifications = [
      ...incoming,
      ...saved.filter(
        (item) => !removed.has(item.id) && !incoming.some((next) => next.id === item.id)
      ),
    ].slice(0, MAX_LOCKSCREEN_NOTIFICATIONS);
    emit();
  });
}

export function upsertPhoneNotification(entry: PhoneNotificationEntry) {
  notifications = [entry, ...notifications.filter((item) => item.id !== entry.id)].slice(
    0,
    MAX_LOCKSCREEN_NOTIFICATIONS
  );
  sync(() => fetchNui<void>('phoneNotification:save', entry));
  emit();
}

export function removePhoneNotification(id: string) {
  const next = notifications.filter((notification) => notification.id !== id);
  if (next.length === notifications.length) return;
  sync(() => fetchNui<void>('phoneNotification:dismiss', { id }));
  notifications = next;
  emit();
}

export function clearPhoneNotifications() {
  if (notifications.length === 0) return;
  sync(() => fetchNui<void>('phoneNotification:dismiss', { all: true }));
  notifications = [];
  emit();
}

export function usePhoneNotifications() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => notifications,
    () => notifications
  );
}
