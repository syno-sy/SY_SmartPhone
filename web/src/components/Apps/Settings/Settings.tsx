import { ReactNode, useEffect, useRef, useState } from 'react';
import { useMantineColorScheme } from '@mantine/core';
import { useStackNav } from '../../../hooks/useStackNav';
import { setStatusBarOverride } from '../../../stores/statusBar';
import HomeSettings from './HomeSettings';
import classes from './Settings.module.css';
import About from './modules/About/About';
import Account from './modules/Account/Account';
import Display from './modules/Display/Display';
import IslandZoo from './modules/IslandZoo/IslandZoo';
import LockScreen from './modules/LockScreen/LockScreen';
import Wallpaper from './modules/Wallpaper/Wallpaper';

export type SettingsRouteName = string;

type PageProps = {
  push: (r: SettingsRouteName) => void;
  back: () => void;
};

const SETTINGS_PAGES: Record<SettingsRouteName, (props: PageProps) => ReactNode> = {
  home: ({ push }) => (
    <HomeSettings
      onOpenDisplay={() => push('display')}
      onOpenLockScreen={() => push('lockScreen')}
      onOpenIslandZoo={() => push('islandZoo')}
      onOpenAbout={() => push('about')}
      onOpenWallpaper={() => push('wallpaper')}
      onOpenAccount={() => push('account')}
    />
  ),

  display: ({ back }) => <Display onBack={back} />,
  islandZoo: ({ back }) => <IslandZoo onBack={back} />,
  lockScreen: ({ back }) => <LockScreen onBack={back} />,

  wallpaper: ({ back }) => <Wallpaper onBack={back} />,

  about: ({ back }) => <About onBack={back} />,
  account: ({ back }) => <Account onBack={back} />,
};

function Settings() {
  const { colorScheme } = useMantineColorScheme();
  const settingsBackground = colorScheme === 'dark' ? '#000' : '#fff';

  useEffect(() => {
    setStatusBarOverride(colorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, []);

  const { current, push, back } = useStackNav<SettingsRouteName>('home');
  const [transitionKey, setTransitionKey] = useState(0);
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const previousRouteRef = useRef<SettingsRouteName>(current);

  useEffect(() => {
    if (previousRouteRef.current === current) return;
    previousRouteRef.current = current;
    setTransitionKey((prev) => prev + 1);
  }, [current]);

  const goForward = (route: SettingsRouteName) => {
    setDirection('forward');
    push(route);
  };

  const goBack = () => {
    setDirection('back');
    back();
  };

  const Page = SETTINGS_PAGES[current];
  const pageClassName = `${classes.page} ${
    transitionKey === 0
      ? ''
      : direction === 'forward'
        ? classes.pageEnterFromRight
        : classes.pageEnterFromLeft
  }`.trim();

  return (
    <div className={classes.viewport} style={{ backgroundColor: settingsBackground }}>
      <div key={`${current}-${transitionKey}`} className={pageClassName}>
        {Page({ push: goForward, back: goBack })}
      </div>
    </div>
  );
}

export default Settings;
