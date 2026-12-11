import type { ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { Group, Text, ThemeIcon, UnstyledButton } from '@mantine/core';
import { lpx } from '../../../theme/theme';

type SettingsRowProps = {
  icon: string;
  label: string;
  color?: string;
  onClick?: () => void;
  /** Shown at the end of the row (a count, a chevron). */
  right?: ReactNode;
  /** Smaller icon and text, for dense lists. */
  compact?: boolean;
};

export function SettingsRow({ icon, label, color, onClick, right, compact }: SettingsRowProps) {
  const iconSize = lpx(compact ? 15 : 18);
  const row = (
    <Group my={6} gap={compact ? 'sm' : undefined} wrap="nowrap">
      <ThemeIcon variant="light" radius="md" color={color} size={compact ? 'md' : undefined}>
        <Icon icon={icon} style={{ width: iconSize, height: iconSize }} />
      </ThemeIcon>
      <Text size={compact ? 'xs' : 'sm'} fw={compact ? 500 : undefined} flex={1}>
        {label}
      </Text>
      {right}
    </Group>
  );

  return onClick ? (
    <UnstyledButton display="block" w="100%" onClick={onClick}>
      {row}
    </UnstyledButton>
  ) : (
    row
  );
}
