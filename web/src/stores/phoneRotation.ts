import { useSyncExternalStore } from 'react';

/** Phone rotation in degrees: 0, 90 (clockwise) or -90. Only the camera turns the phone. */
let rotation = 0;
const listeners = new Set<() => void>();

export function setPhoneRotation(next: number) {
  const value = Math.max(-90, Math.min(90, next));
  if (value === rotation) return;
  rotation = value;
  listeners.forEach((listener) => listener());
}

export const getPhoneRotation = () => rotation;

export const usePhoneRotation = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => rotation
  );
