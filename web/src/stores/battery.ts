import { useSyncExternalStore } from 'react';

/** Battery from Lua (batteryUpdate 0-100, batteryCharging), read by the status bar and About. */
let battery = { level: 100, charging: false };
const listeners = new Set<() => void>();

window.addEventListener('message', (event: MessageEvent<{ action?: string; data?: unknown }>) => {
  const { action, data } = event.data ?? {};
  if (action === 'batteryUpdate') {
    battery = { ...battery, level: Math.min(100, Math.max(0, Number(data) || 0)) };
  } else if (action === 'batteryCharging') {
    battery = { ...battery, charging: !!data };
  } else return;
  listeners.forEach((listener) => listener());
});

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useBattery = () => useSyncExternalStore(subscribe, () => battery);
