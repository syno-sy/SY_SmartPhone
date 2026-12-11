import { useSyncExternalStore } from 'react';
import { fetchNui } from '../utils/fetchNui';

/** Torch on/off, shared by the lock screen and the Control Center. Lua holds the real state. */
let enabled = false;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useTorch = () => useSyncExternalStore(subscribe, () => enabled);

export async function toggleTorch() {
  const desired = !enabled;
  const response = await fetchNui<{ ok?: boolean; enabled?: boolean }>(
    'lockScreen:toggleTorch',
    { enabled: desired },
    { ok: true, enabled: desired }
  ).catch(() => null);
  enabled = response ? !!response.enabled : desired;
  listeners.forEach((listener) => listener());
}
