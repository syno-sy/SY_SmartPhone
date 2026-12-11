import { createContext, useContext, useEffect } from 'react';
import { setStatusBarOverride, type StatusBarStyle } from '../../stores/statusBar';

/**
 * False while the app is kept in the background (HomeLayout keeps the last few apps mounted so
 * they reopen where they were left). Effects that act outside the app check it.
 */
export const AppActiveContext = createContext(true);

export const useAppActive = () => useContext(AppActiveContext);

/** The app's status bar style, applied while the app is in front. */
export function useAppStatusBar(style: StatusBarStyle) {
  const active = useAppActive();
  useEffect(() => {
    if (!active) return;
    setStatusBarOverride(style);
    return () => setStatusBarOverride(null);
  }, [active, style]);
}
