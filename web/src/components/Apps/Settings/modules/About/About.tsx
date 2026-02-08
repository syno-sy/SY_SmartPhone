import { useEffect } from 'react';
import { Icon } from '@iconify/react';
import { Box, Group, Paper, Text, ThemeIcon, useMantineColorScheme } from '@mantine/core';
import { setStatusBarOverride } from '../../../../../stores/statusBar';
import SettingsHeader from '../../SettingsHeader';

type AboutProps = {
  onBack: () => void;
};

function About({ onBack }: AboutProps) {
  const { colorScheme } = useMantineColorScheme();
  useEffect(() => {
    setStatusBarOverride(colorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, []);
  return (
    <Box p="sm" h="100%" w="100%" bg={colorScheme === 'dark' ? 'black' : 'white'} pt="xl">
      <SettingsHeader title="About" onBack={onBack}></SettingsHeader>

      {/* App info */}
      <Paper withBorder p="md" shadow="lg">
        <Group mb="sm">
          <ThemeIcon variant="light" radius="md">
            <Icon icon="solar:smartphone-bold" width={20} />
          </ThemeIcon>
          <Text fw={500}>Phone App</Text>
        </Group>

        <Text size="sm" c="dimmed">
          Version: 1.0.0
        </Text>

        <Text size="sm" c="dimmed" mt="xs">
          Built with React & Mantine UI
        </Text>
      </Paper>

      {/* Developer info */}
      <Paper withBorder p="md" mt="md" shadow="lg">
        <Group mb="sm">
          <ThemeIcon variant="light" radius="md">
            <Icon icon="solar:user-bold" width={20} />
          </ThemeIcon>
          <Text fw={500}>Developer</Text>
        </Group>

        <Text size="sm">SYNO</Text>
        <Text size="sm" c="dimmed">
          FiveM UI / NUI Developer
        </Text>
      </Paper>

      {/* Extra section */}
      <Paper withBorder p="md" mt="md" shadow="lg">
        <Group mb="sm">
          <ThemeIcon variant="light" radius="md">
            <Icon icon="solar:shield-check-bold" width={20} />
          </ThemeIcon>
          <Text fw={500}>Legal</Text>
        </Group>

        <Text size="xs" c="dimmed">
          This app is part of an in-game interface. No personal data is stored outside the game
          environment.
        </Text>
      </Paper>
    </Box>
  );
}

export default About;
