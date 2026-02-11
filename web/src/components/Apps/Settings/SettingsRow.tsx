import { Icon } from '@iconify/react';
import { Group, Text, ThemeIcon } from '@mantine/core';

type SettingsRowProps = {
  icon: string;
  label: string;
  color?: string;
  onClick?: () => void;
};

export function SettingsRow({ icon, label, color, onClick }: SettingsRowProps) {
  return (
    <Group m={2} onClick={onClick} style={{ cursor: onClick ? 'pointer' : 'default' }}>
      <ThemeIcon variant="light" radius="md" color={color}>
        <Icon icon={icon} width={18} />
      </ThemeIcon>
      <Text>{label}</Text>
    </Group>
  );
}
