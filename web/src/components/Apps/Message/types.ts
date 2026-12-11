// src/messages/types.ts
export type ChannelType = 'private' | 'group';

export type MessageType =
  'text' | 'media' | 'audio' | 'file' | 'audiofile' | 'contact' | 'location' | 'money' | 'notes';

export type MessageChannel = {
  id: number;
  type: ChannelType;
  name: string | null;
  avatar: string | null;
  last_message: string | null;
  /** Type of the last message; attachments have no last_message text. */
  last_message_type?: MessageType | null;
  /** The last message was deleted; the inbox shows the placeholder. */
  last_message_deleted?: boolean;
  last_message_at: string; // timestamp as ISO string
  created_at: string; // timestamp as ISO string
  /** Number of people in a group, the player included. */
  member_count?: number;
  // UI-only fields:
  unread?: number;
};

export type MessageRow = {
  id: number;
  channel_id: number;
  sender_phone: string;
  content: string | null;
  type: MessageType;
  is_deleted: 0 | 1;
  created_at: string; // ISO string
  reply_to_id: number | null;
  forwarded: 0 | 1;
  reactions: MessageReaction[];
};

/** Reactions the server accepts; one per person. */
export const REACTION_EMOJIS = ['❤️', '👍', '👎', '😂', '😮', '😢'] as const;
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];
export type MessageReaction = { phone: string; emoji: ReactionEmoji };

export type MessageChannelsResponse = {
  ok?: boolean;
  channels?: MessageChannel[];
  totalUnread?: number;
  selfPhone?: string;
  error?: string;
};

export type MessageChannelMessagesResponse = {
  ok?: boolean;
  channel?: MessageChannel | null;
  messages?: MessageRow[];
  channels?: MessageChannel[];
  totalUnread?: number;
  selfPhone?: string;
  error?: string;
};

export type MessageSendResponse = {
  ok?: boolean;
  channelId?: number;
  channel?: MessageChannel | null;
  message?: MessageRow;
  messages?: MessageRow[];
  channels?: MessageChannel[];
  totalUnread?: number;
  selfPhone?: string;
  error?: string;
};

export type GroupMember = { phone: string; role: 'admin' | 'member' };

export type GroupInfoResponse = {
  ok?: boolean;
  channelId?: number;
  channel?: MessageChannel | null;
  members?: GroupMember[];
  isAdmin?: boolean;
  selfPhone?: string;
  channels?: MessageChannel[];
  error?: string;
};
