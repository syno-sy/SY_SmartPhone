import React, { Context, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNuiEvent } from '../hooks/useNuiEvent';
import { fetchNui } from '../utils/fetchNui';
import { isEnvBrowser } from '../utils/misc';

const VisibilityCtx = createContext<VisibilityProviderValue | null>(null);

interface VisibilityProviderValue {
  setVisible: (visible: boolean) => void;
  visible: boolean;
  displayVisible: boolean;
}

export const VisibilityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [visible, setVisible] = useState(false);
  const [peekVisible, setPeekVisible] = useState(false);
  const [shouldShow, setShouldShow] = useState(false);
  const peekTimerRef = useRef<number | null>(null);
  const hideDelayMs = 280;
  const defaultPeekMs = 5000;
  const defaultCallPeekMs = 3000;

  const clearPeekTimer = useCallback(() => {
    if (peekTimerRef.current !== null) {
      window.clearTimeout(peekTimerRef.current);
      peekTimerRef.current = null;
    }
  }, []);

  const triggerPeek = useCallback(
    (durationMs?: number) => {
      if (visible) return;

      const parsedDuration = Number(durationMs);
      const safeDuration =
        Number.isFinite(parsedDuration) && parsedDuration > 0
          ? Math.min(Math.max(parsedDuration, 250), 60000)
          : defaultPeekMs;

      setPeekVisible(true);
      clearPeekTimer();
      peekTimerRef.current = window.setTimeout(() => {
        setPeekVisible(false);
        peekTimerRef.current = null;
      }, safeDuration);
    },
    [clearPeekTimer, visible]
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
    if (!payload || typeof payload !== 'object' || payload.visible === false) return;
    triggerPeek(payload.durationMs);
  });

  useNuiEvent<any>('IncomingCallAlert', (payload) => {
    if (!payload || typeof payload !== 'object') return;

    if (payload.Canceled === true) {
      clearPeekTimer();
      setPeekVisible(false);
      return;
    }

    triggerPeek(defaultCallPeekMs);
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
    const timeoutId = window.setTimeout(() => setShouldShow(false), hideDelayMs);
    return () => window.clearTimeout(timeoutId);
  }, [peekVisible, visible]);

  useEffect(() => {
    if (!visible) return undefined;

    const keyHandler = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (!isEnvBrowser()) fetchNui('hide-ui');
        else setVisible(false);
      }
    };

    window.addEventListener('keydown', keyHandler);
    return () => window.removeEventListener('keydown', keyHandler);
  }, [visible]);

  useEffect(() => {
    return () => {
      clearPeekTimer();
    };
  }, [clearPeekTimer]);

  const displayVisible = visible || peekVisible;

  return (
    <VisibilityCtx.Provider
      value={{
        visible,
        setVisible,
        displayVisible,
      }}
    >
      <div
        style={{
          visibility: shouldShow ? 'visible' : 'hidden',
          height: '100%',
          pointerEvents: visible ? 'auto' : 'none',
        }}
      >
        {children}
      </div>
    </VisibilityCtx.Provider>
  );
};

export const useVisibility = () =>
  useContext<VisibilityProviderValue>(VisibilityCtx as Context<VisibilityProviderValue>);
