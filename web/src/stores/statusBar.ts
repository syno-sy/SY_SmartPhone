import { useSyncExternalStore } from 'react';

/** 'light' = white icons (on dark content), 'dark' = black icons (on light content). */
export type StatusBarStyle = 'light' | 'dark';

type Listener = (style: StatusBarStyle) => void;

/**
 * What sits behind the status bar, highest priority first:
 * screen   – full-screen overlays such as the call screen
 * override – an open app that sets its own style
 * app      – any open app, from the theme (until the app says otherwise)
 * base     – the wallpaper (home and lock screen)
 */
const layers = {
  screen: null as StatusBarStyle | null,
  override: null as StatusBarStyle | null,
  app: null as StatusBarStyle | null,
  base: 'light' as StatusBarStyle,
  /** Wallpaper brightness at the bottom, for the home bar. */
  baseBottom: 'light' as StatusBarStyle,
};

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const covered = () => layers.screen ?? layers.override ?? layers.app;
export const getStatusBarStyle = (): StatusBarStyle => covered() ?? layers.base;
export const getHomeBarStyle = (): StatusBarStyle => covered() ?? layers.baseBottom;

export const setStatusBarWallpaper = (top: StatusBarStyle, bottom: StatusBarStyle) => {
  layers.base = top;
  layers.baseBottom = bottom;
  emit();
};

export const setStatusBarOverride = (style: StatusBarStyle | null) => {
  layers.override = style;
  emit();
};

export const setStatusBarApp = (style: StatusBarStyle | null) => {
  layers.app = style;
  emit();
};

export const setStatusBarScreen = (style: StatusBarStyle | null) => {
  layers.screen = style;
  emit();
};

/** Pushes the current style now and on every change. Returns an unsubscribe function. */
export const subscribeStatusBar = (listener: Listener): (() => void) => {
  const push = () => listener(getStatusBarStyle());
  push();
  return subscribe(push);
};

export const useHomeBarStyle = () => useSyncExternalStore(subscribe, getHomeBarStyle);
