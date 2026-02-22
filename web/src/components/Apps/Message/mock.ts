// src/messages/mock.ts
import type { MessageChannel, MessageRow } from './types';

const now = new Date();

function minutesAgo(m: number) {
  return new Date(now.getTime() - m * 60_000).toISOString();
}

export const mockChannels: MessageChannel[] = [
  {
    id: 101,
    type: 'private',
    name: 'Riya',
    avatar: null,
    last_message: 'Where are you? 👀',
    last_message_at: minutesAgo(6),
    created_at: minutesAgo(5000),
    unread: 2,
  },
  {
    id: 102,
    type: 'group',
    name: 'Mechanic Team',
    avatar: null,
    last_message: 'New order: Sultan RS',
    last_message_at: minutesAgo(40),
    created_at: minutesAgo(9000),
    unread: 0,
  },
  {
    id: 103,
    type: 'private',
    name: 'Taxi Dispatch',
    avatar: null,
    last_message: 'Pickup at Legion Square',
    last_message_at: minutesAgo(180),
    created_at: minutesAgo(12000),
    unread: 1,
  },
];

export const mockMessages: MessageRow[] = [
  {
    id: 1001,
    channel_id: 101,
    sender_phone: '555-0001',
    content: 'Hey! are you online?',
    type: 'text',
    is_deleted: 0,
    created_at: minutesAgo(35),
    reply_to_id: null,
    forwarded: 0,
  },
  {
    id: 1002,
    channel_id: 101,
    sender_phone: 'MY_PHONE',
    content: 'Yes, what’s up?',
    type: 'text',
    is_deleted: 0,
    created_at: minutesAgo(33),
    reply_to_id: null,
    forwarded: 0,
  },
  {
    id: 1003,
    channel_id: 101,
    sender_phone: '555-0001',
    content: 'Send location',
    type: 'text',
    is_deleted: 0,
    created_at: minutesAgo(30),
    reply_to_id: null,
    forwarded: 0,
  },
  {
    id: 1004,
    channel_id: 101,
    sender_phone: 'MY_PHONE',
    content: 'Legion Square (UI demo)',
    type: 'location',
    is_deleted: 0,
    created_at: minutesAgo(28),
    reply_to_id: 1003,
    forwarded: 0,
  },
  {
    id: 1005,
    channel_id: 101,
    sender_phone: '555-0001',
    content: 'Where are you? 👀',
    type: 'text',
    is_deleted: 0,
    created_at: minutesAgo(6),
    reply_to_id: null,
    forwarded: 0,
  },

  // Channel 102
  {
    id: 2001,
    channel_id: 102,
    sender_phone: '555-0999',
    content: 'New order: Sultan RS',
    type: 'notes',
    is_deleted: 0,
    created_at: minutesAgo(40),
    reply_to_id: null,
    forwarded: 1,
  },

  // Channel 103
  {
    id: 3001,
    channel_id: 103,
    sender_phone: '555-0200',
    content: 'Pickup at Legion Square',
    type: 'text',
    is_deleted: 0,
    created_at: minutesAgo(180),
    reply_to_id: null,
    forwarded: 0,
  },
];