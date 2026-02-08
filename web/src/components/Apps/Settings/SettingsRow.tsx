import { Icon } from '@iconify/react';
import { Group, Text, ThemeIcon } from '@mantine/core';

type SettingsRowProps = {
  icon: string;
  label: string;
  onClick?: () => void;
};

export function SettingsRow({ icon, label, onClick }: SettingsRowProps) {
  return (
    <Group m={2} onClick={onClick} style={{ cursor: onClick ? 'pointer' : 'default' }}>
      <ThemeIcon variant="light" radius="md">
        <Icon icon={icon} width={24} />
      </ThemeIcon>
      <Text>{label}</Text>
    </Group>
  );
}
