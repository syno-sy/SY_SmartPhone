import { useEffect, useState } from 'react';
import { useLocales } from '../../../providers/LocaleProvider';
import { getOpenTab, setClockAppOpen } from '../../../stores/clock';
import AppTemplate, { createAppTabs } from '../AppTemplate';
import Alarms from './Alarms';
import Stopwatch from './Stopwatch';
import Timers from './Timers';
import classes from './Clock.module.css';

/** codem ClockApp (iOS): Alarms, Stopwatch and Timers. Alarms and timers ring through ClockRunner. */
export default function Clock() {
  const { t } = useLocales();
  // Tab values from createAppTabs: 1 Alarms, 2 Stopwatch, 3 Timers.
  const [defaultTab] = useState(() => {
    const tab = getOpenTab();
    return tab === 'stopwatch' ? '2' : tab === 'timers' ? '3' : undefined;
  });
  useEffect(() => {
    setClockAppOpen(true);
    return () => setClockAppOpen(false);
  }, []);
  const tabs = createAppTabs([
    { label: t('clock.alarms'), icon: 'solar:alarm-bold', fullHeight: true, panel: <Alarms /> },
    {
      label: t('clock.stopwatch'),
      icon: 'solar:stopwatch-bold',
      fullHeight: true,
      panel: <Stopwatch />,
    },
    { label: t('clock.timers'), icon: 'solar:hourglass-bold', fullHeight: true, panel: <Timers /> },
  ]);

  return (
    <AppTemplate
      tabs={tabs}
      defaultTab={defaultTab}
      pageProps={{
        className: classes.app,
        inlinePadding: 0,
        bottomInset: 0,
        styles: { root: { paddingTop: 0 }, content: { padding: 0 }, footer: { zIndex: 5 } },
      }}
    />
  );
}
