// Browser preview data: what server/apps/huddle.lua would answer.
import { demoUsers, me as player } from '../../../utils/demoUser';
import type { Me, Member, Message, Reply, Role, ServerInfo } from './api';

type DemoMessage = Omit<Message, 'mine' | 'reactions' | 'username' | 'name' | 'role_color'> & {
  channel_id: number;
  reactions: { emoji: string; who: number }[];
};
type DemoServer = Omit<ServerInfo, 'rights' | 'channels'> & {
  owner: number;
  channels: { id: number; name: string }[];
  members: { id: number; role: number | null }[];
};

const now = () => Math.floor(Date.now() / 1000);
const people: Me[] = [
  ...[player, demoUsers.alex, demoUsers.riya, demoUsers.taylor].map(
    ({ username, name, avatar }, i) => ({ id: i + 1, username, name, avatar })
  ),
];
let me: Me | false = false;
let nextId = 500;

const servers: DemoServer[] = [
  {
    id: 1,
    name: 'Los Santos Racing',
    badge: 'LS',
    color: '#5865f2',
    code: 'RACE24',
    owner: 2,
    channels: [
      { id: 1, name: 'general' },
      { id: 2, name: 'meetups' },
      { id: 3, name: 'garage-talk' },
    ],
    roles: [
      { id: 1, name: 'Admin', color: '#ed4245', manage: true, moderate: true },
      { id: 2, name: 'Racer', color: '#57f287', manage: false, moderate: false },
    ],
    members: [
      { id: 2, role: 1 },
      { id: 1, role: 2 },
      { id: 3, role: 2 },
      { id: 4, role: null },
    ],
  },
  {
    id: 2,
    name: 'Bean Machine',
    badge: 'BM',
    color: '#f47b67',
    code: 'BEAN77',
    owner: 1,
    channels: [{ id: 4, name: 'general' }],
    roles: [],
    members: [
      { id: 1, role: null },
      { id: 3, role: null },
    ],
  },
];
const messages: DemoMessage[] = [
  [1, 2, 'Welcome to the server! Read the pins before your first race.', 7200, true],
  [1, 3, 'Anyone up for a run up Great Ocean Highway tonight?', 3600],
  [1, 4, 'I am in, bringing the Elegy.', 3500],
  [1, 3, 'Meet at the pier at 9.', 3450],
  [1, 2, '@syno you coming?', 600],
  [2, 2, 'Sunday meetup moved to the Sandy Shores airfield.', 86400, true],
  [4, 3, 'New seasonal menu drops Friday ☕', 1800],
].map(([channel, sender, body, ago, pinned], i) => ({
  id: i + 1,
  channel_id: channel as number,
  sender: sender as number,
  kind: 'text',
  body: body as string,
  pinned: !!pinned,
  created: now() - (ago as number),
  reactions: i === 1 ? [{ emoji: '🔥', who: 4 }] : [],
})) as DemoMessage[];

const ok = (data: object = {}): Reply => ({ ok: true, ...data });
const fail = (error: string): Reply => ({ ok: false, error });
const person = (id: number) => people.find((p) => p.id === id) ?? people[0];
const serverOf = (id: unknown) =>
  me
    ? servers.find((s) => s.id === id && s.members.some((m) => m.id === (me && me.id)))
    : undefined;
const memberRole = (s: DemoServer, id: number) =>
  s.roles.find((r) => r.id === s.members.find((m) => m.id === id)?.role);
const channelServer = (channel: unknown) =>
  servers.find((s) => s.channels.some((c) => c.id === channel));

function rights(s: DemoServer) {
  const owner = !!me && s.owner === me.id;
  const role = me ? memberRole(s, me.id) : undefined;
  const manage = owner || !!role?.manage;
  return { owner, manage, moderate: manage || !!role?.moderate };
}
function info(s: DemoServer): Reply<{ server: ServerInfo }> {
  const { owner: _owner, members: _members, ...rest } = s;
  return ok({
    server: {
      ...rest,
      rights: rights(s),
      channels: s.channels.map((c) => ({ ...c, unread: 0 })),
    },
  });
}
function list(channel: number, pinned: boolean): Message[] {
  const s = channelServer(channel);
  const id = me ? me.id : 0;
  return messages
    .filter((m) => m.channel_id === channel && (!pinned || m.pinned))
    .map((m) => {
      const who = person(m.sender);
      const reply = messages.find((x) => x.id === m.reply_to);
      const counts = new Map<string, { count: number; mine: boolean }>();
      for (const r of m.reactions) {
        const c = counts.get(r.emoji) ?? { count: 0, mine: false };
        c.count += 1;
        c.mine ||= r.who === id;
        counts.set(r.emoji, c);
      }
      return {
        ...m,
        username: who.username,
        name: who.name,
        avatar: who.avatar,
        role_color: s ? memberRole(s, m.sender)?.color : null,
        reply_name: reply && person(reply.sender).name,
        reply_body: reply && (reply.kind === 'text' ? reply.body : ''),
        mine: m.sender === id,
        reactions: [...counts].map(([emoji, c]) => ({ emoji, ...c })),
      };
    })
    .reverse();
}

export function demo(action: string, data: Record<string, unknown>): Reply {
  if (action === 'session') return ok({ me });
  if (action === 'signIn' || action === 'signUp') {
    const username = String(data.username ?? '').toLowerCase();
    if (username.length < 3) return fail('huddle.errors.username');
    if (String(data.password ?? '').length < 8) return fail('huddle.errors.password');
    me = { ...people[0], username, name: String(data.name || username) };
    people[0] = me;
    return ok({ me });
  }
  if (!me) return fail('huddle.errors.signedOut');
  const self = me;
  const s = serverOf(data.server) ?? channelServer(data.channel);
  switch (action) {
    case 'logout':
      me = false;
      return ok();
    case 'profile':
      me = { ...self, name: String(data.name || self.name) };
      people[0] = me;
      return ok({ me });
    case 'servers':
      return ok({
        servers: servers
          .filter((x) => x.members.some((m) => m.id === self.id))
          .map(({ id, name, badge, color, icon }) => ({
            id,
            name,
            badge,
            color,
            icon,
            unread: id === 1 ? 2 : 0,
          })),
      });
    case 'create': {
      const id = ++nextId;
      servers.push({
        id,
        name: String(data.name || 'Server'),
        badge: (data.badge as string) || null,
        color: String(data.color ?? '#5865f2'),
        code: Math.random().toString(36).slice(2, 8).toUpperCase(),
        owner: self.id,
        channels: [{ id: ++nextId, name: 'general' }],
        roles: [],
        members: [{ id: self.id, role: null }],
      });
      return ok({ id });
    }
    case 'join': {
      const found = servers.find((x) => x.code === String(data.code ?? '').toUpperCase());
      if (!found) return fail('huddle.errors.code');
      if (found.members.some((m) => m.id === self.id)) return fail('huddle.errors.joined');
      found.members.push({ id: self.id, role: null });
      return ok({ id: found.id });
    }
  }
  if (!s) return fail('huddle.errors.gone');
  const r = rights(s);
  switch (action) {
    case 'server':
      return info(s);
    case 'saveServer':
      Object.assign(s, {
        name: data.name,
        badge: data.badge || null,
        color: data.color ?? s.color,
        icon: data.removeIcon ? null : (data.preview ?? s.icon),
      });
      return info(s);
    case 'newCode':
      s.code = Math.random().toString(36).slice(2, 8).toUpperCase();
      return info(s);
    case 'leave':
    case 'deleteServer':
      servers.splice(servers.indexOf(s), 1);
      return ok();
    case 'addChannel':
      s.channels.push({ id: ++nextId, name: String(data.name).toLowerCase().replace(/\s+/g, '-') });
      return info(s);
    case 'renameChannel': {
      const c = s.channels.find((x) => x.id === data.channel);
      if (c) c.name = String(data.name).toLowerCase().replace(/\s+/g, '-');
      return info(s);
    }
    case 'deleteChannel':
      if (s.channels.length <= 1) return fail('huddle.errors.lastChannel');
      s.channels = s.channels.filter((x) => x.id !== data.channel);
      return info(s);
    case 'members':
    case 'kick':
    case 'assign': {
      if (action === 'kick') s.members = s.members.filter((m) => m.id !== data.account);
      if (action === 'assign') {
        const m = s.members.find((x) => x.id === data.account);
        if (m) m.role = (data.role as number) ?? null;
      }
      const members: Member[] = s.members.map((m) => {
        const role = memberRole(s, m.id);
        return {
          ...person(m.id),
          role: m.role,
          role_name: role?.name,
          role_color: role?.color,
          owner: m.id === s.owner,
          mine: m.id === self.id,
          manage: !!role?.manage,
        };
      });
      return ok({ members });
    }
    case 'saveRole': {
      const fields = {
        name: String(data.name),
        color: String(data.color),
        manage: !!data.manage,
        moderate: !!data.moderate,
      };
      const role = s.roles.find((x) => x.id === data.role);
      if (role) Object.assign(role, fields);
      else s.roles.push({ id: ++nextId, ...fields } as Role);
      return info(s);
    }
    case 'deleteRole':
      s.roles = s.roles.filter((x) => x.id !== data.role);
      s.members.forEach((m) => m.role === data.role && (m.role = null));
      return info(s);
    case 'messages':
      return ok({ messages: list(data.channel as number, !!data.pinned), more: false });
    case 'send':
      messages.push({
        id: ++nextId,
        channel_id: data.channel as number,
        sender: self.id,
        kind: data.preview ? (data.mediaType === 'video' ? 'video' : 'image') : 'text',
        body: String(data.preview ?? data.gif ?? data.body),
        reply_to: (data.replyTo as number) ?? null,
        pinned: false,
        created: now(),
        reactions: [],
      });
      return ok();
  }
  const m = messages.find((x) => x.id === data.message);
  if (!m) return fail('huddle.errors.gone');
  if (action === 'react') {
    const i = m.reactions.findIndex((x) => x.emoji === data.emoji && x.who === self.id);
    if (i >= 0) m.reactions.splice(i, 1);
    else m.reactions.push({ emoji: String(data.emoji), who: self.id });
    return ok();
  }
  if (action === 'pin' && r.moderate) {
    m.pinned = !m.pinned;
    return ok();
  }
  if (action === 'deleteMessage' && (m.sender === self.id || r.moderate)) {
    messages.splice(messages.indexOf(m), 1);
    return ok();
  }
  return fail('huddle.errors.denied');
}
