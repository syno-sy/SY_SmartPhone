// Browser preview only: an in-memory Sparkd with a few people who like you back.
import { demoUsers } from '../../../utils/demoUser';
import type { Match, Me, Message, Person, PhotoInput, Reply } from './api';

const bg = (name: string) => `./img/backgrounds/sy_${name}.webp`;
const people: (Person & { likes: boolean })[] = [
  {
    id: 2,
    name: demoUsers.riya.firstname,
    age: 24,
    job: 'Photographer',
    photos: [demoUsers.riya.avatar, bg('orchid')],
    likes: true,
  },
  {
    id: 3,
    name: demoUsers.maya.firstname,
    age: 27,
    job: 'Barista',
    photos: [demoUsers.maya.avatar, bg('dune')],
    likes: false,
  },
  {
    id: 4,
    name: demoUsers.zoe.firstname,
    age: 22,
    job: 'Mechanic',
    photos: [demoUsers.zoe.avatar, bg('glacier')],
    likes: true,
  },
  {
    id: 5,
    name: demoUsers.taylor.firstname,
    age: 29,
    job: 'Doctor',
    photos: [demoUsers.taylor.avatar, bg('aurora')],
    likes: true,
  },
  {
    id: 6,
    name: demoUsers.ivy.firstname,
    age: 25,
    job: 'Taxi driver',
    photos: [demoUsers.ivy.avatar, bg('monsoon')],
    likes: false,
  },
];
let me: Me | false = false;
const swiped = new Set<number>();
const matches: Match[] = [];
const chats = new Map<number, Message[]>();
const now = () => Math.floor(Date.now() / 1000);
const pub = ({ likes: _, ...p }: (typeof people)[number]): Person => p;

function save(data: Record<string, unknown>): Reply<{ profile: Me }> {
  const photos = (data.photos as PhotoInput[]).map((p) => p.src);
  me = {
    id: 1,
    name: String(data.name),
    age: Number(data.age),
    job: String(data.job),
    gender: data.gender as Me['gender'],
    interest: data.interest as Me['interest'],
    photos,
  };
  return { ok: true, profile: me };
}

function post(match: number, kind: Message['kind'], body: string) {
  const list = chats.get(match) ?? [];
  list.unshift({ id: Date.now(), kind, body, created: now(), mine: true });
  chats.set(match, list);
  const m = matches.find((x) => x.id === match);
  if (m) Object.assign(m, { kind, body: kind === 'location' ? '' : body, mine: true, last: now() });
  return { ok: true };
}

export function demo(
  action: string,
  data: Record<string, unknown>
): Reply<Record<string, unknown>> {
  const match = Number(data.match);
  switch (action) {
    case 'me':
      return { ok: true, profile: me };
    case 'save':
      return save(data);
    case 'deck':
      return { ok: true, deck: people.filter((p) => !swiped.has(p.id)).map(pub) };
    case 'swipe': {
      const p = people.find((x) => x.id === data.id);
      if (!p) return { ok: false };
      swiped.add(p.id);
      if (!data.like || !p.likes) return { ok: true };
      const m: Match = { id: p.id * 10, created: now(), peer: pub(p) };
      matches.unshift(m);
      return { ok: true, match: { id: m.id, peer: m.peer } };
    }
    case 'matches':
      return {
        ok: true,
        matches: [...matches].sort((a, b) => (b.last ?? b.created) - (a.last ?? a.created)),
      };
    case 'chat':
      return { ok: true, messages: chats.get(match) ?? [] };
    case 'send':
      if (data.gif) return post(match, 'image', String(data.gif));
      if (data.photoId) return post(match, 'image', bg('midnight'));
      return post(match, 'text', String(data.body));
    case 'location':
      return post(
        match,
        'location',
        JSON.stringify({ x: 200, y: -800, street: 'Vespucci Blvd', area: 'Little Seoul' })
      );
    case 'unmatch':
      matches.splice(
        matches.findIndex((m) => m.id === match),
        1
      );
      chats.delete(match);
      return { ok: true };
    case 'delete':
      me = false;
      matches.length = 0;
      swiped.clear();
      return { ok: true };
  }
  return { ok: false };
}
