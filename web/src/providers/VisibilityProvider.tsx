import React, { Context, createContext, useContext, useEffect, useState } from 'react';
import { useNuiEvent } from '../hooks/useNuiEvent';
import { fetchNui } from '../utils/fetchNui';
import { isEnvBrowser } from '../utils/misc';

const VisibilityCtx = createContext<VisibilityProviderValue | null>(null);

interface VisibilityProviderValue {
  setVisible: (visible: boolean) => void;
  visible: boolean;
}

export const VisibilityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [visible, setVisible] = useState(false);
  const [shouldShow, setShouldShow] = useState(false);
  const hideDelayMs = 280;

  useNuiEvent<boolean>('setVisible', (value) => setVisible(Boolean(value)));

  useEffect(() => {
    if (visible) {
      setShouldShow(true);
      return undefined;
    }
    const timeoutId = window.setTimeout(() => setShouldShow(false), hideDelayMs);
    return () => window.clearTimeout(timeoutId);
  }, [visible]);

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

  return (
    <VisibilityCtx.Provider
      value={{
        visible,
        setVisible,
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
