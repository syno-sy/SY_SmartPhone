import React, { lazy, Suspense, useEffect, useState } from 'react';
import { useMantineColorScheme } from '@mantine/core';
import PhoneLayout from './components/Layout/PhoneLayout';
import SoundPlayer from './components/Sound/SoundPlayer';
import { useNuiEvent } from './hooks/useNuiEvent';
import { useVisibility } from './providers/VisibilityProvider';
import { loadMissedCalls, setMissedCalls } from './stores/missedCalls';
import {
  applyPhoneUiConfigFromLua,
  getPhoneUiConfigSnapshot,
  hydratePhoneUiConfigFromLua,
  updatePhoneUiConfig,
  usePhoneUiConfigStore,
} from './stores/phoneUiConfig';
import { isEnvBrowser } from './utils/misc';

const DevVisibilityPanel = lazy(() => import('./components/Dev/DevVisibilityPanel'));

const App: React.FC = () => {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const { contentStyle } = useVisibility();
  const [ready, setReady] = useState(false);

  useNuiEvent('phoneUi:setConfig', (data) => {
    applyPhoneUiConfigFromLua(data);
  });

  useNuiEvent('phone:missedCalls', setMissedCalls);

  // Settings changes the saved theme; the colour scheme follows it. Only on a real change:
  // setting it stops every CSS transition for a moment (switches would jump, not slide).
  const { darkMode, appearanceAuto } = usePhoneUiConfigStore();
  const scheme = darkMode ? 'dark' : 'light';
  useEffect(() => {
    if (ready && colorScheme !== scheme) setColorScheme(scheme);
  }, [ready, scheme, colorScheme, setColorScheme]);

  // Display > Automatic: light during the day, dark from 19:00 to 07:00 (this PC's clock).
  useEffect(() => {
    if (!appearanceAuto) return;
    const apply = () => {
      const hour = new Date().getHours();
      const night = hour < 7 || hour >= 19;
      if (getPhoneUiConfigSnapshot().darkMode !== night) updatePhoneUiConfig({ darkMode: night });
    };
    apply();
    const timer = window.setInterval(apply, 60_000);
    return () => window.clearInterval(timer);
  }, [appearanceAuto]);

  useEffect(() => {
    void loadMissedCalls();
  }, []);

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

  if (!ready) return <SoundPlayer />;
  return (
    <>
      <SoundPlayer />
      {isEnvBrowser() && (
        <Suspense fallback={null}>
          <DevVisibilityPanel />
        </Suspense>
      )}
      <div
        style={{
          ...contentStyle,
          height: '100%',
        }}
      >
        <PhoneLayout />
      </div>
    </>
  );
};

export default App;
