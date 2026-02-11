import { ReactNode, useEffect } from 'react';
import { useMantineColorScheme } from '@mantine/core';
import { useStackNav } from '../../../hooks/useStackNav';
import { setStatusBarOverride } from '../../../stores/statusBar';
import HomeSettings from './HomeSettings';
import About from './modules/About/About';
import Display from './modules/Display/Display';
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
      onOpenAbout={() => push('about')}
      onOpenWallpaper={() => push('wallpaper')}
    />
  ),

  display: ({ back }) => <Display onBack={back} />,

  wallpaper: ({ back }) => <Wallpaper onBack={back} />,

  about: ({ back }) => <About onBack={back} />,
};

function Settings() {
  const { colorScheme } = useMantineColorScheme();
  useEffect(() => {
    setStatusBarOverride(colorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, []);

  const { current, push, back } = useStackNav<SettingsRouteName>('home');

  const Page = SETTINGS_PAGES[current];

  return Page({ push, back });
}

export default Settings;
