import React, { lazy, Suspense, useEffect, useState } from 'react';
import { useMantineColorScheme } from '@mantine/core';
import { installedApps } from './components/Apps/registry';
import PhoneLayout from './components/Layout/PhoneLayout';
import SoundPlayer from './components/Sound/SoundPlayer';
import { useNuiEvent } from './hooks/useNuiEvent';
import { useVisibility } from './providers/VisibilityProvider';
import { useDarkOnly } from './stores/darkOnly';
import { loadMissedCalls, setMissedCalls } from './stores/missedCalls';
import { loadPhoneNotifications } from './stores/notifications';
import { setPhoneCase } from './stores/phoneCase';
import {
  applyPhoneUiConfigFromLua,
  getPhoneUiConfigSnapshot,
  hydratePhoneUiConfigFromLua,
  updatePhoneUiConfig,
  usePhoneUiConfigStore,
} from './stores/phoneUiConfig';
import { fetchNui } from './utils/fetchNui';
import { isEnvBrowser } from './utils/misc';

const DevVisibilityPanel = lazy(() => import('./components/Dev/DevVisibilityPanel'));

const App: React.FC = () => {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const { contentStyle } = useVisibility();
  const [ready, setReady] = useState(false);

  useNuiEvent('phoneUi:setConfig', (data) => {
    applyPhoneUiConfigFromLua(data);
    loadPhoneNotifications();
  });

  useNuiEvent('phone:logout', () => window.location.reload());
  useNuiEvent('phone:missedCalls', setMissedCalls);
  useNuiEvent('phone:case', setPhoneCase);

  // Settings changes the saved theme; the colour scheme follows it. Only on a real change:
  // setting it stops every CSS transition for a moment (switches would jump, not slide).
  const { darkMode, appearanceAuto, storeApps } = usePhoneUiConfigStore();
  const installed = installedApps(storeApps);
  const health = installed.some((app) => app.id === 'health');
  const events = installed.some((app) => app.id === 'events');
  useEffect(() => {
    void fetchNui('community:apps', { health, events }, {}).catch(console.error);
  }, [health, events]);
  const darkOnly = useDarkOnly();
  const scheme = darkMode || darkOnly ? 'dark' : 'light';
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
        // The theme follows once ready (the scheme effect above).
        if (cancelled) return;
      } finally {
        if (!cancelled) {
          loadPhoneNotifications();
          setReady(true);
        }
      }
    };

    void init();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (ready && !isEnvBrowser()) void fetchNui('device:ready').catch(console.error);
  }, [ready]);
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
