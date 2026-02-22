import { Avatar, Badge, Group, Paper, Text } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import type { MessageChannel } from './types';

type MessageCardProps = {
  channel: MessageChannel;
  getDisplayName?: (phone: string | null) => string | null;
  onClick: (channel: MessageChannel) => void;
};

function toDate(value: string | null | undefined) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatTimeLabel(value: string | null | undefined) {
  const date = toDate(value);
  if (!date) return '--:--';

  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

function resolveChannelName(
  channel: MessageChannel,
  t: (k: string) => string,
  getDisplayName?: (phone: string | null) => string | null
) {
  if (channel.type === 'group') {
    if (typeof channel.name === 'string' && channel.name.trim().length > 0) {
      return channel.name.trim();
    }
    return t('message.groupChat');
  }
  const phone = typeof channel.name === 'string' ? channel.name.trim() : null;
  const contactName = getDisplayName ? getDisplayName(phone) : null;
  return contactName ?? phone ?? t('common.unknown');
}

function resolveLastMessage(channel: MessageChannel, t: (k: string) => string) {
  if (typeof channel.last_message === 'string' && channel.last_message.trim().length > 0) {
    return channel.last_message.trim();
  }

  return t('message.noMessagesYet');
}

export default function MessageCard({ channel, getDisplayName, onClick }: MessageCardProps) {
  const { t } = useLocales();
  const channelName = resolveChannelName(channel, t, getDisplayName);
  const unread = Math.max(0, Number(channel.unread ?? 0));

  return (
    <Paper
      mt={8}
      p="xs"
      withBorder
      onClick={() => onClick(channel)}
      style={{ cursor: 'pointer' }}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onClick(channel);
      }}
    >
      <Group align="center" justify="space-between" wrap="nowrap" gap={10}>
        <Group align="center" wrap="nowrap" gap={9} style={{ flex: 1, minWidth: 0 }}>
          <Avatar
            size="lg"
            radius="xl"
            src={channel.avatar}
            color="initials"
            name={channel.avatar === null ? channelName.toUpperCase() : ''}
          ></Avatar>

          <div style={{ minWidth: 0, flex: 1 }}>
            <Group justify="space-between" align="center" wrap="nowrap" gap={8}>
              <Text fw={600} size="sm" lineClamp={1} style={{ minWidth: 0 }}>
                {channelName}
              </Text>

              <Text size="xs" c="dimmed">
                {formatTimeLabel(channel.last_message_at ?? channel.created_at)}
              </Text>
            </Group>

            <Text size="xs" c="dimmed" lineClamp={1} mt={2}>
              {resolveLastMessage(channel, t)}
            </Text>
          </div>
        </Group>

        {unread > 0 && (
          <Badge color="red" size="sm" radius="xl">
            {unread > 99 ? '99+' : unread}
          </Badge>
        )}
      </Group>
    </Paper>
  );
}
