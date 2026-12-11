import { useSyncExternalStore } from 'react';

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

export function upsertPhoneNotification(entry: PhoneNotificationEntry) {
  const existingIndex = notifications.findIndex((notification) => notification.id === entry.id);

  if (existingIndex >= 0) {
    const next = notifications.slice();
    next.splice(existingIndex, 1);
    next.unshift(entry);
    notifications = next.slice(0, MAX_LOCKSCREEN_NOTIFICATIONS);
  } else {
    notifications = [entry, ...notifications].slice(0, MAX_LOCKSCREEN_NOTIFICATIONS);
  }

  emit();
}

export function removePhoneNotification(id: string) {
  const next = notifications.filter((notification) => notification.id !== id);
  if (next.length === notifications.length) return;
  notifications = next;
  emit();
}

export function clearPhoneNotifications() {
  if (notifications.length === 0) return;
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
