import { useEffect } from 'react';
import { useComputedColorScheme } from '@mantine/core';
import { setStatusBarOverride, type StatusBarStyle } from '../stores/statusBar';

/**
 * Overrides the phone status bar style for the lifetime of the mounted app and
 * restores the default on unmount.
 *
 * Pass `'auto'` (the default) to contrast the status bar against the resolved
 * Mantine color scheme, or a fixed `'light' | 'dark'` value for apps that always
 * render on a known background (e.g. Camera, Calculator).
 */
export function useAppStatusBar(style: StatusBarStyle | 'auto' = 'auto'): void {
  const colorScheme = useComputedColorScheme('light', { getInitialValueInEffect: true });

  useEffect(() => {
    const resolved: StatusBarStyle =
      style === 'auto' ? (colorScheme === 'dark' ? 'light' : 'dark') : style;

    setStatusBarOverride(resolved);
    return () => setStatusBarOverride(null);
  }, [style, colorScheme]);
}
