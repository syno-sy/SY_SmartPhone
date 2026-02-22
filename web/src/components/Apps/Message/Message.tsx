import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useLocales } from '../../../providers/LocaleProvider';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Avatar,
  Box,
  Button,
  Center,
  Group,
  Loader,
  ScrollArea,
  Stack,
  Text,
  TextInput,
  useMantineColorScheme,
} from '@mantine/core';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { setMessageUnreadFromChannels } from '../../../stores/messageUnread';
import { setStatusBarOverride } from '../../../stores/statusBar';
import { fetchNui } from '../../../utils/fetchNui';
import MessageCard from './MessageCard';
import { mockChannels, mockMessages } from './mock';
import type {
  MessageChannel,
  MessageChannelMessagesResponse,
  MessageChannelsResponse,
  MessageRow,
  MessageSendResponse,
} from './types';

const MOCK_SELF_PHONE = 'MY_PHONE';
const MESSAGE_COMPOSE_INTENT_KEY = 'syphone:message:compose:intent';

type SendMessagePayload = {
  channelId?: number;
  targetPhone?: string;
  content: string;
};

type CreateMessageDrawerContentProps = {
  initialTargetPhone?: string;
  initialMessage?: string;
  onSubmit: (payload: { targetPhone: string; content: string }) => Promise<boolean>;
  onClose: () => void;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object') return null;
  return value as Record<string, unknown>;
}

function consumeComposeIntent() {
  try {
    const raw = sessionStorage.getItem(MESSAGE_COMPOSE_INTENT_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(MESSAGE_COMPOSE_INTENT_KEY);

    const parsed = JSON.parse(raw) as { targetPhone?: unknown; message?: unknown } | null;
    if (!parsed || typeof parsed !== 'object') return null;

    const targetPhone =
      typeof parsed.targetPhone === 'string' ? parsed.targetPhone.trim() : '';
    const message = typeof parsed.message === 'string' ? parsed.message.trim() : '';

    if (!targetPhone && !message) return null;

    return {
      targetPhone,
      message,
    };
  } catch {
    return null;
  }
}

function asTrimmedString(value: unknown, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const next = value.trim();
  return next.length > 0 ? next : fallback;
}

function asOptionalString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const next = value.trim();
  return next.length > 0 ? next : null;
}

function asPositiveNumber(value: unknown, fallback = 0) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  const floor = Math.floor(parsed);
  return floor > 0 ? floor : fallback;
}

function asNonNegativeNumber(value: unknown, fallback = 0) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  const floor = Math.floor(parsed);
  return floor >= 0 ? floor : fallback;
}

function normalizeTimestamp(value: unknown) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return new Date().toISOString();
  }

  return value.includes('T') ? value : value.replace(' ', 'T');
}

function normalizeChannelType(value: unknown): MessageChannel['type'] {
  return value === 'group' ? 'group' : 'private';
}

function normalizeMessageType(value: unknown): MessageRow['type'] {
  const type = asTrimmedString(value).toLowerCase();
  if (
    type === 'media' ||
    type === 'audio' ||
    type === 'file' ||
    type === 'audiofile' ||
    type === 'contact' ||
    type === 'location' ||
    type === 'money' ||
    type === 'notes'
  ) {
    return type;
  }

  return 'text';
}

function normalizeChannel(raw: unknown): MessageChannel | null {
  const data = asRecord(raw);
  if (!data) return null;

  const id = asPositiveNumber(data.id);
  if (id < 1) return null;

  return {
    id,
    type: normalizeChannelType(data.type),
    name: asOptionalString(data.name),
    avatar: asOptionalString(data.avatar),
    last_message: asOptionalString(data.last_message),
    last_message_at: normalizeTimestamp(data.last_message_at ?? data.created_at),
    created_at: normalizeTimestamp(data.created_at),
    unread: asNonNegativeNumber(data.unread),
  };
}

function normalizeChannels(raw: unknown): MessageChannel[] {
  if (!Array.isArray(raw)) return [];

  const channels: MessageChannel[] = [];
  for (const entry of raw) {
    const normalized = normalizeChannel(entry);
    if (normalized) channels.push(normalized);
  }

  channels.sort((a, b) => {
    const aTime = Date.parse(a.last_message_at || a.created_at || '');
    const bTime = Date.parse(b.last_message_at || b.created_at || '');

    if (Number.isFinite(aTime) && Number.isFinite(bTime) && aTime !== bTime) {
      return bTime - aTime;
    }

    return b.id - a.id;
  });

  return channels;
}

function normalizeMessage(raw: unknown): MessageRow | null {
  const data = asRecord(raw);
  if (!data) return null;

  const id = asPositiveNumber(data.id);
  const channelId = asPositiveNumber(data.channel_id ?? data.channelId);
  const senderPhone = asTrimmedString(data.sender_phone ?? data.senderPhone);

  if (id < 1 || channelId < 1 || senderPhone.length === 0) return null;

  return {
    id,
    channel_id: channelId,
    sender_phone: senderPhone,
    content: asOptionalString(data.content),
    type: normalizeMessageType(data.type),
    is_deleted: asNonNegativeNumber(data.is_deleted) >= 1 ? 1 : 0,
    created_at: normalizeTimestamp(data.created_at),
    reply_to_id: asPositiveNumber(data.reply_to_id ?? data.replyToId) || null,
    forwarded: asNonNegativeNumber(data.forwarded) >= 1 ? 1 : 0,
  };
}

function normalizeMessages(raw: unknown): MessageRow[] {
  if (!Array.isArray(raw)) return [];

  const messages: MessageRow[] = [];
  for (const entry of raw) {
    const normalized = normalizeMessage(entry);
    if (normalized) messages.push(normalized);
  }

  messages.sort((a, b) => a.id - b.id);
  return messages;
}

function computeTotalUnread(channels: MessageChannel[]) {
  return channels.reduce((total, channel) => total + Math.max(0, Number(channel.unread ?? 0)), 0);
}

function normalizePhoneKey(value: string | null | undefined) {
  if (!value) return '';
  const trimmed = value.trim();
  if (trimmed.length === 0) return '';
  const digitsOnly = trimmed.replace(/\D/g, '');
  return digitsOnly.length > 0 ? digitsOnly : trimmed;
}

function formatMessageTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '--:--';

  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

function resolveChannelTitle(
  channel: MessageChannel | null,
  t: (k: string) => string
) {
  if (!channel) return t('message.title');
  if (typeof channel.name === 'string' && channel.name.trim().length > 0) {
    return channel.name.trim();
  }

  return channel.type === 'group' ? t('message.groupChat') : t('common.unknown');
}

function CreateMessageDrawerContent({
  initialTargetPhone,
  initialMessage,
  onSubmit,
  onClose,
}: CreateMessageDrawerContentProps) {
  const { t } = useLocales();
  const [targetPhone, setTargetPhone] = useState(initialTargetPhone ?? '');
  const [draft, setDraft] = useState(initialMessage ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const to = targetPhone.trim();
    const content = draft.trim();

    if (to.length === 0) {
      setError(t('message.enterPhoneNumber'));
      return;
    }

    if (content.length === 0) {
      setError(t('message.cannotBeEmpty'));
      return;
    }

    setSubmitting(true);
    const ok = await onSubmit({ targetPhone: to, content });
    setSubmitting(false);

    if (!ok) {
      setError(t('message.failedToSend'));
      return;
    }

    setError(null);
    setDraft('');
    setTargetPhone('');
    onClose();
  };

  const onEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    void submit();
  };

  return (
    <Stack gap={8}>
      <TextInput
        placeholder={t('message.toPlaceholder')}
        value={targetPhone}
        onChange={(event) => {
          setTargetPhone(event.currentTarget.value);
          if (error) setError(null);
        }}
      />

      <TextInput
        placeholder={t('message.writePlaceholder')}
        value={draft}
        onChange={(event) => {
          setDraft(event.currentTarget.value);
          if (error) setError(null);
        }}
        onKeyDown={onEnter}
      />

      {error && (
        <Text size="xs" c="red">
          {error}
        </Text>
      )}

      <Group justify="flex-end" gap={8}>
        <Button size="xs" variant="default" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button size="xs" onClick={() => void submit()} loading={submitting}>
          {t('message.createAndSend')}
        </Button>
      </Group>
    </Stack>
  );
}

export default function Message() {
  const { t } = useLocales();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const { colorScheme } = useMantineColorScheme();
  const [channels, setChannels] = useState<MessageChannel[]>([]);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [loadingChannels, setLoadingChannels] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [selfPhone, setSelfPhone] = useState(MOCK_SELF_PHONE);
  const [error, setError] = useState<string | null>(null);

  const [conversationDraft, setConversationDraft] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const messageEndRef = useRef<HTMLDivElement | null>(null);

  const selectedChannel = useMemo(
    () => channels.find((channel) => channel.id === selectedChannelId) ?? null,
    [channels, selectedChannelId]
  );

  const ownPhoneKey = useMemo(() => normalizePhoneKey(selfPhone), [selfPhone]);

  const filteredChannels = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (term.length === 0) return channels;

    return channels.filter((channel) => {
      const name = (channel.name ?? '').toLowerCase();
      const message = (channel.last_message ?? '').toLowerCase();
      return name.includes(term) || message.includes(term);
    });
  }, [channels, search]);

  const applyChannels = useCallback(
    (nextChannels: MessageChannel[], nextSelfPhone?: string | null) => {
      setChannels(nextChannels);
      setMessageUnreadFromChannels(nextChannels);

      if (typeof nextSelfPhone === 'string' && nextSelfPhone.trim().length > 0) {
        setSelfPhone(nextSelfPhone.trim());
      }

      setSelectedChannelId((current) =>
        current && nextChannels.some((channel) => channel.id === current) ? current : null
      );
    },
    []
  );

  const loadChannels = useCallback(async () => {
    setLoadingChannels(true);

    const browserFallback: MessageChannelsResponse = {
      ok: true,
      channels: mockChannels,
      totalUnread: computeTotalUnread(mockChannels),
      selfPhone: MOCK_SELF_PHONE,
    };

    const response = await fetchNui<MessageChannelsResponse>(
      'message:getChannels',
      { limit: 120 },
      browserFallback
    ).catch(() => browserFallback);

    const nextChannels = normalizeChannels(response.channels);
    applyChannels(nextChannels, response.selfPhone ?? null);

    if (response.ok === false && response.error) {
      setError(response.error);
    } else {
      setError(null);
    }

    setLoadingChannels(false);

    return nextChannels;
  }, [applyChannels]);

  const loadChannelMessages = useCallback(
    async (channelId: number, markRead: boolean) => {
      setLoadingMessages(true);

      const fallbackChannel =
        channels.find((channel) => channel.id === channelId) ??
        mockChannels.find((channel) => channel.id === channelId) ??
        null;

      const fallbackChannels = (channels.length > 0 ? channels : mockChannels).map((channel) =>
        markRead && channel.id === channelId ? { ...channel, unread: 0 } : channel
      );

      const browserFallback: MessageChannelMessagesResponse = {
        ok: true,
        channel: fallbackChannel,
        messages: mockMessages.filter((message) => message.channel_id === channelId),
        channels: fallbackChannels,
        totalUnread: computeTotalUnread(fallbackChannels),
        selfPhone,
      };

      const response = await fetchNui<MessageChannelMessagesResponse>(
        'message:getMessages',
        {
          channelId,
          limit: 600,
          markRead,
        },
        browserFallback
      ).catch(() => browserFallback);

      const nextMessages = normalizeMessages(response.messages);
      setMessages(nextMessages);

      if (Array.isArray(response.channels)) {
        applyChannels(normalizeChannels(response.channels), response.selfPhone ?? null);
      } else if (markRead) {
        setChannels((current) => {
          const next = current.map((channel) =>
            channel.id === channelId ? { ...channel, unread: 0 } : channel
          );
          setMessageUnreadFromChannels(next);
          return next;
        });
      }

      if (typeof response.selfPhone === 'string' && response.selfPhone.trim().length > 0) {
        setSelfPhone(response.selfPhone.trim());
      }

      if (response.ok === false && response.error) {
        setError(response.error);
      } else {
        setError(null);
      }

      setLoadingMessages(false);
    },
    [applyChannels, channels, selfPhone]
  );

  const buildBrowserSendFallback = useCallback(
    (payload: SendMessagePayload): MessageSendResponse => {
      const nowIso = new Date().toISOString();
      const content = payload.content.trim();

      let nextChannels = normalizeChannels(channels.length > 0 ? channels : mockChannels);
      let resolvedChannelId = asPositiveNumber(payload.channelId ?? 0, 0);

      if (resolvedChannelId < 1) {
        const targetPhone = asTrimmedString(payload.targetPhone);
        const targetKey = normalizePhoneKey(targetPhone);

        const existing = nextChannels.find(
          (channel) => normalizePhoneKey(channel.name ?? '') === targetKey
        );

        if (existing) {
          resolvedChannelId = existing.id;
        } else {
          const maxChannelId = nextChannels.reduce(
            (max, channel) => Math.max(max, channel.id),
            100
          );
          resolvedChannelId = maxChannelId + 1;
          nextChannels = [
            {
              id: resolvedChannelId,
              type: 'private',
              name: targetPhone,
              avatar: null,
              last_message: content,
              last_message_at: nowIso,
              created_at: nowIso,
              unread: 0,
            },
            ...nextChannels,
          ];
        }
      }

      nextChannels = normalizeChannels(
        nextChannels.map((channel) =>
          channel.id === resolvedChannelId
            ? {
                ...channel,
                last_message: content,
                last_message_at: nowIso,
                unread: 0,
              }
            : channel
        )
      );

      const currentChannelMessages = messages.filter(
        (message) => message.channel_id === resolvedChannelId
      );
      const seedMessages =
        currentChannelMessages.length > 0
          ? currentChannelMessages
          : mockMessages.filter((message) => message.channel_id === resolvedChannelId);

      const maxMessageId = seedMessages.reduce((max, message) => Math.max(max, message.id), 1000);
      const nextMessage: MessageRow = {
        id: maxMessageId + 1,
        channel_id: resolvedChannelId,
        sender_phone: selfPhone,
        content,
        type: 'text',
        is_deleted: 0,
        created_at: nowIso,
        reply_to_id: null,
        forwarded: 0,
      };

      const nextMessages = normalizeMessages([...seedMessages, nextMessage]);

      return {
        ok: true,
        channelId: resolvedChannelId,
        message: nextMessage,
        messages: nextMessages,
        channels: nextChannels,
        totalUnread: computeTotalUnread(nextChannels),
        selfPhone,
      };
    },
    [channels, messages, selfPhone]
  );

  const sendMessage = useCallback(
    async (payload: SendMessagePayload) => {
      const content = payload.content.trim();
      if (content.length === 0) {
        setError(t('message.cannotBeEmpty'));
        return false;
      }

      const channelId = asPositiveNumber(payload.channelId ?? 0, 0);
      const targetPhone = asTrimmedString(payload.targetPhone);

      if (channelId < 1 && targetPhone.length === 0) {
        setError(t('message.enterPhoneToCreate'));
        return false;
      }

      setSendingMessage(true);

      const browserFallback = buildBrowserSendFallback({
        channelId: channelId > 0 ? channelId : undefined,
        targetPhone: targetPhone.length > 0 ? targetPhone : undefined,
        content,
      });

      const response = await fetchNui<MessageSendResponse>(
        'message:send',
        {
          channelId: channelId > 0 ? channelId : undefined,
          targetPhone: targetPhone.length > 0 ? targetPhone : undefined,
          content,
          type: 'text',
        },
        browserFallback
      ).catch(
        (): MessageSendResponse => ({
          ok: false,
          error: t('message.failedToSend'),
        })
      );

      if (response.ok !== true) {
        setError(response.error ?? t('message.failedToSend'));
        setSendingMessage(false);
        return false;
      }

      if (Array.isArray(response.channels)) {
        applyChannels(normalizeChannels(response.channels), response.selfPhone ?? null);
      }

      if (typeof response.selfPhone === 'string' && response.selfPhone.trim().length > 0) {
        setSelfPhone(response.selfPhone.trim());
      }

      const resolvedChannelId = asPositiveNumber(
        response.channelId ?? response.channel?.id ?? channelId,
        0
      );

      if (resolvedChannelId > 0) {
        setSelectedChannelId(resolvedChannelId);

        if (Array.isArray(response.messages)) {
          setMessages(normalizeMessages(response.messages));
        } else {
          const normalizedMessage = normalizeMessage(response.message);
          if (normalizedMessage) {
            setMessages((current) => normalizeMessages([...current, normalizedMessage]));
          } else {
            void loadChannelMessages(resolvedChannelId, true);
          }
        }
      }

      setError(null);
      setSendingMessage(false);
      return true;
    },
    [applyChannels, buildBrowserSendFallback, loadChannelMessages, t]
  );

  useEffect(() => {
    setStatusBarOverride(colorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, [colorScheme]);

  useEffect(() => {
    void loadChannels();
  }, [loadChannels]);

  useEffect(() => {
    if (!selectedChannelId || loadingMessages) return;

    const frame = window.requestAnimationFrame(() => {
      messageEndRef.current?.scrollIntoView({ block: 'end', behavior: 'auto' });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [loadingMessages, messages, selectedChannelId]);

  useNuiEvent<unknown>('message:channelsUpdate', (payload) => {
    if (Array.isArray(payload)) {
      applyChannels(normalizeChannels(payload));
      return;
    }

    const data = asRecord(payload);
    if (!data) return;

    const nextChannels = normalizeChannels(data.channels);
    applyChannels(nextChannels, asOptionalString(data.selfPhone));
  });

  useNuiEvent<unknown>('message:refresh', (payload) => {
    const data = asRecord(payload);
    const refreshedChannelId = asPositiveNumber(data?.channelId ?? 0, 0);

    void loadChannels().then((nextChannels) => {
      if (!selectedChannelId) return;

      if (refreshedChannelId > 0 && refreshedChannelId !== selectedChannelId) {
        return;
      }

      if (!nextChannels.some((channel) => channel.id === selectedChannelId)) {
        return;
      }

      void loadChannelMessages(selectedChannelId, true);
    });
  });

  const openChannel = (channel: MessageChannel) => {
    setSelectedChannelId(channel.id);
    setConversationDraft('');
    void loadChannelMessages(channel.id, true);
  };

  const closeConversation = () => {
    setSelectedChannelId(null);
    setConversationDraft('');
    setMessages([]);
  };

  const handleSendConversationMessage = async () => {
    if (!selectedChannelId) return;

    const sent = await sendMessage({
      channelId: selectedChannelId,
      content: conversationDraft,
    });

    if (sent) {
      setConversationDraft('');
    }
  };

  const onConversationMessageEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    void handleSendConversationMessage();
  };

  const openCreateMessageDrawer = useCallback(
    (options?: { targetPhone?: string; message?: string }) => {
      openDrawer({
        title: t('message.createMessage'),
        height: '46%',
      children: (
        <CreateMessageDrawerContent
          initialTargetPhone={options?.targetPhone}
          initialMessage={options?.message}
          onClose={closeDrawer}
          onSubmit={(payload) =>
            sendMessage({
              targetPhone: payload.targetPhone,
              content: payload.content,
            })
          }
        />
      ),
    });
    },
    [closeDrawer, openDrawer, sendMessage, t]
  );

  useEffect(() => {
    const composeIntent = consumeComposeIntent();
    if (!composeIntent) return;

    openCreateMessageDrawer({
      targetPhone: composeIntent.targetPhone,
      message: composeIntent.message,
    });
  }, [openCreateMessageDrawer]);

  const openMessageOptionsDrawer = useCallback(() => {
    openDrawer({
      title: t('message.title'),
      height: '32%',
      children: (
        <Stack gap={8}>
          <Button
            variant="light"
            leftSection={<Icon icon="solar:document-add-linear" width="24" height="24" />}
            onClick={() => openCreateMessageDrawer()}
          >
            {t('message.createMessage')}
          </Button>
        </Stack>
      ),
    });
  }, [openCreateMessageDrawer, openDrawer, t]);

  const renderList = () => (
    <Box mt={5} h="100%" style={{ display: 'flex', flexDirection: 'column' }}>
      <Group justify="space-between" align="center" wrap="nowrap">
        <Text fw={700}>{t('message.title')}</Text>

        <ActionIcon variant="light" onClick={openMessageOptionsDrawer}>
          <Icon icon="solar:document-add-linear" width="18" height="18" />
        </ActionIcon>
      </Group>

      <TextInput
        mt={8}
        placeholder={t('common.search')}
        value={search}
        onChange={(event) => setSearch(event.currentTarget.value)}
        leftSection={<Icon icon="heroicons:magnifying-glass-16-solid" width="16" height="16" />}
      />

      <ScrollArea mt={8} style={{ flex: 1 }}>
        {loadingChannels ? (
          <Center py="xl">
            <Loader size="sm" />
          </Center>
        ) : filteredChannels.length > 0 ? (
          filteredChannels.map((channel) => (
            <MessageCard key={channel.id} channel={channel} onClick={openChannel} />
          ))
        ) : (
          <Center py="xl">
            <Text size="sm" c="dimmed">
              {t('message.noConversationsFound')}
            </Text>
          </Center>
        )}
      </ScrollArea>
    </Box>
  );

  const renderConversation = () => (
    <>
      <Box h="100%" style={{ display: 'flex', flexDirection: 'column' }}>
        <Group justify="space-between" wrap="nowrap" mt={5}>
          <ActionIcon
            size={'lg'}
            variant="subtle"
            // color="gray"
            onClick={closeConversation}
            style={{
              position: 'relative',
              top: '-20px',
            }}
          >
            <Icon icon="solar:alt-arrow-left-outline" width="20" height="20" />
          </ActionIcon>
          <div>
            <Center>
              <Avatar
                size={62}
                radius="xl"
                name={resolveChannelTitle(selectedChannel, t)}
                color="initials"
              ></Avatar>
            </Center>
            <Text ta="center" fw={700} lineClamp={1}>
              {resolveChannelTitle(selectedChannel, t)}
            </Text>
          </div>
          <div></div>
        </Group>

        <ScrollArea mt={10} h={450} w={280} offsetScrollbars scrollbarSize={4} scrollHideDelay={0}>
          {loadingMessages ? (
            <Center py="xl">
              <Loader size="sm" />
            </Center>
          ) : messages.length > 0 ? (
            <Stack gap={8}>
              {messages.map((message) => {
                const isOwn = normalizePhoneKey(message.sender_phone) === ownPhoneKey;
                const bubbleBg =
                  colorScheme === 'dark'
                    ? isOwn
                      ? '#305fbc'
                      : '#1f1f1f'
                    : isOwn
                      ? '#dbe9ff'
                      : '#f3f3f3';

                return (
                  <Box
                    key={message.id}
                    style={{
                      display: 'flex',
                      justifyContent: isOwn ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <Box
                      style={{
                        maxWidth: '90%',
                        background: bubbleBg,
                        padding: '8px 10px',
                        borderRadius: 12,
                      }}
                    >
                      {!isOwn && (
                        <Text size="10px" c="dimmed" mb={3}>
                          {message.sender_phone}
                        </Text>
                      )}

                      <Text size="sm"> {message.content ?? `[${message.type}]`}</Text>

                      <Text size="10px" c="dimmed" ta="right" mt={4}>
                        {formatMessageTime(message.created_at)}
                      </Text>
                    </Box>
                  </Box>
                );
              })}
              <div ref={messageEndRef} />
            </Stack>
          ) : (
            <Center py="xl">
              <Text size="sm" c="dimmed">
                {t('message.noMessagesInConversation')}
              </Text>
            </Center>
          )}
        </ScrollArea>
        <Group mt={8} gap={8} wrap="nowrap">
          <ActionIcon
            size={'lg'}
            variant="light"
            onClick={() => void handleSendConversationMessage()}
            loading={sendingMessage}
          >
            <Icon icon="solar:add-circle-broken" width="24" height="24" />
          </ActionIcon>
          <TextInput
            style={{ flex: 1 }}
            placeholder={t('message.writePlaceholder')}
            value={conversationDraft}
            onChange={(event) => setConversationDraft(event.currentTarget.value)}
            onKeyDown={onConversationMessageEnter}
          />

          <ActionIcon
            color={'green'}
            size={'lg'}
            variant="light"
            onClick={() => void handleSendConversationMessage()}
            loading={sendingMessage}
          >
            <Icon icon="solar:arrow-up-bold" width="24" height="24" />
            {/* <Icon icon="solar:map-arrow-square-bold" width="24" height="24" /> */}
          </ActionIcon>
        </Group>
      </Box>
    </>
  );

  return (
    <Box p="sm" h="100%" w="100%" bg={colorScheme === 'dark' ? 'black' : 'white'} pt="xl">
      {selectedChannelId ? renderConversation() : renderList()}

      {error && (
        <Text size="xs" c="red" mt={6}>
          {error}
        </Text>
      )}
    </Box>
  );
}
