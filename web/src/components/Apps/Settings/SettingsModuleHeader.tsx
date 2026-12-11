import { Group, Text } from '@mantine/core';
import { BackButton } from '../../PillButton/PillButton';

type SettingsHeaderProps = {
  title: string;
  onBack?: () => void;
};

function SettingsModuleHeader({ title, onBack }: SettingsHeaderProps) {
  return (
    <Group mb="md" w="100%" mih={44} justify="center" pos="relative">
      {onBack && <BackButton onClick={onBack} style={{ position: 'absolute', left: 0 }} />}

      <Text size="sm" fw={400} ta="center">
        {title}
      </Text>
    </Group>
  );
}

export default SettingsModuleHeader;
