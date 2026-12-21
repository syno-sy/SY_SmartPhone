// Browser preview data: what server/apps/shade.lua would answer.
import type { Kind, Member, Message, Reply } from './api';

type DemoRoom = { id: number; name: string; code: string; owner: string; members: string[] };

const now = () => Math.floor(Date.now() / 1000);
let me: string | false = false;
const rooms: DemoRoom[] = [
  {
    id: 1,
    name: 'Night Shift',
    code: 'K7Q2MX',
    owner: 'ghost',
    members: ['ghost', 'vandal', 'nyx'],
  },
  { id: 2, name: 'Dock 14', code: 'P3RW8D', owner: 'vandal', members: ['vandal', 'mute'] },
];
let nextRoom = 3;
let nextMessage = 100;
const messages = new Map<number, (Omit<Message, 'mine'> & { seen?: boolean })[]>([
  [
    1,
    [
      { id: 1, handle: 'ghost', kind: 'text', body: 'Usual spot tonight?', created: now() - 5400 },
      {
        id: 2,
        handle: 'nyx',
        kind: 'text',
        body: 'Only if the lights are off.',
        created: now() - 5300,
      },
      {
        id: 3,
        handle: 'vandal',
        kind: 'location',
        body: JSON.stringify({
          x: 1180,
          y: -3110,
          street: 'Buccaneer Way',
          area: 'Elysian Island',
        }),
        created: now() - 3600,
      },
      {
        id: 4,
        handle: 'ghost',
        kind: 'text',
        body: 'Copy. 23:00, no phones on.',
        created: now() - 600,
      },
    ],
  ],
  [2, [{ id: 5, handle: 'mute', kind: 'text', body: 'Crates are in.', created: now() - 90000 }]],
]);

const roomOf = (id: unknown) => rooms.find((r) => r.id === id && me && r.members.includes(me));
const fail = (error = 'shade.errors.failed') => ({ ok: false, error });

function post(id: unknown, kind: Kind, body: string): Reply {
  const room = roomOf(id);
  if (!room || !me) return fail('shade.errors.gone');
  const list = messages.get(room.id) ?? [];
  list.push({ id: nextMessage++, handle: me, kind, body, created: now() });
  messages.set(room.id, list);
  return { ok: true };
}

export function demo(
  action: string,
  data: Record<string, unknown>
): Reply<Record<string, unknown>> {
  switch (action) {
    case 'me':
      return { ok: true, handle: me };
    case 'register': {
      const handle = String(data.handle ?? '')
        .replace(/^@/, '')
        .toLowerCase();
      if (!/^[a-z0-9_.]{3,20}$/.test(handle)) return fail('shade.errors.handle');
      me = handle;
      for (const room of rooms) if (!room.members.includes(handle)) room.members.push(handle);
      // The preview player owns the first room, so the owner's tools can be tried.
      rooms[0].owner = handle;
      return { ok: true, handle };
    }
    case 'logout':
      if (me) for (const room of rooms) room.members = room.members.filter((m) => m !== me);
      me = false;
      return { ok: true };
    case 'rooms':
      return {
        ok: true,
        rooms: rooms
          .filter((r) => me && r.members.includes(me))
          .map((r) => {
            const list = messages.get(r.id) ?? [];
            const last = list.at(-1);
            return {
              id: r.id,
              name: r.name,
              owner: r.owner === me,
              kind: last?.kind,
              body: last?.kind === 'text' ? last.body : '',
              handle: last?.handle,
              time: last?.created ?? now(),
              unread: list.filter((m) => !m.seen && m.handle !== me).length,
            };
          })
          .sort((a, b) => b.time - a.time),
      };
    case 'create': {
      const name = String(data.name ?? '').trim();
      if (!name || name.length > 30 || !me) return fail('shade.errors.name');
      const room = {
        id: nextRoom++,
        name,
        code: 'D3M0' + nextRoom + 'X',
        owner: me,
        members: [me],
      };
      rooms.push(room);
      return { ok: true, room: { id: room.id, name, owner: true } };
    }
    case 'join': {
      const code = String(data.code ?? '')
        .toUpperCase()
        .replace(/\s/g, '');
      const room = rooms.find((r) => r.code === code);
      if (!room || !me) return fail('shade.errors.code');
      if (room.members.includes(me)) return fail('shade.errors.joined');
      room.members.push(me);
      return { ok: true, room: { id: room.id, name: room.name, owner: false } };
    }
    case 'messages': {
      const room = roomOf(data.room);
      if (!room) return fail('shade.errors.gone');
      const list = messages.get(room.id) ?? [];
      for (const m of list) m.seen = true;
      return {
        ok: true,
        messages: [...list].reverse().map((m) => ({ ...m, mine: m.handle === me })),
        room: { id: room.id, name: room.name, code: room.code, owner: room.owner === me },
      };
    }
    case 'send': {
      if (data.photoId || data.gif)
        return post(
          data.room,
          data.mediaType === 'video' ? 'video' : 'image',
          String(data.preview)
        );
      const body = String(data.body ?? '').trim();
      return body ? post(data.room, 'text', body) : fail('shade.errors.text');
    }
    case 'location':
      return post(
        data.room,
        'location',
        JSON.stringify({ x: 200, y: -800, street: 'Vespucci Blvd', area: 'Little Seoul' })
      );
    case 'members': {
      const room = roomOf(data.room);
      if (!room) return fail('shade.errors.gone');
      const members: Member[] = room.members.map((handle) => ({
        handle,
        admin: handle === room.owner,
        mine: handle === me,
      }));
      return { ok: true, members: members.sort((a, b) => Number(b.admin) - Number(a.admin)) };
    }
    case 'rename': {
      const room = roomOf(data.room);
      const name = String(data.name ?? '').trim();
      if (!room || room.owner !== me) return fail('shade.errors.owner');
      if (!name || name.length > 30) return fail('shade.errors.name');
      room.name = name;
      return { ok: true };
    }
    case 'kick': {
      const room = roomOf(data.room);
      if (!room || room.owner !== me) return fail('shade.errors.owner');
      room.members = room.members.filter((m) => m !== data.handle);
      return { ok: true };
    }
    case 'leave': {
      const room = roomOf(data.room);
      if (!room || !me) return fail('shade.errors.gone');
      room.members = room.members.filter((m) => m !== me);
      if (room.owner === me) {
        if (room.members[0]) room.owner = room.members[0];
        else rooms.splice(rooms.indexOf(room), 1);
      }
      return { ok: true };
    }
    case 'delete': {
      const room = roomOf(data.room);
      if (!room || room.owner !== me) return fail('shade.errors.owner');
      rooms.splice(rooms.indexOf(room), 1);
      messages.delete(room.id);
      return { ok: true };
    }
  }
  return fail();
}
