import { Icon } from '@iconify/react';
import { ActionIcon, Group, Text } from '@mantine/core';

type SettingsHeaderProps = {
  title: string;
  onBack?: () => void;
};

function SettingsModuleHeader({ title, onBack }: SettingsHeaderProps) {
  return (
    <Group mb="md" w="100%" h={28} justify="center" pos="relative">
      {onBack && (
        <ActionIcon variant="light" onClick={onBack} pos="absolute" left={0}>
          <Icon icon="solar:alt-arrow-left-linear" width={24} height={24} />
        </ActionIcon>
      )}

      <Text size="sm" fw={400} ta="center">
        {title}
      </Text>
    </Group>
  );
}

export default SettingsModuleHeader;
