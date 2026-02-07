export type StatusBarStyle = 'light' | 'dark';

type Listener = (style: StatusBarStyle) => void;

let baseStyle: StatusBarStyle = 'light';
let overrideStyle: StatusBarStyle | null = null;

const listeners = new Set<Listener>();

export const getStatusBarStyle = (): StatusBarStyle => overrideStyle ?? baseStyle;

const emit = (): void => {
  const next = getStatusBarStyle();
  listeners.forEach((l) => l(next));
};

export const setStatusBarStyle = (style: StatusBarStyle): void => {
  baseStyle = style;
  emit();
};

export const setStatusBarOverride = (style: StatusBarStyle | null): void => {
  overrideStyle = style;
  emit();
};

/**
 * Subscribe to status bar style changes.
 * Returns an unsubscribe function that returns void (React-safe).
 */
export const subscribeStatusBar = (listener: Listener): (() => void) => {
  listeners.add(listener);
  // push current value immediately
  listener(getStatusBarStyle());

  return () => {
    listeners.delete(listener);
    // IMPORTANT: no return value (delete returns boolean, but we ignore it)
  };
};
