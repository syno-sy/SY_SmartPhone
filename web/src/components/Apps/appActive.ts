import { createContext, useContext, useEffect } from 'react';
import { useMantineColorScheme } from '@mantine/core';
import { holdDarkOnly } from '../../stores/darkOnly';
import { setStatusBarOverride, type StatusBarStyle } from '../../stores/statusBar';

/**
 * False while the app is kept in the background (HomeLayout keeps the last few apps mounted so
 * they reopen where they were left). Effects that act outside the app check it.
 */
export const AppActiveContext = createContext(true);

export const useAppActive = () => useContext(AppActiveContext);

/** The app's status bar style, applied while the app is in front. */
export function useAppStatusBar(override?: StatusBarStyle) {
  const { colorScheme } = useMantineColorScheme();
  const style = override ?? (colorScheme === 'dark' ? 'light' : 'dark');
  const active = useAppActive();
  useEffect(() => {
    if (!active) return;
    setStatusBarOverride(style);
    return () => setStatusBarOverride(null);
  }, [active, style]);
}

/** For an app with no light mode: the phone stays dark while the app is in front. */
export function useAppDarkOnly() {
  const active = useAppActive();
  useEffect(() => (active ? holdDarkOnly() : undefined), [active]);
}
