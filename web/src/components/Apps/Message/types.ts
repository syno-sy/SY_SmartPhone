// src/messages/types.ts
export type ChannelType = 'private' | 'group';

export type MessageType =
  | 'text'
  | 'media'
  | 'audio'
  | 'file'
  | 'audiofile'
  | 'contact'
  | 'location'
  | 'money'
  | 'notes';

export type MessageChannel = {
  id: number;
  type: ChannelType;
  name: string | null;
  avatar: string | null;
  last_message: string | null;
  last_message_at: string; // timestamp as ISO string
  created_at: string; // timestamp as ISO string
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
};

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
