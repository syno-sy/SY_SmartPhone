import { useSyncExternalStore } from 'react';

/**
 * Apps that only come in dark mode turn this on while they are in front; the phone then shows
 * dark whatever the saved theme (App.tsx), so its sheets and dialogs are dark too.
 */
let holders = 0;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useDarkOnly = () => useSyncExternalStore(subscribe, () => holders > 0);

/** Holds dark mode; call the returned function to let go. */
export function holdDarkOnly() {
  holders++;
  listeners.forEach((listener) => listener());
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    holders--;
    listeners.forEach((listener) => listener());
  };
}
