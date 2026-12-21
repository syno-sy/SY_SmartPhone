import { useSyncExternalStore } from 'react';

/**
 * What the Music app is playing, for the Music widget. The Music app owns playback:
 * it calls setNowPlaying when the track or play state changes and setMusicControls once.
 */
export type Track = { title: string; artist: string; artwork?: string; duration: number };
export type NowPlaying = {
  track?: Track;
  playing: boolean;
  /** Seconds into the track at `at` (Date.now()). */
  position: number;
  at: number;
};
type Controls = {
  open: () => void;
  stop: () => void;
  toggle: () => void;
  next: () => void;
  previous: () => void;
};

let state: NowPlaying = { playing: false, position: 0, at: Date.now() };
let controls: Controls | null = null;
const listeners = new Set<() => void>();

export function setNowPlaying(next: Partial<NowPlaying>) {
  state = { ...state, at: Date.now(), ...next };
  listeners.forEach((l) => l());
}
export function setMusicControls(next: Controls | null) {
  controls = next;
  listeners.forEach((l) => l());
}
export const musicControls = () => controls;

/** Where playback is now, counting time since the last update while playing. */
export function playbackPosition({ track, playing, position, at }: NowPlaying, now = Date.now()) {
  const value = playing ? position + (now - at) / 1000 : position;
  return Math.min(track?.duration ?? 0, Math.max(0, value));
}

export function useNowPlaying() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state
  );
}

export function useMusicActive() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => !!state.track
  );
}
