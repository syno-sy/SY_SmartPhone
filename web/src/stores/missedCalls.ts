import { useSyncExternalStore } from 'react';
import { fetchNui } from '../utils/fetchNui';

// Missed calls shown as a badge on the Phone icon; Lua keeps the count.
let count = 0;
const listeners = new Set<() => void>();

export function setMissedCalls(value: unknown) {
  const next = Math.max(0, Math.floor(Number(value) || 0));
  if (next === count) return;
  count = next;
  listeners.forEach((listener) => listener());
}

export async function loadMissedCalls() {
  const response = await fetchNui<{ count?: number }>(
    'phone:getMissedCalls',
    {},
    { count: 2 }
  ).catch(() => null);
  if (response) setMissedCalls(response.count);
}

export function clearMissedCalls() {
  if (count === 0) return;
  setMissedCalls(0);
  void fetchNui('phone:clearMissedCalls', {}, { ok: true }).catch(() => {});
}

export function useMissedCalls() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => count
  );
}
