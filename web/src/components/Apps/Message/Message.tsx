import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMantineColorScheme } from '@mantine/core';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { useLocales } from '../../../providers/LocaleProvider';
import { setMessageUnreadFromChannels } from '../../../stores/messageUnread';
import { fetchPhotosLibrary } from '../../../stores/photosStore';
import { ensureSecureUrl } from '../../../utils/cdn';
import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';
import { notifyAction } from '../../../utils/notify';
import { digitsOnly, matchesPhone } from '../../../utils/phoneNumber';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { useAppActive, useAppStatusBar } from '../appActive';
import { mockContacts } from '../Phone/phone.mock';
import type { PhoneContact } from '../Phone/phone.types';
import { normalizeContacts } from '../Phone/phoneFormat';
import type { AttachmentKind } from './AttachmentPanels';
import { consumeComposeIntent } from './composeIntent';
import type { PendingMedia } from './ComposerExtras';
import GroupInfoSheet, { type GroupApi } from './GroupInfoSheet';
import { normalizePhoneKey } from './messageFormat';
import MessageInbox, { type InboxFavourite } from './MessageInbox';
import MessageThread, { type ThreadAttachments } from './MessageThread';
import { mockChannels, mockGroupMembers, mockMessages } from './mock';
import NewMessageSheet, { type ChatAction, type NewConversation } from './NewMessageSheet';
import {
  REACTION_EMOJIS,
  type GroupInfoResponse,
  type MessageChannel,
  type MessageChannelMessagesResponse,
  type MessageChannelsResponse,
  type MessageReaction,
  type MessageRow,
  type MessageSendResponse,
} from './types';

const MOCK_SELF_PHONE = 'MY_PHONE';

type SendMessagePayload = {
  channelId?: number;
  targetPhone?: string;
  content: string;
  type?: MessageRow['type'];
  /** NUI callback to use; defaults to message:send. */
  endpoint?: string;
  /** Extra fields for the endpoint (money amount, message id...). */
  extra?: Record<string, unknown>;
  /** Report the error to the caller only, not above the composer. */
  silent?: boolean;
};

const MOCK_LOCATION = JSON.stringify({
  x: 195.2,
  y: -933.8,
  z: 30.7,
  street: 'Vinewood Boulevard',
  area: 'Vinewood',
});

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object') return null;
  return value as Record<string, unknown>;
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
    last_message_type: data.last_message_type ? normalizeMessageType(data.last_message_type) : null,
    last_message_deleted: asNonNegativeNumber(data.last_message_deleted) >= 1,
    last_message_at: normalizeTimestamp(data.last_message_at ?? data.created_at),
    created_at: normalizeTimestamp(data.created_at),
    member_count: asNonNegativeNumber(data.member_count) || undefined,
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

function normalizeReactions(raw: unknown): MessageReaction[] {
  if (!Array.isArray(raw)) return [];
  const reactions: MessageReaction[] = [];
  for (const entry of raw) {
    const data = asRecord(entry);
    const phone = asTrimmedString(data?.phone);
    const emoji = REACTION_EMOJIS.find((value) => value === data?.emoji);
    if (phone && emoji) reactions.push({ phone, emoji });
  }
  return reactions;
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
    reactions: normalizeReactions(data.reactions),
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

function resolveChannelTitle(
  channel: MessageChannel | null,
  t: (k: string) => string,
  getContactDisplayName: (phone: string | null) => string | null
) {
  if (!channel) return t('message.title');
  if (channel.type === 'group') {
    return typeof channel.name === 'string' && channel.name.trim().length > 0
      ? channel.name.trim()
      : t('message.groupChat');
  }
  const phone = typeof channel.name === 'string' ? channel.name.trim() : null;
  const contactName = phone ? getContactDisplayName(phone) : null;
  return contactName ?? phone ?? t('common.unknown');
}

function getContactDisplayNameFromList(
  contacts: PhoneContact[],
  phone: string | null
): string | null {
  if (!phone || contacts.length === 0) return null;
  const key = normalizePhoneKey(phone);
  const contact = contacts.find((c) => normalizePhoneKey(c.number) === key);
  return contact ? contact.name : null;
}

export default function Message() {
  const { t } = useLocales();
  const { colorScheme } = useMantineColorScheme();
  const [channels, setChannels] = useState<MessageChannel[]>([]);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [contacts, setContacts] = useState<PhoneContact[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [loadingChannels, setLoadingChannels] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [selfPhone, setSelfPhone] = useState<string | null>(null);
  const [channelsError, setChannelsError] = useState<string | null>(null);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [composer, setComposer] = useState<{
    opened: boolean;
    targetPhone?: string;
    message?: string;
  }>({ opened: false });

  const [threadAction, setThreadAction] = useState<{
    channelId: number;
    kind: AttachmentKind;
  } | null>(null);
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  // Browser preview only: the mock server's channels and messages.
  const mockState = useRef<{ channels: MessageChannel[] | null; messages: MessageRow[] }>({
    channels: null,
    messages: [...mockMessages],
  });

  const getContactDisplayName = useCallback(
    (phone: string | null) => getContactDisplayNameFromList(contacts, phone),
    [contacts]
  );

  const [conversationDraft, setConversationDraft] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const pendingSend = useRef(false);
  const activeConversation = useRef<{ id: number | null }>({ id: null });
  const latestChannelsRequest = useRef(0);
  const latestMessagesRequest = useRef(0);
  const contactsVersion = useRef(0);

  const selectedChannel = useMemo(
    () => channels.find((channel) => channel.id === selectedChannelId) ?? null,
    [channels, selectedChannelId]
  );

  const ownPhoneKey = useMemo(() => normalizePhoneKey(selfPhone), [selfPhone]);

  const resolveTitle = useCallback(
    (channel: MessageChannel) => resolveChannelTitle(channel, t, getContactDisplayName),
    [getContactDisplayName, t]
  );

  const filteredChannels = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (term.length === 0) return channels;

    return channels.filter((channel) => {
      const title = resolveTitle(channel).toLowerCase();
      const name = (channel.name ?? '').toLowerCase();
      const message = (channel.last_message ?? '').toLowerCase();
      return (
        title.includes(term) ||
        name.includes(term) ||
        message.includes(term) ||
        matchesPhone(name, term) ||
        matchesPhone(title, term)
      );
    });
  }, [channels, resolveTitle, search]);

  const totalUnread = useMemo(() => computeTotalUnread(channels), [channels]);

  const selectConversation = useCallback((id: number | null) => {
    activeConversation.current = { id };
    setSelectedChannelId(id);
    setConversationDraft('');
    setMessages([]);
    setMessagesError(null);
    setSendError(null);
    setLoadingMessages(false);
  }, []);

  const applyChannels = useCallback(
    (nextChannels: MessageChannel[], nextSelfPhone?: string | null) => {
      setChannels(nextChannels);
      if (isEnvBrowser()) mockState.current.channels = nextChannels;
      setMessageUnreadFromChannels(nextChannels);

      if (typeof nextSelfPhone === 'string' && nextSelfPhone.trim().length > 0) {
        setSelfPhone(nextSelfPhone.trim());
      }

      const { id } = activeConversation.current;
      if (id !== null && !nextChannels.some((channel) => channel.id === id)) {
        selectConversation(null);
      }
    },
    [selectConversation]
  );

  const loadChannels = useCallback(async () => {
    const request = ++latestChannelsRequest.current;
    setLoadingChannels(true);
    try {
      const response = await fetchNui<MessageChannelsResponse>(
        'message:getChannels',
        { limit: 120 },
        {
          ok: true,
          channels: mockState.current.channels ?? mockChannels,
          selfPhone: MOCK_SELF_PHONE,
        }
      );
      if (request !== latestChannelsRequest.current) return;
      if (response?.ok !== true) {
        setChannelsError(t(response?.error || 'message.failedToLoadChannels'));
        return;
      }
      applyChannels(normalizeChannels(response.channels), response.selfPhone);
      setChannelsError(null);
    } catch {
      if (request === latestChannelsRequest.current) {
        setChannelsError(t('message.failedToLoadChannels'));
      }
    } finally {
      if (request === latestChannelsRequest.current) setLoadingChannels(false);
    }
  }, [applyChannels, t]);

  const loadChannelMessages = useCallback(
    async (channelId: number) => {
      const conversation = activeConversation.current;
      if (conversation.id !== channelId) return;
      const request = ++latestMessagesRequest.current;
      const isCurrent = () =>
        activeConversation.current === conversation && request === latestMessagesRequest.current;
      setLoadingMessages(true);
      try {
        const response = await fetchNui<MessageChannelMessagesResponse>(
          'message:getMessages',
          { channelId, limit: 600, markRead: true },
          isEnvBrowser()
            ? {
                ok: true,
                messages: mockState.current.messages.filter(
                  (message) => message.channel_id === channelId
                ),
                channels: (mockState.current.channels ?? channels).map((channel) =>
                  channel.id === channelId ? { ...channel, unread: 0 } : channel
                ),
                selfPhone: MOCK_SELF_PHONE,
              }
            : undefined
        );
        if (!isCurrent()) return;
        if (response?.ok !== true) {
          setMessagesError(t(response?.error || 'message.failedToLoadMessages'));
          return;
        }
        if (Array.isArray(response.channels)) {
          applyChannels(normalizeChannels(response.channels), response.selfPhone);
        }
        if (isCurrent()) {
          setMessages(
            normalizeMessages(response.messages).filter((row) => row.channel_id === channelId)
          );
          setMessagesError(null);
        }
      } catch {
        if (isCurrent()) setMessagesError(t('message.failedToLoadMessages'));
      } finally {
        if (isCurrent()) setLoadingMessages(false);
      }
    },
    [applyChannels, channels, t]
  );

  const buildBrowserSendFallback = useCallback(
    (payload: SendMessagePayload): MessageSendResponse => {
      const nowIso = new Date().toISOString();
      const endpoint = payload.endpoint ?? 'message:send';
      let type: MessageRow['type'] = payload.type ?? 'text';
      let content = payload.content.trim();
      if (endpoint === 'message:sendLocation') {
        type = 'location';
        content = MOCK_LOCATION;
      } else if (endpoint === 'message:sendMoney') {
        const kind = payload.extra?.kind === 'request' ? 'request' : 'send';
        type = 'money';
        content = JSON.stringify({
          kind,
          amount: Number(payload.extra?.amount) || 0,
          status: kind === 'send' ? 'paid' : 'pending',
        });
      }
      const preview = type === 'text' ? content : null;

      let nextChannels = normalizeChannels(mockState.current.channels ?? mockChannels);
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
              last_message: preview,
              last_message_type: type,
              last_message_at: nowIso,
              created_at: nowIso,
              unread: 0,
            },
            ...nextChannels,
          ];
        }
      }

      // Deleting or paying adds no message, so the inbox row stays as it is.
      const addsMessage =
        endpoint !== 'message:deleteMessage' &&
        endpoint !== 'message:payRequest' &&
        endpoint !== 'message:react';
      nextChannels = normalizeChannels(
        nextChannels.map((channel) =>
          addsMessage && channel.id === resolvedChannelId
            ? {
                ...channel,
                last_message: preview,
                last_message_type: type,
                last_message_at: nowIso,
                unread: 0,
              }
            : channel
        )
      );

      const seedMessages = mockState.current.messages.filter(
        (message) => message.channel_id === resolvedChannelId
      );
      const store = (rows: MessageRow[]) => {
        mockState.current.messages = [
          ...mockState.current.messages.filter((row) => row.channel_id !== resolvedChannelId),
          ...rows,
        ];
        return rows;
      };

      if (endpoint === 'message:deleteMessage') {
        const deletedId = Number(payload.extra?.messageId);
        return {
          ok: true,
          channelId: resolvedChannelId,
          messages: store(
            seedMessages.map((row) =>
              row.id === deletedId ? { ...row, is_deleted: 1, content: null, reactions: [] } : row
            )
          ),
          channels: nextChannels,
          selfPhone: MOCK_SELF_PHONE,
        };
      }

      if (endpoint === 'message:react') {
        const messageId = Number(payload.extra?.messageId);
        const emoji = REACTION_EMOJIS.find((value) => value === payload.extra?.emoji);
        return {
          ok: true,
          channelId: resolvedChannelId,
          messages: store(
            seedMessages.map((row) => {
              if (row.id !== messageId || !emoji) return row;
              const mine = row.reactions.find((r) => r.phone === MOCK_SELF_PHONE);
              const others = row.reactions.filter((r) => r.phone !== MOCK_SELF_PHONE);
              return {
                ...row,
                reactions:
                  mine?.emoji === emoji ? others : [...others, { phone: MOCK_SELF_PHONE, emoji }],
              };
            })
          ),
          channels: nextChannels,
          selfPhone: MOCK_SELF_PHONE,
        };
      }

      if (endpoint === 'message:payRequest') {
        // Paying marks the request instead of adding a message.
        const paidId = Number(payload.extra?.messageId);
        return {
          ok: true,
          channelId: resolvedChannelId,
          messages: store(
            seedMessages.map((row) =>
              row.id === paidId && row.content
                ? {
                    ...row,
                    content: JSON.stringify({ ...JSON.parse(row.content), status: 'paid' }),
                  }
                : row
            )
          ),
          channels: nextChannels,
          selfPhone: MOCK_SELF_PHONE,
        };
      }

      const maxMessageId = mockState.current.messages.reduce(
        (max, message) => Math.max(max, message.id),
        1000
      );
      const nextMessage: MessageRow = {
        id: maxMessageId + 1,
        channel_id: resolvedChannelId,
        sender_phone: MOCK_SELF_PHONE,
        content,
        type,
        is_deleted: 0,
        created_at: nowIso,
        reply_to_id: asPositiveNumber(payload.extra?.replyToId) || null,
        forwarded: 0,
        reactions: [],
      };

      const nextMessages = store(normalizeMessages([...seedMessages, nextMessage]));

      return {
        ok: true,
        channelId: resolvedChannelId,
        message: nextMessage,
        messages: nextMessages,
        channels: nextChannels,
        totalUnread: computeTotalUnread(nextChannels),
        selfPhone: MOCK_SELF_PHONE,
      };
    },
    []
  );

  const sendMessage = useCallback(
    async (payload: SendMessagePayload): Promise<string | null> => {
      const fail = (error: string) => {
        if (!payload.silent) setSendError(error);
        return error;
      };
      if (pendingSend.current) return t('message.failedToSend');
      const type = payload.type ?? 'text';
      const content = payload.content.trim();
      if (type === 'text' && !payload.endpoint && content.length === 0) {
        return fail(t('message.cannotBeEmpty'));
      }

      const channelId = asPositiveNumber(payload.channelId ?? 0, 0);
      const targetPhone = asTrimmedString(payload.targetPhone);

      if (channelId < 1 && targetPhone.length === 0) {
        return fail(t('message.enterPhoneToCreate'));
      }

      const conversation = activeConversation.current;
      pendingSend.current = true;
      setSendingMessage(true);
      setSendError(null);
      try {
        const sendPayload = {
          ...payload.extra,
          channelId: channelId || undefined,
          targetPhone: targetPhone || undefined,
          content,
          type,
        };
        const response = await fetchNui<MessageSendResponse>(
          payload.endpoint ?? 'message:send',
          sendPayload,
          isEnvBrowser() ? buildBrowserSendFallback(payload) : undefined
        );
        if (response?.ok !== true) {
          const error = t(response?.error || 'message.failedToSend');
          return activeConversation.current === conversation ? fail(error) : error;
        }

        if (Array.isArray(response.channels)) {
          applyChannels(normalizeChannels(response.channels), response.selfPhone);
        }
        const resolvedId = asPositiveNumber(
          response.channelId ?? response.channel?.id ?? channelId
        );
        if (resolvedId && activeConversation.current === conversation) {
          if (conversation.id !== resolvedId) selectConversation(resolvedId);
          const nextMessages = normalizeMessages(response.messages).filter(
            (row) => row.channel_id === resolvedId
          );
          if (nextMessages.length > 0) {
            latestMessagesRequest.current++;
            setLoadingMessages(false);
            setMessagesError(null);
            setMessages(nextMessages);
          } else {
            const row = normalizeMessage(response.message);
            if (row?.channel_id === resolvedId && conversation.id === resolvedId) {
              setMessages((current) => normalizeMessages([...current, row]));
            } else {
              void loadChannelMessages(resolvedId);
            }
          }
        }
        return null;
      } catch {
        return fail(t('message.failedToSend'));
      } finally {
        pendingSend.current = false;
        setSendingMessage(false);
      }
    },
    [applyChannels, buildBrowserSendFallback, loadChannelMessages, selectConversation, t]
  );

  /** Marks conversations read (the server call is per channel). */
  const markRead = useCallback(
    async (channelIds: number[]) => {
      const ids = new Set(channelIds);
      const mock: MessageChannelsResponse | undefined = isEnvBrowser()
        ? {
            ok: true,
            channels: channels.map((c) => (ids.has(c.id) ? { ...c, unread: 0 } : c)),
            selfPhone: MOCK_SELF_PHONE,
          }
        : undefined;
      let latest: MessageChannelsResponse | null = null;
      for (const channelId of channelIds) {
        latest = await fetchNui<MessageChannelsResponse>(
          'message:markRead',
          { channelId },
          mock
        ).catch(() => null);
      }
      if (latest?.ok === true && Array.isArray(latest.channels)) {
        applyChannels(normalizeChannels(latest.channels), latest.selfPhone);
      } else {
        void loadChannels();
      }
    },
    [applyChannels, channels, loadChannels]
  );

  /** Deletes conversations from this player's inbox (history included). */
  const deleteChannels = useCallback(
    async (channelIds: number[]) => {
      const ids = new Set(channelIds);
      const response = await fetchNui<MessageChannelsResponse>(
        'message:deleteChannels',
        { channelIds },
        isEnvBrowser()
          ? {
              ok: true,
              channels: channels.filter((c) => !ids.has(c.id)),
              selfPhone: MOCK_SELF_PHONE,
            }
          : undefined
      ).catch(() => null);
      if (response?.ok !== true || !Array.isArray(response.channels)) {
        setChannelsError(t(response?.error || 'message.deleteFailed'));
        return false;
      }
      applyChannels(normalizeChannels(response.channels), response.selfPhone);
      notifyAction(
        'message',
        t('apps.message'),
        t('notify.deletedCount', { count: channelIds.length })
      );
      return true;
    },
    [applyChannels, channels, t]
  );

  useAppStatusBar(colorScheme === 'dark' ? 'light' : 'dark');

  useEffect(() => {
    void loadChannels();
  }, [loadChannels]);

  useEffect(() => {
    let active = true;
    const version = contactsVersion.current;
    void fetchNui<PhoneContact[]>('phone:getContacts', {}, mockContacts)
      .then((raw) => {
        if (active && version === contactsVersion.current) {
          setContacts(normalizeContacts(raw));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useNuiEvent<unknown>('phone:contactsUpdate', (payload) => {
    contactsVersion.current += 1;
    setContacts(normalizeContacts(payload));
  });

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
    const { id } = activeConversation.current;
    const refreshedChannelId = asPositiveNumber(asRecord(payload)?.channelId);
    if (id && (!refreshedChannelId || refreshedChannelId === id)) {
      void loadChannelMessages(id);
    }
  });

  const openChannel = useCallback(
    (channel: MessageChannel) => {
      selectConversation(channel.id);
      void loadChannelMessages(channel.id);
    },
    [loadChannelMessages, selectConversation]
  );

  const openComposer = useCallback((options?: { targetPhone?: string; message?: string }) => {
    setComposer({ opened: true, ...options });
  }, []);

  // Checked each time Messages comes to the front: it stays mounted in the background.
  const active = useAppActive();
  useEffect(() => {
    if (!active) return;
    const composeIntent = consumeComposeIntent();
    if (!composeIntent) return;
    openComposer({ targetPhone: composeIntent.targetPhone, message: composeIntent.message });
  }, [active, openComposer]);

  /** Private chat with this number, if one exists. */
  const findPrivateChannel = useCallback(
    (number: string) => {
      const key = normalizePhoneKey(number);
      return channels.find(
        (channel) => channel.type === 'private' && normalizePhoneKey(channel.name) === key
      );
    },
    [channels]
  );

  // Favourite contacts, or the most recent chats when there are none.
  const favourites = useMemo<InboxFavourite[]>(() => {
    const favContacts = contacts.filter((contact) => contact.favorite);
    if (favContacts.length > 0) {
      return favContacts.slice(0, 12).map((contact) => {
        const channel = findPrivateChannel(contact.number);
        return {
          key: `c:${contact.number}`,
          name: contact.name,
          avatar: contact.avatar ?? channel?.avatar,
          unread: channel?.unread ?? 0,
          onOpen: () =>
            channel ? openChannel(channel) : openComposer({ targetPhone: contact.number }),
        };
      });
    }
    return channels.slice(0, 6).map((channel) => ({
      key: `ch:${channel.id}`,
      name: resolveTitle(channel),
      avatar: channel.avatar,
      unread: channel.unread ?? 0,
      group: channel.type === 'group',
      onOpen: () => openChannel(channel),
    }));
  }, [channels, contacts, findPrivateChannel, openChannel, openComposer, resolveTitle]);

  const handleSendConversationMessage = async (replyToId?: number) => {
    const conversation = activeConversation.current;
    if (!conversation.id) return null;
    const failure = await sendMessage({
      channelId: conversation.id,
      content: conversationDraft,
      extra: replyToId ? { replyToId } : undefined,
    });
    if (failure === null && activeConversation.current === conversation) {
      setConversationDraft((current) => (current === conversationDraft ? '' : current));
    }
    return failure;
  };

  /** Reactions skip the send lock, so reacting never waits on (or blocks) a message being sent. */
  const reactToMessage = async (channelId: number, messageId: number, emoji: string) => {
    const response = await fetchNui<MessageSendResponse>(
      'message:react',
      { channelId, messageId, emoji },
      isEnvBrowser()
        ? buildBrowserSendFallback({
            channelId,
            content: '',
            endpoint: 'message:react',
            extra: { messageId, emoji },
          })
        : undefined
    ).catch(() => null);
    if (response?.ok !== true) return t(response?.error || 'message.failedToSend');
    const rows = normalizeMessages(response.messages).filter((row) => row.channel_id === channelId);
    if (rows.length > 0 && activeConversation.current.id === channelId) {
      latestMessagesRequest.current++;
      setMessages(rows);
    }
    return null;
  };

  /** Copies a message into other conversations; resolves to an error or null. */
  const forwardMessage = useCallback(
    async (messageId: number, channelIds: number[]) => {
      const response = await fetchNui<MessageChannelsResponse>(
        'message:forward',
        { messageId, channelIds },
        isEnvBrowser() ? { ok: true, channels, selfPhone: MOCK_SELF_PHONE } : undefined
      ).catch(() => null);
      if (response?.ok !== true) return t(response?.error || 'message.failedToSend');
      if (Array.isArray(response.channels)) {
        applyChannels(normalizeChannels(response.channels), response.selfPhone);
      }
      notifyAction('message', t('apps.message'), t('message.forwarded'));
      return null;
    },
    [applyChannels, channels, t]
  );

  /** Group calls: applies the returned inbox on success. */
  const groupCall = useCallback(
    async (event: string, data: Record<string, unknown>, mock?: GroupInfoResponse) => {
      const response = await fetchNui<GroupInfoResponse>(event, data, mock).catch(() => null);
      if (response?.ok === true && Array.isArray(response.channels)) {
        applyChannels(normalizeChannels(response.channels), response.selfPhone);
      }
      return response;
    },
    [applyChannels]
  );

  /** Mock server for group calls in the browser preview. */
  const mockGroup = (channelId: number, change?: (channel: MessageChannel) => MessageChannel) => {
    if (!isEnvBrowser()) return undefined;
    const current = mockState.current.channels ?? channels;
    const members = mockGroupMembers[channelId] ?? [];
    const nextChannels = current.map((channel) =>
      channel.id === channelId
        ? { ...(change ? change(channel) : channel), member_count: members.length }
        : channel
    );
    const self = members.find((m) => m.phone === MOCK_SELF_PHONE);
    return {
      ok: true,
      channel: nextChannels.find((channel) => channel.id === channelId) ?? null,
      members,
      isAdmin: self?.role === 'admin',
      selfPhone: MOCK_SELF_PHONE,
      channels: nextChannels,
    } satisfies GroupInfoResponse;
  };

  /** Finds or creates the chat for the sheet's recipients; one person is a private chat. */
  const ensureConversation = async (
    conversation: NewConversation
  ): Promise<{ channelId: number } | { error: string }> => {
    const { recipients } = conversation;
    if (recipients.length === 0) return { error: t('message.enterPhoneNumber') };
    const nowIso = new Date().toISOString();
    const current = mockState.current.channels ?? channels;
    const nextId = current.reduce((max, channel) => Math.max(max, channel.id), 100) + 1;

    if (recipients.length === 1) {
      const existing = findPrivateChannel(recipients[0].number);
      if (existing) return { channelId: existing.id };
      const response = await groupCall(
        'message:openPrivate',
        { targetPhone: recipients[0].number },
        isEnvBrowser()
          ? {
              ok: true,
              channelId: nextId,
              selfPhone: MOCK_SELF_PHONE,
              channels: [
                {
                  id: nextId,
                  type: 'private',
                  name: recipients[0].number,
                  avatar: null,
                  last_message: null,
                  last_message_at: nowIso,
                  created_at: nowIso,
                  unread: 0,
                },
                ...current,
              ],
            }
          : undefined
      );
      const channelId = asPositiveNumber(response?.channelId);
      return response?.ok === true && channelId
        ? { channelId }
        : { error: t(response?.error || 'message.failedToSend') };
    }

    const name =
      conversation.groupName ||
      recipients
        .map((r) => r.name.split(' ')[0])
        .join(', ')
        .slice(0, 60);
    if (isEnvBrowser()) {
      mockGroupMembers[nextId] = [
        { phone: MOCK_SELF_PHONE, role: 'admin' },
        ...recipients.map((r) => ({ phone: r.number, role: 'member' as const })),
      ];
    }
    const response = await groupCall(
      'message:createGroup',
      { members: recipients.map((r) => r.number), name },
      isEnvBrowser()
        ? {
            ok: true,
            channelId: nextId,
            selfPhone: MOCK_SELF_PHONE,
            channels: [
              {
                id: nextId,
                type: 'group',
                name,
                avatar: null,
                last_message: null,
                last_message_at: nowIso,
                created_at: nowIso,
                member_count: recipients.length + 1,
                unread: 0,
              },
              ...current,
            ],
          }
        : undefined
    );
    const channelId = asPositiveNumber(response?.channelId);
    return response?.ok === true && channelId
      ? { channelId }
      : { error: t(response?.error || 'message.groupActionFailed') };
  };

  const submitNewMessage = async (
    conversation: NewConversation,
    content: string,
    media: PendingMedia[]
  ) => {
    const target = await ensureConversation(conversation);
    if ('error' in target) return target.error;
    selectConversation(target.channelId);
    void loadChannelMessages(target.channelId);
    for (const item of media) {
      const failure = await sendMessage({
        channelId: target.channelId,
        type: 'media',
        content: item.src,
        silent: true,
      });
      if (failure) return failure;
    }
    if (content) {
      const failure = await sendMessage({ channelId: target.channelId, content, silent: true });
      if (failure) return failure;
    }
    return null;
  };

  const startChatAction = async (conversation: NewConversation, kind: ChatAction) => {
    const target = await ensureConversation(conversation);
    if ('error' in target) return target.error;
    selectConversation(target.channelId);
    setThreadAction({ channelId: target.channelId, kind });
    void loadChannelMessages(target.channelId);
    return null;
  };

  const takePhoto = async () => {
    const result = await fetchNui<{ url?: string | null }>('takePhoto', {}, { url: null }).catch(
      () => null
    );
    if (!result?.url) return null;
    void fetchPhotosLibrary();
    return ensureSecureUrl(result.url);
  };

  const groupApiFor = (channel: MessageChannel): GroupApi => {
    const channelId = channel.id;
    return {
      load: () => groupCall('message:getGroupInfo', { channelId }, mockGroup(channelId)),
      update: (changes) =>
        groupCall(
          'message:updateGroup',
          { channelId, ...changes },
          mockGroup(channelId, (c) => ({
            ...c,
            name: changes.name ?? c.name,
            avatar: changes.avatar ?? c.avatar,
          }))
        ),
      addMembers: (phones) => {
        if (isEnvBrowser()) {
          mockGroupMembers[channelId] = [
            ...(mockGroupMembers[channelId] ?? []),
            ...phones.map((phone) => ({ phone, role: 'member' as const })),
          ];
        }
        return groupCall(
          'message:addGroupMembers',
          { channelId, members: phones },
          mockGroup(channelId)
        );
      },
      removeMember: (phone) => {
        if (isEnvBrowser()) {
          mockGroupMembers[channelId] = (mockGroupMembers[channelId] ?? []).filter(
            (member) => member.phone !== phone
          );
        }
        return groupCall('message:removeGroupMember', { channelId, phone }, mockGroup(channelId));
      },
      leave: () =>
        groupCall(
          'message:leaveGroup',
          { channelId },
          isEnvBrowser()
            ? {
                ok: true,
                selfPhone: MOCK_SELF_PHONE,
                channels: (mockState.current.channels ?? channels).filter(
                  (c) => c.id !== channelId
                ),
              }
            : undefined
        ),
      remove: () =>
        groupCall(
          'message:deleteGroup',
          { channelId },
          isEnvBrowser()
            ? {
                ok: true,
                selfPhone: MOCK_SELF_PHONE,
                channels: (mockState.current.channels ?? channels).filter(
                  (c) => c.id !== channelId
                ),
              }
            : undefined
        ),
    };
  };

  /** Adds a number to the contacts; resolves to whether it worked. */
  const saveContact = async (name: string, number: string) => {
    const response = await fetchNui<{ ok?: boolean }>(
      'phone:addContact',
      { name, number },
      { ok: true }
    ).catch(() => null);
    if (response?.ok !== true) return false;
    contactsVersion.current += 1;
    setContacts((current) =>
      current.some((c) => normalizePhoneKey(c.number) === normalizePhoneKey(number))
        ? current
        : [...current, { name, number, favorite: false, blocked: false } as PhoneContact]
    );
    notifyAction('message', t('apps.message'), t('notify.savedName', { name }));
    return true;
  };

  const callNumber = async (name: string, phone: string) => {
    type CallReply = { CanCall?: boolean; IsOnline?: boolean; InCall?: boolean };
    const reply = await fetchNui<CallReply>(
      'CallContact',
      {
        ContactData: { name, number: digitsOnly(phone) },
        Anonymous: false,
      },
      { CanCall: true, IsOnline: true, InCall: false }
    ).catch((): CallReply => ({}));
    if (reply.InCall) setSendError(t('phone.alreadyInCall'));
    else if (!reply.IsOnline) setSendError(t('phone.numberOffline'));
    else if (!reply.CanCall) setSendError(t('phone.unableToCall'));
  };

  const attachmentsFor = (channel: MessageChannel): ThreadAttachments => {
    const send = (payload: Omit<SendMessagePayload, 'channelId' | 'silent'>) =>
      sendMessage({ ...payload, channelId: channel.id, silent: true });

    return {
      privateChat: channel.type === 'private',
      contacts,
      savedName: (number) => getContactDisplayName(number),
      takePhoto,
      sendMedia: (url, replyToId) =>
        send({ type: 'media', content: url, extra: replyToId ? { replyToId } : undefined }),
      sendLocation: () => send({ type: 'location', content: '', endpoint: 'message:sendLocation' }),
      sendContact: (contact) =>
        send({
          type: 'contact',
          content: JSON.stringify({ name: contact.name, number: contact.number }),
        }),
      sendVoice: (voice) => send({ type: 'audio', content: JSON.stringify(voice) }),
      sendMoney: (kind, amount) =>
        send({
          type: 'money',
          content: '',
          endpoint: 'message:sendMoney',
          extra: { kind, amount },
        }),
      payRequest: async (messageId) => {
        const failure = await sendMessage({
          channelId: channel.id,
          content: '',
          type: 'money',
          endpoint: 'message:payRequest',
          extra: { messageId },
        });
        return failure === null;
      },
      markLocation: (x, y) =>
        void fetchNui('message:markLocation', { x, y }, { ok: true }).catch(() => {}),
      saveContact,
      openChat: (number) => {
        const existing = findPrivateChannel(number);
        if (existing) openChannel(existing);
        else openComposer({ targetPhone: number });
      },
    };
  };

  const renderThread = (channel: MessageChannel) => {
    const isGroup = channel.type === 'group';
    const phone = !isGroup ? (channel.name?.trim() ?? '') : '';
    const title = resolveTitle(channel);
    const subtitle = isGroup
      ? channel.member_count
        ? t('message.members', { count: channel.member_count })
        : t('message.groupChat')
      : phone && phone !== title
        ? phone
        : '';

    return (
      <MessageThread
        key={channel.id}
        title={title}
        subtitle={subtitle}
        avatar={channel.avatar}
        group={isGroup}
        messages={messages}
        isOwn={(message) => normalizePhoneKey(message.sender_phone) === ownPhoneKey}
        isMe={(senderPhone) => normalizePhoneKey(senderPhone) === ownPhoneKey}
        senderName={(senderPhone) => getContactDisplayName(senderPhone) ?? senderPhone}
        loading={loadingMessages}
        error={messagesError}
        onRetry={() => void loadChannelMessages(channel.id)}
        onBack={() => {
          setThreadAction(null);
          selectConversation(null);
        }}
        onInfo={isGroup ? () => setGroupInfoOpen(true) : undefined}
        initialAction={threadAction?.channelId === channel.id ? threadAction.kind : null}
        onCall={phone ? () => void callNumber(title, phone) : undefined}
        attachments={attachmentsFor(channel)}
        onReact={(messageId, emoji) => reactToMessage(channel.id, messageId, emoji)}
        forwardTargets={channels}
        resolveTitle={resolveTitle}
        onForward={forwardMessage}
        onDeleteMessage={(messageId) =>
          sendMessage({
            channelId: channel.id,
            content: '',
            endpoint: 'message:deleteMessage',
            extra: { messageId },
            silent: true,
          })
        }
        draft={conversationDraft}
        onDraftChange={setConversationDraft}
        onSend={handleSendConversationMessage}
        sending={sendingMessage}
        sendError={sendError}
      />
    );
  };

  return (
    <PhoneAppPage
      scrollable={false}
      inlinePadding={0}
      bottomInset={0}
      // Screens position their content from the top of the display.
      styles={{ root: { paddingTop: 0 }, content: { padding: 0 } }}
    >
      {selectedChannel ? (
        renderThread(selectedChannel)
      ) : (
        <MessageInbox
          channels={filteredChannels}
          favourites={favourites}
          totalUnread={totalUnread}
          search={search}
          onSearchChange={setSearch}
          loading={loadingChannels}
          error={channelsError}
          onRetry={() => void loadChannels()}
          resolveTitle={resolveTitle}
          onOpenChannel={openChannel}
          onCompose={() => openComposer()}
          onMarkRead={markRead}
          onDelete={deleteChannels}
        />
      )}
      <NewMessageSheet
        key={composer.opened ? 'open' : 'closed'}
        opened={composer.opened}
        onClose={() => setComposer((current) => ({ ...current, opened: false }))}
        contacts={contacts}
        initialTarget={composer.targetPhone}
        initialMessage={composer.message}
        onSubmit={submitNewMessage}
        onAction={startChatAction}
        takePhoto={takePhoto}
      />
      {groupInfoOpen && selectedChannel?.type === 'group' && (
        <GroupInfoSheet
          title={resolveTitle(selectedChannel)}
          avatar={selectedChannel.avatar}
          contacts={contacts}
          nameFor={(phone) => getContactDisplayName(phone) ?? phone}
          api={groupApiFor(selectedChannel)}
          onCall={(phone) => void callNumber(getContactDisplayName(phone) ?? phone, phone)}
          onSaveContact={saveContact}
          onClose={() => setGroupInfoOpen(false)}
          onGone={() => {
            setGroupInfoOpen(false);
            selectConversation(null);
          }}
        />
      )}
    </PhoneAppPage>
  );
}
