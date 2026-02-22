import React, { useEffect, useState } from 'react';
import { useMantineColorScheme } from '@mantine/core';
import PhoneLayout from './components/Layout/PhoneLayout';
import DevVisibilityPanel from './components/Dev/DevVisibilityPanel';
import { useNuiEvent } from './hooks/useNuiEvent';
import { useVisibility } from './providers/VisibilityProvider';
import {
  applyPhoneUiConfigFromLua,
  getPhoneUiConfigSnapshot,
  hydratePhoneUiConfigFromLua,
} from './stores/phoneUiConfig';
import { isEnvBrowser } from './utils/misc';

const App: React.FC = () => {
  const { setColorScheme } = useMantineColorScheme();
  const { contentStyle } = useVisibility();
  const [ready, setReady] = useState(false);

  useNuiEvent('phoneUi:setConfig', (data) => {
    applyPhoneUiConfigFromLua(data);
    const { darkMode } = getPhoneUiConfigSnapshot();
    setColorScheme(darkMode ? 'dark' : 'light');
  });

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      try {
        await hydratePhoneUiConfigFromLua();
        if (cancelled) return;

        const { darkMode } = getPhoneUiConfigSnapshot();
        setColorScheme(darkMode ? 'dark' : 'light');
      } finally {
        if (!cancelled) {
          setReady(true);
        }
      }
    };

    void init();

    return () => {
      cancelled = true;
    };
  }, [setColorScheme]);

  if (!ready) return null;
  return (
    <>
      {isEnvBrowser() && <DevVisibilityPanel />}
      <div style={{ ...contentStyle, height: '100%' }}>
        <PhoneLayout />
      </div>
    </>
  );
};

export default App;
