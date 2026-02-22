import { useMemo, useState } from 'react';
import { useLocales } from '../../../providers/LocaleProvider';
import { Icon } from '@iconify/react';
import { ActionIcon, Avatar, Box, Group, Menu, ScrollArea, Stack, Text } from '@mantine/core';
import type { RecentCall } from './phone.types';

type PhoneRecentProps = {
  recentCalls: RecentCall[];
  onCallRecent: (call: RecentCall) => void;
};

type RecentFilter = 'all' | 'missed';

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
  const { t } = useLocales();
  const [filter, setFilter] = useState<RecentFilter>('all');

  const filteredCalls = useMemo(() => {
    if (filter === 'missed') return recentCalls.filter((c) => c.type === 'missed');
    return recentCalls;
  }, [filter, recentCalls]);

  const filterLabel = filter === 'all' ? t('phone.allCalls') : t('phone.missed');

  const header = (
    <Group justify="space-between" align="center" wrap="nowrap">
      <Text fw={600} size="sm">
        {t('phone.recentCalls')}
      </Text>

      <Menu
        shadow="md"
        withinPortal
        position="bottom-end"
        width="auto"
        radius="lg"
        closeOnItemClick
      >
        <Menu.Target>
          <ActionIcon variant="subtle" aria-label="recent-calls-filter">
            <Icon icon="solar:filter-broken" width="18" height="18" />
          </ActionIcon>
        </Menu.Target>

        <Menu.Dropdown>
          <Menu.Label>{filterLabel}</Menu.Label>

          <Menu.Item
            leftSection={
              filter === 'all' ? <Icon icon="solar:check-circle-bold" width="16" /> : null
            }
            onClick={() => setFilter('all')}
          >
            {t('phone.allCalls')}
          </Menu.Item>

          <Menu.Item
            leftSection={
              filter === 'missed' ? <Icon icon="solar:check-circle-bold" width="16" /> : null
            }
            onClick={() => setFilter('missed')}
          >
            {t('phone.missed')}
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
    </Group>
  );

  if (filteredCalls.length === 0) {
    return (
      <Box pt="sm">
        {header}
        <Text size="sm" c="dimmed" ta="center" mt="lg">
          {filter === 'missed' ? t('phone.noMissedCalls') : t('phone.noRecentCalls')}
        </Text>
      </Box>
    );
  }

  return (
    <>
      {header}

      <ScrollArea h="100%" type="never" mt={10}>
        <Stack gap={4} pb={4}>
          {filteredCalls.map((call, index) => {
            const name = call.anonymous ? t('phone.anonymous') : call.name?.trim() || t('common.unknown');
            const initial = call.anonymous ? '?' : (name?.[0] || '#').toUpperCase();

            return (
              <Group
                key={`${call.number}-${call.time}-${index}`}
                justify="space-between"
                wrap="nowrap"
              >
                <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
                  <Avatar size="md" radius="xl" color="blue">
                    {initial}
                  </Avatar>

                  <Box style={{ minWidth: 0 }}>
                    <Text fw={600} size="sm" truncate>
                      {name}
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
            );
          })}
        </Stack>
      </ScrollArea>
    </>
  );
}

export default PhoneRecent;
