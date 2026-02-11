import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  Box,
  Divider,
  Group,
  Paper,
  Switch,
  Text,
  ThemeIcon,
  useMantineColorScheme,
} from '@mantine/core';
import { setStatusBarOverride } from '../../../stores/statusBar';
import { fetchNui } from '../../../utils/fetchNui';
import { SettingsRow } from './SettingsRow';

type Actions = {
  openDisplay: () => void;
  openWallpaper: () => void;
  openAbout: () => void;
};

const SETTINGS_ITEMS = [
  {
    key: 'display',
    label: 'Display',
    icon: 'solar:sun-bold',
    color: 'yellow',
    onClick: (actions: Actions) => actions.openDisplay(),
  },
  {
    key: 'wallpaper',
    label: 'Wallpaper',
    icon: 'solar:wallpaper-bold',
    color: 'cyan',
    onClick: (actions: Actions) => actions.openWallpaper(),
  },
  {
    key: 'about',
    label: 'About',
    icon: 'solar:info-circle-bold',
    color: 'blue',
    onClick: (actions: Actions) => actions.openAbout(),
  },
];

export default function HomeSettings({
  onOpenDisplay,
  onOpenWallpaper,
  onOpenAbout,
}: {
  onOpenDisplay: () => void;
  onOpenWallpaper: () => void;
  onOpenAbout: () => void;
}) {
  const [checked, setChecked] = useState(false);

  const actions: Actions = {
    openDisplay: onOpenDisplay,
    openWallpaper: onOpenWallpaper,
    openAbout: onOpenAbout,
  };
  const { colorScheme } = useMantineColorScheme();
  useEffect(() => {
    setStatusBarOverride(colorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, []);
  return (
    <Box p="sm" h="100%" w="100%" bg={colorScheme === 'dark' ? 'black' : 'white'} pt="xl">
      <Text fw={600}>Settings</Text>

      <Paper p="sm" mt="md" withBorder shadow="lg">
        {/* Phone position (special row) */}
        <Group justify="space-between" m={2}>
          <Group>
            <ThemeIcon variant="light" radius="md" color="grape">
              <Icon icon="solar:maximize-square-2-bold" width={18} />
            </ThemeIcon>
            <Text>Phone Position</Text>
          </Group>

          <Switch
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
              label={item.label}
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
