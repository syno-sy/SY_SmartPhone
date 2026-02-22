import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  Avatar,
  Box,
  Divider,
  Group,
  Paper,
  Switch,
  Text,
  ThemeIcon,
  useMantineColorScheme,
} from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';
import { setStatusBarOverride } from '../../../stores/statusBar';
import { fetchNui } from '../../../utils/fetchNui';
import { SettingsRow } from './SettingsRow';

type Actions = {
  openDisplay: () => void;
  openLockScreen: () => void;
  openIslandZoo: () => void;
  openWallpaper: () => void;
  openAbout: () => void;
  openAccount: () => void;
};

const SETTINGS_ITEMS = [
  {
    key: 'display',
    labelKey: 'settings.display',
    icon: 'solar:sun-bold',
    color: 'yellow',
    onClick: (actions: Actions) => actions.openDisplay(),
  },
  {
    key: 'lock-screen',
    labelKey: 'settings.lockScreen',
    icon: 'solar:lock-bold',
    color: 'red',
    onClick: (actions: Actions) => actions.openLockScreen(),
  },
  {
    key: 'island-zoo',
    labelKey: 'settings.islandZoo.title',
    icon: 'solar:cat-bold',
    color: 'teal',
    onClick: (actions: Actions) => actions.openIslandZoo(),
  },
  {
    key: 'wallpaper',
    labelKey: 'settings.wallpaper',
    icon: 'solar:wallpaper-bold',
    color: 'cyan',
    onClick: (actions: Actions) => actions.openWallpaper(),
  },
  {
    key: 'about',
    labelKey: 'settings.about',
    icon: 'solar:info-circle-bold',
    color: 'blue',
    onClick: (actions: Actions) => actions.openAbout(),
  },
];

export default function HomeSettings({
  onOpenDisplay,
  onOpenLockScreen,
  onOpenIslandZoo,
  onOpenWallpaper,
  onOpenAbout,
  onOpenAccount,
}: {
  onOpenDisplay: () => void;
  onOpenLockScreen: () => void;
  onOpenIslandZoo: () => void;
  onOpenWallpaper: () => void;
  onOpenAbout: () => void;
  onOpenAccount: () => void;
}) {
  const { t } = useLocales();
  const [checked, setChecked] = useState(false);
  const { phoneAccount } = usePhoneUiConfigStore();

  const actions: Actions = {
    openDisplay: onOpenDisplay,
    openLockScreen: onOpenLockScreen,
    openIslandZoo: onOpenIslandZoo,
    openWallpaper: onOpenWallpaper,
    openAbout: onOpenAbout,
    openAccount: onOpenAccount,
  };
  const { colorScheme } = useMantineColorScheme();
  useEffect(() => {
    setStatusBarOverride(colorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, [colorScheme]);
  return (
    <Box p="sm" h="100%" w="100%" bg={colorScheme === 'dark' ? 'black' : 'white'} pt="xl">
      <Text fw={600}>{t('settings.settings')}</Text>

      <Paper
        p="sm"
        mt="md"
        withBorder
        shadow="lg"
        onClick={() => actions.openAccount()}
        style={{ cursor: 'pointer' }}
      >
        <Group>
          <Avatar src={phoneAccount.avatar} size="xl" />
          <Box>
            <Text size="sm" fw={500}>
              {phoneAccount.name}
            </Text>
            <Text size="xs" c="dimmed">
              {phoneAccount.number}
            </Text>
            <Text size="xs" c="dimmed">
              {phoneAccount.mail}
            </Text>
          </Box>
        </Group>
      </Paper>

      <Paper p="sm" mt="md" withBorder shadow="lg">
        {/* Phone position (special row) */}
        <Group justify="space-between" m={2}>
          <Group>
            <ThemeIcon variant="light" radius="md" color="grape">
              <Icon icon="solar:maximize-square-2-bold" width={18} />
            </ThemeIcon>
            <Text size="sm">{t('settings.phonePosition')}</Text>
          </Group>

          <Switch
            color="grape"
            size="md"
            checked={checked}
            onChange={(e) => {
              const v = e.currentTarget.checked;
              setChecked(v);
              fetchNui('setPhonePosition', v);
            }}
          />
        </Group>

        <Divider />

        {/* Settings rows */}
        {SETTINGS_ITEMS.map((item, index) => (
          <div key={item.key}>
            <SettingsRow
              icon={item.icon}
              label={t(item.labelKey)}
              color={item.color}
              onClick={() => item.onClick(actions)}
            />
            {index !== SETTINGS_ITEMS.length - 1 && <Divider />}
          </div>
        ))}
      </Paper>
    </Box>
  );
}
