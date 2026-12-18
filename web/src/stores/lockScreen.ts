import { useSyncExternalStore } from 'react';

let test: { masked: boolean } | null = null;

export function useFacePassTest() {
  return useSyncExternalStore(subscribeLockScreen, () => test);
}

export function consumeFacePassTest() {
  test = null;
}

type LockListener = () => void;

const listeners = new Set<LockListener>();

export function requestLockScreen(facePassTest?: { masked: boolean }) {
  test = facePassTest ?? null;
  listeners.forEach((listener) => listener());
}

export function subscribeLockScreen(listener: LockListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
