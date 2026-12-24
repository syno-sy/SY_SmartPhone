import { useSyncExternalStore } from 'react';

/** The island briefly widens to show a mode change (silent, theme, mute) or an accepted SDrop. */
export type IslandFlash = {
  kind: 'silent' | 'theme' | 'volume' | 'sdrop' | 'scan' | 'facePass';
  on: boolean;
  id: number;
  /** Shrinking back into the island before it is removed. */
  leaving: boolean;
};

export const FLASH_MS = 1500;
/** Matches the .flash[data-leaving] transition in Island.module.css. */
export const FLASH_LEAVE_MS = 350;
let flash: IslandFlash | null = null;
let timer: number | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function flashIsland(kind: IslandFlash['kind'], on: boolean) {
  flash = { kind, on, id: (flash?.id ?? 0) + 1, leaving: false };
  window.clearTimeout(timer);
  if (kind === 'scan') {
    const current = flash;
    emit();
    return () => {
      if (flash !== current) return;
      flash = null;
      emit();
    };
  }
  timer = window.setTimeout(
    () => {
      if (flash) flash = { ...flash, leaving: true };
      emit();
      timer = window.setTimeout(() => {
        flash = null;
        emit();
      }, FLASH_LEAVE_MS);
    },
    kind === 'facePass' && on ? 0 : FLASH_MS
  );
  emit();
}

export const useIslandFlash = () => useSyncExternalStore(subscribe, () => flash);

// Pills that stay on the island (call, timer, stopwatch), so the status bar makes room for them.
const pills = new Set<string>();

export function setIslandPill(key: string, on: boolean) {
  if (pills.has(key) === on) return;
  if (on) pills.add(key);
  else pills.delete(key);
  emit();
}

/** The island is wider than itself: a flash that is not leaving, or a pill. */
export const useIslandWide = () =>
  useSyncExternalStore(
    subscribe,
    () =>
      (!!flash && flash.kind !== 'scan' && flash.kind !== 'facePass' && !flash.leaving) ||
      pills.size > 0
  );
