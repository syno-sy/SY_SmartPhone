// Browser-only preview data. Private channels are named by the other person's number.
import { demoUsers } from '../../../utils/demoUser';
import type { GroupMember, MessageChannel, MessageRow } from './types';

const now = new Date();

function minutesAgo(m: number) {
  return new Date(now.getTime() - m * 60_000).toISOString();
}

export const mockChannels: MessageChannel[] = [
  {
    id: 101,
    type: 'private',
    name: demoUsers.riya.number,
    avatar: demoUsers.riya.avatar,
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
    member_count: 4,
    last_message: 'New order: Sultan RS',
    last_message_at: minutesAgo(40),
    created_at: minutesAgo(9000),
    unread: 0,
  },
  {
    id: 103,
    type: 'private',
    name: demoUsers.alex.number,
    avatar: demoUsers.alex.avatar,
    last_message: 'Pickup at Legion Square',
    last_message_at: minutesAgo(180),
    created_at: minutesAgo(12000),
    unread: 1,
  },
  {
    id: 104,
    type: 'private',
    name: demoUsers.taylor.number,
    avatar: demoUsers.taylor.avatar,
    last_message: 'See you tomorrow',
    last_message_at: minutesAgo(60 * 26),
    created_at: minutesAgo(20000),
    unread: 0,
  },
  {
    id: 105,
    type: 'private',
    name: demoUsers.mike.number,
    avatar: demoUsers.mike.avatar,
    last_message: null,
    last_message_type: 'audio',
    last_message_at: minutesAgo(60 * 24 * 3),
    created_at: minutesAgo(30000),
    unread: 0,
  },
];

const row = (
  id: number,
  channel_id: number,
  sender_phone: string,
  content: string,
  minutes: number,
  type: MessageRow['type'] = 'text'
): MessageRow => ({
  id,
  channel_id,
  sender_phone,
  content,
  type,
  is_deleted: 0,
  created_at: minutesAgo(minutes),
  reply_to_id: null,
  forwarded: 0,
  reactions: [],
});

export const mockMessages: MessageRow[] = [
  row(1001, 101, demoUsers.riya.number, 'Hey! are you online?', 60 * 26),
  row(1002, 101, 'MY_PHONE', 'Yes, what’s up?', 60 * 26 - 2),
  row(1003, 101, demoUsers.riya.number, 'Send location', 35),
  row(
    1004,
    101,
    'MY_PHONE',
    JSON.stringify({ x: 195.2, y: -933.8, z: 30.7, street: 'Legion Square', area: 'Mission Row' }),
    33,
    'location'
  ),
  row(1005, 101, 'MY_PHONE', 'Be there in 5', 32),
  row(1006, 101, demoUsers.riya.number, 'Okay 👍', 8),
  row(
    1008,
    101,
    demoUsers.riya.number,
    JSON.stringify({ name: demoUsers.jay.name, number: demoUsers.jay.number }),
    7,
    'contact'
  ),
  row(
    1009,
    101,
    demoUsers.riya.number,
    JSON.stringify({ kind: 'request', amount: 5400, status: 'pending' }),
    7,
    'money'
  ),
  row(
    1010,
    101,
    'MY_PHONE',
    JSON.stringify({ kind: 'send', amount: 1200, status: 'paid' }),
    6,
    'money'
  ),
  { ...row(1007, 101, demoUsers.riya.number, 'Where are you? 👀', 6), reply_to_id: 1005 },
  {
    ...row(1011, 101, 'MY_PHONE', 'Almost there', 5),
    reactions: [{ phone: demoUsers.riya.number, emoji: '👍' }],
  },
  { ...row(1012, 101, demoUsers.riya.number, '', 4), is_deleted: 1, content: null },

  row(2001, 102, demoUsers.jordan.number, 'Morning team', 90),
  row(2002, 102, demoUsers.taylor.number, 'Morning!', 88),
  row(2003, 102, demoUsers.jordan.number, 'New order: Sultan RS', 40, 'notes'),

  row(3001, 103, demoUsers.alex.number, 'Pickup at Legion Square', 180),

  row(4001, 104, 'MY_PHONE', 'Thanks for today', 60 * 26 + 5),
  row(4002, 104, demoUsers.taylor.number, 'See you tomorrow', 60 * 26),

  row(5000, 105, demoUsers.mike.number, 'Listen to this', 60 * 24 * 3 + 1),
  row(
    5001,
    105,
    demoUsers.mike.number,
    JSON.stringify({ src: 'data:audio/webm;base64,', duration: 8 }),
    60 * 24 * 3,
    'audio'
  ),
];

/** Members of the mock groups, by channel id. */
export const mockGroupMembers: Record<number, GroupMember[]> = {
  102: [
    { phone: 'MY_PHONE', role: 'admin' },
    { phone: demoUsers.alex.number, role: 'member' },
    { phone: demoUsers.taylor.number, role: 'member' },
    { phone: demoUsers.mike.number, role: 'member' },
  ],
};
