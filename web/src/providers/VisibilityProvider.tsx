import React, {
  Context,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useNuiEvent } from '../hooks/useNuiEvent';
import { getPhoneUiConfigSnapshot } from '../stores/phoneUiConfig';
import { fetchNui } from '../utils/fetchNui';
import { isEnvBrowser } from '../utils/misc';

const VisibilityCtx = createContext<VisibilityProviderValue | null>(null);

interface VisibilityProviderValue {
  setVisible: (visible: boolean) => void;
  visible: boolean;
  displayVisible: boolean;
  /** Phone container is visible (full or peek) */
  phoneVisible: boolean;
  isPeekMode: boolean;
  /** True when peek is animating out (keeps peek dimensions during hide) */
  peekExiting: boolean;
  /** Dev only: trigger peek for durationMs (or default 5000) */
  triggerPeek: (durationMs?: number) => void;
  /** Dev only: dismiss peek */
  clearPeek: () => void;
  /** Styles for the phone content wrapper (visibility, pointerEvents) */
  contentStyle: React.CSSProperties;
}

export const VisibilityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [visible, setVisible] = useState(false);
  const [peekVisible, setPeekVisible] = useState(false);
  const [shouldShow, setShouldShow] = useState(false);
  const peekTimerRef = useRef<number | null>(null);
  const peekExitTimerRef = useRef<number | null>(null);
  const hideDelayMs = 280;
  const defaultPeekMs = 5000;
  const peekExitMs = 280;
  const [peekExiting, setPeekExiting] = useState(false);
  const peekJustExitedRef = useRef(false);

  const clearPeekTimer = useCallback(() => {
    if (peekTimerRef.current !== null) {
      window.clearTimeout(peekTimerRef.current);
      peekTimerRef.current = null;
    }
  }, []);

  const schedulePeekHide = useCallback(() => {
    if (peekExitTimerRef.current !== null) {
      window.clearTimeout(peekExitTimerRef.current);
    }
    setPeekExiting(true);
    peekExitTimerRef.current = window.setTimeout(() => {
      peekJustExitedRef.current = true;
      setPeekVisible(false);
      setPeekExiting(false);
      peekExitTimerRef.current = null;
    }, peekExitMs);
  }, []);

  const clearPeek = useCallback(() => {
    clearPeekTimer();
    if (!peekVisible) return;
    schedulePeekHide();
  }, [clearPeekTimer, peekVisible, schedulePeekHide]);

  const triggerPeek = useCallback(
    (durationMs?: number) => {
      if (visible) setVisible(false);

      const parsedDuration = Number(durationMs);
      const safeDuration =
        Number.isFinite(parsedDuration) && parsedDuration > 0
          ? Math.min(Math.max(parsedDuration, 250), 60000)
          : defaultPeekMs;

      setPeekVisible(true);
      clearPeekTimer();
      peekTimerRef.current = window.setTimeout(() => {
        peekTimerRef.current = null;
        schedulePeekHide();
      }, safeDuration);
    },
    [clearPeekTimer, setVisible, visible, schedulePeekHide]
  );

  useNuiEvent<boolean>('setVisible', (value) => setVisible(Boolean(value)));
  useNuiEvent<{ durationMs?: number } | number | null>('peekPhone', (payload) => {
    if (payload && typeof payload === 'object') {
      triggerPeek(payload.durationMs);
      return;
    }

    if (typeof payload === 'number') {
      triggerPeek(payload);
      return;
    }

    triggerPeek(defaultPeekMs);
  });

  useNuiEvent<any>('phoneNotification', (payload) => {
    // A phone's own notice (No Signal) only shows on an open phone.
    if (!payload || typeof payload !== 'object' || payload.visible === false || payload.notice)
      return;
    // Peek only a closed phone; an open one shows the banner and must stay open.
    if (visible) return;
    // Notifications switched off in Settings do not wake the phone.
    const { notificationsOff, appNotifications } = getPhoneUiConfigSnapshot();
    const appId = String(payload.appId ?? payload.app ?? '')
      .trim()
      .toLowerCase();
    if (notificationsOff || appNotifications[appId] === 'off') return;
    triggerPeek(payload.durationMs);
  });

  // An SDrop request shows on the island; a closed phone peeks for as long as it waits (Island SDROP_OFFER_MS).
  useNuiEvent<unknown>('sdropOffer', () => {
    if (!visible) triggerPeek(10000);
  });

  useNuiEvent<any>('IncomingCallAlert', (payload) => {
    if (!payload || typeof payload !== 'object') return;

    if (payload.Canceled === true) {
      clearPeekTimer();
      schedulePeekHide();
      return;
    }
    setPeekVisible(true);
    clearPeekTimer();
  });

  useEffect(() => {
    if (visible) {
      clearPeekTimer();
      setPeekVisible(false);
    }
  }, [clearPeekTimer, visible]);

  useEffect(() => {
    if (visible || peekVisible) {
      setShouldShow(true);
      return undefined;
    }
    // Peek-out animation already ran during peekExiting — hide immediately, no delay needed
    if (peekJustExitedRef.current) {
      peekJustExitedRef.current = false;
      setShouldShow(false);
      return undefined;
    }
    const timeoutId = window.setTimeout(() => setShouldShow(false), hideDelayMs);
    return () => window.clearTimeout(timeoutId);
  }, [peekVisible, visible]);

  useEffect(() => {
    if (!visible) return undefined;

    const keyHandler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
      if (document.querySelector('[data-phone-overlay] [aria-modal="true"]')) return;
      if (isEnvBrowser()) setVisible(false);
      else void fetchNui('hide-ui').catch(() => {});
    };

    window.addEventListener('keydown', keyHandler);
    return () => window.removeEventListener('keydown', keyHandler);
  }, [visible]);

  useEffect(() => {
    return () => {
      clearPeekTimer();
      if (peekExitTimerRef.current !== null) {
        window.clearTimeout(peekExitTimerRef.current);
      }
    };
  }, [clearPeekTimer]);

  const displayVisible = visible || peekVisible;
  const phoneVisible = displayVisible;
  const isPeekMode = peekVisible && !visible;

  const contentStyle: React.CSSProperties = {
    visibility: shouldShow ? 'visible' : 'hidden',
    height: '100%',
    pointerEvents: visible ? 'auto' : 'none',
  };

  return (
    <VisibilityCtx.Provider
      value={{
        visible,
        setVisible,
        displayVisible,
        phoneVisible,
        isPeekMode,
        peekExiting,
        triggerPeek,
        clearPeek,
        contentStyle,
      }}
    >
      {children}
    </VisibilityCtx.Provider>
  );
};

export const useVisibility = () =>
  useContext<VisibilityProviderValue>(VisibilityCtx as Context<VisibilityProviderValue>);
