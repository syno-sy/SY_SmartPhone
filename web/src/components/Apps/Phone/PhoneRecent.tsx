import { Icon } from '@iconify/react';
import { ActionIcon, Avatar, Box, Group, ScrollArea, Stack, Text } from '@mantine/core';
import type { RecentCall } from './phone.types';

type PhoneRecentProps = {
  recentCalls: RecentCall[];
  onCallRecent: (call: RecentCall) => void;
};

function callTypeColor(type: RecentCall['type']) {
  if (type === 'missed') return 'var(--mantine-color-red-6)';
  if (type === 'incoming') return 'var(--mantine-color-green-6)';
  return 'var(--mantine-color-blue-6)';
}

function callTypeIcon(type: RecentCall['type']) {
  if (type === 'missed') return 'solar:call-dropped-bold';
  if (type === 'incoming') return 'solar:phone-calling-rounded-bold';
  return 'solar:phone-calling-rounded-bold-duotone';
}

function PhoneRecent({ recentCalls, onCallRecent }: PhoneRecentProps) {
  if (recentCalls.length === 0) {
    return (
      <Box pt="lg">
        <Text size="sm" c="dimmed" ta="center">
          No recent calls
        </Text>
      </Box>
    );
  }

  return (
    <>
      <Text ta={'center'}>Recent Calls</Text>
      <ScrollArea h="100%" type="never" mt={10}>
        <Stack gap={4} pb={4}>
          {recentCalls.map((call, index) => (
            <Group
              key={`${call.number}-${call.time}-${index}`}
              justify="space-between"
              wrap="nowrap"
            >
              <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
                <Avatar size="md" radius="xl" color="blue">
                  {(call.anonymous ? '?' : call.name.slice(0, 1) || '#').toUpperCase()}
                </Avatar>

                <Box style={{ minWidth: 0 }}>
                  <Text fw={600} size="sm" truncate>
                    {call.anonymous ? 'Anonymous' : call.name}
                  </Text>
                  <Group gap={4} wrap="nowrap">
                    <Icon
                      icon={callTypeIcon(call.type)}
                      width={14}
                      height={14}
                      color={callTypeColor(call.type)}
                    />
                    <Text size="xs" c="dimmed" truncate>
                      {call.number}
                    </Text>
                  </Group>
                </Box>
              </Group>

              <Group gap={6} wrap="nowrap">
                <Text size="xs" c="dimmed">
                  {call.time}
                </Text>
                <ActionIcon
                  variant="light"
                  color="green"
                  size="md"
                  onClick={() => onCallRecent(call)}
                  aria-label={`call-${call.number}`}
                >
                  <Icon icon="solar:phone-calling-rounded-bold" width={16} height={16} />
                </ActionIcon>
              </Group>
            </Group>
          ))}
        </Stack>
      </ScrollArea>
    </>
  );
}

export default PhoneRecent;
