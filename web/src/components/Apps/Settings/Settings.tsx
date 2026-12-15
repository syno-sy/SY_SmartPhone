import { useEffect, useRef, useState, type ComponentType } from 'react';
import { useMantineColorScheme } from '@mantine/core';
import { useStackNav } from '../../../hooks/useStackNav';
import { updatePhoneUiConfig } from '../../../stores/phoneUiConfig';
import { GalleryPicker } from '../../GalleryPicker/GalleryPicker';
import { useAppStatusBar } from '../appActive';
import HomeSettings, { type SettingsPageId } from './HomeSettings';
import About from './modules/About/About';
import Account from './modules/Account/Account';
import ActionButton from './modules/ActionButton/ActionButton';
import AppIcons from './modules/AppIcons/AppIcons';
import DateTime from './modules/DateTime/DateTime';
import Display from './modules/Display/Display';
import IslandZoo from './modules/IslandZoo/IslandZoo';
import Language from './modules/Language/Language';
import Microphone from './modules/Microphone/Microphone';
import Notifications from './modules/Notifications/Notifications';
import Passcode from './modules/Passcode/Passcode';
import Ringtones from './modules/Ringtones/Ringtones';
import Wallpaper from './modules/Wallpaper/Wallpaper';
import Widgets from './modules/Widgets/Widgets';
import classes from './Settings.module.css';

export type SettingsRouteName = 'home' | SettingsPageId;

const PAGES: Record<
  SettingsPageId,
  ComponentType<{ onBack: () => void; pickPhoto: () => void }>
> = {
  account: Account,
  notifications: Notifications,
  ringtones: Ringtones,
  microphone: Microphone,
  wallpaper: Wallpaper,
  display: Display,
  appIcons: AppIcons,
  widgets: Widgets,
  passcode: Passcode,
  actionButton: ActionButton,
  language: Language,
  dateTime: DateTime,
  islandZoo: IslandZoo,
  about: About,
};

function Settings() {
  const { colorScheme } = useMantineColorScheme();

  useAppStatusBar(colorScheme === 'dark' ? 'light' : 'dark');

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

  const [picking, setPicking] = useState(false);
  const pickPhoto = () => setPicking(true);
  const Page = current === 'home' ? null : PAGES[current];
  const pageClassName = `${classes.page} ${
    transitionKey === 0
      ? ''
      : direction === 'forward'
        ? classes.pageEnterFromRight
        : classes.pageEnterFromLeft
  }`.trim();

  return (
    <div className={classes.viewport}>
      <div key={`${current}-${transitionKey}`} className={pageClassName}>
        {!Page ? (
          <HomeSettings open={goForward} pickPhoto={pickPhoto} />
        ) : (
          <Page onBack={goBack} pickPhoto={pickPhoto} />
        )}
      </div>
      {picking && (
        <GalleryPicker
          imagesOnly
          immediate
          onClose={() => setPicking(false)}
          onAdd={([photo]) => {
            if (photo) updatePhoneUiConfig({ phoneAccount: { avatar: photo.src } });
          }}
        />
      )}
    </div>
  );
}

export default Settings;
