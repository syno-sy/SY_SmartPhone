import { Icon } from '@iconify/react';
import { ActionIcon, Group, Text } from '@mantine/core';

type SettingsHeaderProps = {
  title: string;
  onBack?: () => void;
};

function SettingsModuleHeader({ title, onBack }: SettingsHeaderProps) {
  return (
    <Group mb={'md'}>
      {onBack && (
        <ActionIcon variant="light" onClick={onBack}>
          <Icon icon="solar:alt-arrow-left-linear" width={24} height={24} />
        </ActionIcon>
      )}
      <Text fw={600}>{title}</Text>
    </Group>
  );
}

export default SettingsModuleHeader;
