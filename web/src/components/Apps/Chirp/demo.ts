// Browser preview only: an in-memory Chirp with a few accounts, posts and a chat.
import { demoUsers } from '../../../utils/demoUser';
import type { Activity, Message, Person, Post, Profile, Reply } from './api';

type Account = Person & { banner?: string | null; created: number; password: string };
type Row = Omit<
  Post,
  'author' | 'likes' | 'reposts' | 'replies' | 'quotes' | 'liked' | 'reposted' | 'mine' | 'quote'
> & {
  author: number;
};
type Data = Record<string, unknown>;

const bg = (name: string) => `./img/backgrounds/sy_${name}.webp`;
const now = () => Math.floor(Date.now() / 1000);
const t0 = now();
const accounts: Account[] = [
  {
    id: 2,
    handle: demoUsers.riya.username,
    name: demoUsers.riya.name,
    avatar: demoUsers.riya.avatar,
    banner: bg('orchid'),
    bio: 'Photographer in Vespucci. Golden hour every hour.',
    created: t0 - 9e6,
    password: 'password1',
  },
  {
    id: 3,
    handle: 'lspd',
    name: 'Los Santos Police',
    avatar: bg('glacier'),
    badge: 'gov',
    bio: 'Official account. Call 911 in an emergency.',
    created: t0 - 2e7,
    password: 'password1',
  },
  {
    id: 4,
    handle: 'weazelnews',
    name: 'Weazel News',
    avatar: bg('ember'),
    badge: 'company',
    bio: 'Breaking news from Los Santos.',
    created: t0 - 3e7,
    password: 'password1',
  },
  {
    id: 5,
    handle: demoUsers.mike.username,
    name: demoUsers.mike.name,
    avatar: demoUsers.mike.avatar,
    private: true,
    bio: 'Lawyer. DMs open for cases.',
    created: t0 - 4e6,
    password: 'password1',
  },
  {
    id: 6,
    handle: 'beanmachine',
    name: 'Bean Machine',
    avatar: bg('citrus'),
    banner: bg('dune'),
    badge: 'company',
    bio: 'Coffee on Vinewood Blvd. Open late.',
    created: t0 - 1.5e7,
    password: 'password1',
  },
  {
    id: 7,
    handle: demoUsers.jay.username,
    name: demoUsers.jay.name,
    avatar: demoUsers.jay.avatar,
    banner: bg('midnight'),
    badge: 'public',
    bio: "Racer. Streamer. Don't ask about the Elegy.",
    created: t0 - 6e6,
    password: 'password1',
  },
];
// Every seeded account is in the account switcher, so testing needs no passwords.
const DEMO_IDS = accounts.map((a) => a.id);
let nextId = 100;
const posts: Row[] = [
  {
    id: 90,
    author: 7,
    body: 'Who is up for a night run up to #Vinewood? Meet at the pier at 22:00 🏎️',
    created: t0 - 1800,
  },
  {
    id: 91,
    author: 6,
    body: 'Two-for-one lattes until close. Tag a friend who needs one ☕ #LosSantos',
    created: t0 - 7200,
    media: bg('citrus'),
    kind: 'image',
  },
  {
    id: 1,
    author: 4,
    body: 'Traffic chaos on the #Highway near Del Perro after a three-car pileup. Avoid the area.',
    created: t0 - 600,
    media: bg('dune'),
    kind: 'image',
  },
  {
    id: 2,
    author: 2,
    body: 'Sunset at the pier tonight was unreal 🌅 #goldenhour #LosSantos',
    created: t0 - 3600,
    media: bg('citrus'),
    kind: 'image',
  },
  {
    id: 3,
    author: 3,
    body: 'Reminder: street racing on #Highway is a felony. Drive safe this weekend. @weazelnews',
    created: t0 - 7200,
  },
  {
    id: 4,
    author: 2,
    body: 'Who else is going to the car meet on Saturday? #LosSantos',
    created: t0 - 86400,
  },
  {
    id: 5,
    author: 4,
    body: 'Totally agree, stay safe out there.',
    created: t0 - 7000,
    replyTo: { id: 3 },
  },
];
const likes = new Map<number, Set<number>>([
  [1, new Set([2, 3])],
  [2, new Set([4])],
]);
const reposts = new Map<number, Map<number, number>>([[3, new Map([[4, t0 - 5000]])]]);
const follows = new Map<string, boolean>([
  ['2:4', false],
  ['4:3', false],
  ['3:4', false],
]);
const blocks = new Set<string>();
const activity: (Omit<Activity, 'actor'> & { account: number; actor: number })[] = [];
const messages: (Message & { from: number; to: number })[] = [
  {
    id: 1,
    from: 2,
    to: 0,
    kind: 'text',
    body: 'Hey! Loved your last post 👋',
    created: t0 - 1800,
    mine: false,
  },
];
let me: number | undefined;
const signedIn: number[] = [];

const ok = <T extends Data>(extra?: T): Reply<T> => ({ ok: true, ...extra }) as Reply<T>;
const fail = (error = 'chirp.errors.failed'): Reply => ({ ok: false, error });
const find = (id: unknown) => accounts.find((a) => a.id === Number(id));
const pub = ({ password: _p, banner: _b, created: _c, ...p }: Account): Person => p;
const blockedEither = (a: number, b: number) => blocks.has(`${a}:${b}`) || blocks.has(`${b}:${a}`);
const following = (a: number, b: number) => follows.get(`${a}:${b}`) === false;
const visible = (viewer: number, author: number) =>
  !blockedEither(viewer, author) &&
  (!find(author)?.private || author === viewer || following(viewer, author));

function shape(viewer: number, row: Row, depth = 0): Post {
  const a = find(row.author)!;
  const parent = row.replyTo && posts.find((p) => p.id === row.replyTo!.id);
  const quoted = row.quoteOf ? posts.find((p) => p.id === row.quoteOf) : undefined;
  return {
    ...row,
    author: { id: a.id, handle: a.handle, name: a.name, avatar: a.avatar, badge: a.badge },
    replyTo: row.replyTo && { id: row.replyTo.id, handle: parent && find(parent.author)?.handle },
    quote: row.quoteOf
      ? depth === 0 && quoted && visible(viewer, quoted.author) && shape(viewer, quoted, 1)
      : undefined,
    likes: likes.get(row.id)?.size ?? 0,
    reposts: reposts.get(row.id)?.size ?? 0,
    replies: posts.filter((p) => p.replyTo?.id === row.id).length,
    quotes: posts.filter((p) => p.quoteOf === row.id).length,
    liked: !!likes.get(row.id)?.has(viewer),
    reposted: !!reposts.get(row.id)?.has(viewer),
    mine: row.author === viewer,
  };
}
const read = (viewer: number, id: unknown) => {
  const row = posts.find((p) => p.id === Number(id));
  return row && visible(viewer, row.author) ? shape(viewer, row) : undefined;
};

function profile(viewer: number, id: number): Profile | undefined {
  const a = find(id);
  if (!a) return;
  const followed = following(viewer, id);
  const mine = id === viewer;
  return {
    ...pub(a),
    banner: a.banner,
    created: a.created,
    posts: posts.filter((p) => p.author === id && !p.replyTo).length,
    followers: [...follows].filter(([k, pending]) => !pending && k.endsWith(`:${id}`)).length,
    following: [...follows].filter(([k, pending]) => !pending && k.startsWith(`${id}:`)).length,
    followed,
    requested: follows.get(`${viewer}:${id}`) === true,
    followsYou: following(id, viewer),
    blocked: blocks.has(`${viewer}:${id}`),
    blockedMe: blocks.has(`${id}:${viewer}`),
    mine,
    locked: !!a.private && !mine && !followed,
    requests: mine ? [...follows].filter(([k, p]) => p && k.endsWith(`:${id}`)).length : undefined,
  };
}
function note(account: number, actor: number, kind: Activity['kind'], post?: number) {
  if (account !== actor && !blockedEither(account, actor))
    activity.unshift({ id: ++nextId, account, actor, kind, post, created: now() });
}
function session(): Reply {
  const p = me ? profile(me, me) : undefined;
  return ok({ limit: 280, me: p, canVerify: true });
}
function signIn(id: number) {
  me = id;
  if (!signedIn.includes(id)) signedIn.push(id);
  return session();
}
const people = (ids: number[]) =>
  ids
    .map((id) => find(id))
    .filter((a): a is Account => !!a)
    .map(pub);

export function demo(action: string, data: Data): Reply<Data> {
  switch (action) {
    case 'session':
      return session();
    case 'signUp': {
      const handle = String(data.handle ?? '')
        .replace(/^@/, '')
        .toLowerCase();
      if (!/^[a-z0-9_]{3,15}$/.test(handle)) return fail('chirp.errors.handle');
      if (!String(data.name ?? '').trim()) return fail('chirp.errors.name');
      if (String(data.password ?? '').length < 8) return fail('chirp.errors.password');
      if (accounts.some((a) => a.handle === handle)) return fail('chirp.errors.taken');
      const id = ++nextId;
      accounts.push({
        id,
        handle,
        name: String(data.name).trim(),
        bio: '',
        created: now(),
        password: String(data.password),
      });
      messages.forEach((m) => m.to === 0 && (m.to = id));
      return signIn(id);
    }
    case 'signIn': {
      const a = accounts.find(
        (x) =>
          x.handle ===
          String(data.handle ?? '')
            .replace(/^@/, '')
            .toLowerCase()
      );
      return a && a.password === data.password ? signIn(a.id) : fail('chirp.errors.login');
    }
    case 'requestReset':
      return ok();
    case 'confirmReset':
      return data.code === '123456' ? ok() : fail('chirp.errors.code');
    case 'trending':
    case 'search': {
      const counts = new Map<string, number>();
      posts.forEach((p) =>
        p.body
          .match(/#\w+/g)
          ?.forEach((t) =>
            counts.set(t.slice(1).toLowerCase(), (counts.get(t.slice(1).toLowerCase()) ?? 0) + 1)
          )
      );
      const q = String(data.q ?? '')
        .replace(/^[@#]/, '')
        .toLowerCase();
      const tags = [...counts]
        .map(([tag, n]) => ({ tag, posts: n }))
        .filter((x) => x.tag.includes(q))
        .sort((a, b) => b.posts - a.posts);
      if (action === 'trending') return ok({ tags });
      return ok({
        tags: q ? tags : [],
        people: q
          ? accounts
              .filter(
                (a) => a.id !== me && (a.handle.includes(q) || a.name.toLowerCase().includes(q))
              )
              .map(pub)
          : [],
      });
    }
    case 'accounts':
      const ids = [...new Set([...signedIn, ...DEMO_IDS])].filter((id) => find(id));
      return ok({
        accounts: people(ids).map((p) => ({ ...p, active: p.id === me })),
        max: ids.length + 1,
      });
    case 'switch':
      return signedIn.includes(Number(data.id)) || DEMO_IDS.includes(Number(data.id))
        ? signIn(Number(data.id))
        : fail();
    case 'logout': {
      const id = Number(data.id ?? me);
      signedIn.splice(signedIn.indexOf(id), 1);
      if (id === me) me = signedIn[0];
      return session();
    }
  }
  if (!me) return fail('chirp.errors.signedOut');
  const self = me;
  switch (action) {
    case 'feed': {
      const items: { row: Row; by?: number; at: number }[] = [
        ...posts
          .filter((p) => !p.replyTo)
          .map((row) => ({ row, by: undefined as number | undefined, at: row.created })),
        ...[...reposts].flatMap(([id, m]) =>
          [...m].map(([by, at]) => ({ row: posts.find((p) => p.id === id)!, by, at }))
        ),
      ].filter(
        (x) => x.row && visible(self, x.row.author) && (!x.by || !blockedEither(self, x.by))
      );
      const shown =
        data.tab === 'following'
          ? items.filter((x) => {
              const who = x.by ?? x.row.author;
              return who === self || following(self, who);
            })
          : items;
      const page = shown
        .sort((a, b) => b.at - a.at)
        .slice(Number(data.offset ?? 0), Number(data.offset ?? 0) + 20);
      return ok({
        posts: page.map(({ row, by }) => {
          const post = shape(self, row);
          if (!by) return post;
          const who = find(by)!;
          return {
            ...post,
            key: `r${by}:${row.id}`,
            repostedBy: { id: who.id, handle: who.handle, name: who.name },
          };
        }),
        more: false,
      });
    }
    case 'post': {
      const body = String(data.body ?? '').trim();
      const media = (data.gif as string) || (data.src as string) || undefined;
      if (!body && !media && !data.quoteOf) return fail('chirp.errors.text');
      const replyTo = data.replyTo ? read(self, data.replyTo) : undefined;
      const quote = data.quoteOf ? read(self, data.quoteOf) : undefined;
      const row: Row = {
        id: ++nextId,
        author: self,
        body,
        created: now(),
        media,
        kind: media ? (data.mediaType === 'video' ? 'video' : 'image') : undefined,
        replyTo: replyTo && { id: replyTo.id },
        quoteOf: quote?.id,
      };
      posts.unshift(row);
      if (replyTo) note(replyTo.author.id, self, 'reply', row.id);
      if (quote) note(quote.author.id, self, 'quote', row.id);
      return ok({ post: shape(self, row) });
    }
    case 'delete': {
      const i = posts.findIndex((p) => p.id === Number(data.id) && p.author === self);
      if (i < 0) return fail();
      posts.splice(i, 1);
      return ok();
    }
    case 'like':
    case 'repost': {
      const post = read(self, data.id);
      if (!post) return fail('chirp.errors.gone');
      if (action === 'like') {
        const set = likes.get(post.id) ?? new Set();
        likes.set(post.id, set);
        if (data.on === false) set.delete(self);
        else if (!set.has(self)) {
          set.add(self);
          note(post.author.id, self, 'like', post.id);
        }
      } else {
        const map = reposts.get(post.id) ?? new Map();
        reposts.set(post.id, map);
        if (data.on === false) map.delete(self);
        else if (!map.has(self)) {
          map.set(self, now());
          note(post.author.id, self, 'repost', post.id);
        }
      }
      return ok();
    }
    case 'thread': {
      const post = read(self, data.id);
      if (!post) return fail('chirp.errors.gone');
      return ok({
        post,
        parent: (post.replyTo && read(self, post.replyTo.id)) || false,
        replies: posts
          .filter((p) => p.replyTo?.id === post.id && visible(self, p.author))
          .reverse()
          .map((p) => shape(self, p)),
      });
    }
    case 'likedBy':
      return ok({ people: people([...(likes.get(Number(data.id)) ?? [])]) });
    case 'tag': {
      const tag = String(data.tag ?? '').toLowerCase();
      return ok({
        posts: posts
          .filter((p) => p.body.toLowerCase().includes('#' + tag) && visible(self, p.author))
          .map((p) => shape(self, p)),
      });
    }
    case 'profile': {
      const id =
        data.id ?? accounts.find((a) => a.handle === String(data.handle ?? '').toLowerCase())?.id;
      const p = profile(self, Number(id));
      return p ? ok({ profile: p }) : fail('chirp.errors.noUser');
    }
    case 'posts': {
      const p = profile(self, Number(data.id ?? self));
      if (!p || p.locked || p.blockedMe) return ok({ posts: [] });
      const pick =
        {
          replies: (r: Row) => r.author === p.id && !!r.replyTo,
          media: (r: Row) => r.author === p.id && !!r.media,
          likes: (r: Row) => !!likes.get(r.id)?.has(p.id),
        }[data.tab as string] ?? ((r: Row) => r.author === p.id && !r.replyTo);
      return ok({
        posts: posts.filter((r) => pick(r) && visible(self, r.author)).map((r) => shape(self, r)),
      });
    }
    case 'follow': {
      const id = Number(data.id);
      if (!find(id) || id === self || blockedEither(self, id)) return fail();
      if (data.on === false) {
        follows.delete(`${self}:${id}`);
        return ok();
      }
      const pending = !!find(id)!.private;
      if (!follows.has(`${self}:${id}`)) {
        follows.set(`${self}:${id}`, pending);
        note(id, self, pending ? 'request' : 'follow');
      }
      return ok({ pending });
    }
    case 'requests':
      return ok({
        people: people(
          [...follows]
            .filter(([k, p]) => p && k.endsWith(`:${self}`))
            .map(([k]) => Number(k.split(':')[0]))
        ),
      });
    case 'answer': {
      const key = `${Number(data.id)}:${self}`;
      if (data.accept) follows.set(key, false);
      else follows.delete(key);
      return ok();
    }
    case 'connections': {
      const p = profile(self, Number(data.id ?? self));
      if (!p || p.locked) return ok({ people: [] });
      const rows = [...follows]
        .filter(([, pending]) => !pending)
        .map(([k]) => k.split(':').map(Number));
      return ok({
        people: people(
          data.mode === 'followers'
            ? rows.filter(([, b]) => b === p.id).map(([a]) => a)
            : rows.filter(([a]) => a === p.id).map(([, b]) => b)
        ),
      });
    }
    case 'block': {
      const id = Number(data.id);
      if (data.on === false) blocks.delete(`${self}:${id}`);
      else {
        blocks.add(`${self}:${id}`);
        follows.delete(`${self}:${id}`);
        follows.delete(`${id}:${self}`);
      }
      return ok();
    }
    case 'blocked':
      return ok({
        people: people(
          [...blocks].filter((k) => k.startsWith(`${self}:`)).map((k) => Number(k.split(':')[1]))
        ),
      });
    case 'activity': {
      const kinds: Record<string, Activity['kind'][]> = {
        likes: ['like'],
        reposts: ['repost', 'quote'],
        replies: ['reply', 'mention'],
        follows: ['follow', 'request'],
      };
      const items = activity.filter(
        (a) =>
          a.account === self &&
          (!kinds[data.filter as string] || kinds[data.filter as string].includes(a.kind))
      );
      return ok({
        items: items.map(({ account: _a, actor, ...rest }) => {
          const post = rest.post ? posts.find((p) => p.id === rest.post) : undefined;
          return { ...rest, actor: pub(find(actor)!), snippet: post?.body, thumb: post?.media };
        }),
        requests: [...follows].filter(([k, p]) => p && k.endsWith(`:${self}`)).length,
      });
    }
    case 'inbox': {
      const latest = new Map<number, (typeof messages)[number]>();
      for (const m of messages) {
        if (m.from !== self && m.to !== self) continue;
        if (!find(m.from === self ? m.to : m.from)) continue;
        const peer = m.from === self ? m.to : m.from;
        if (!latest.has(peer) || latest.get(peer)!.id < m.id) latest.set(peer, m);
      }
      return ok({
        threads: [...latest]
          .sort((a, b) => b[1].id - a[1].id)
          .map(([peer, m]) => ({
            peer: pub(find(peer)!),
            kind: m.kind,
            body: m.kind === 'text' ? m.body : '',
            created: m.created,
            mine: m.from === self,
          })),
      });
    }
    case 'chat': {
      const id = Number(data.id);
      return ok({
        messages: messages
          .filter((m) => (m.from === self && m.to === id) || (m.from === id && m.to === self))
          .reverse()
          .map((m) => ({ ...m, mine: m.from === self })),
        blocked: blockedEither(self, id),
        peer: profile(self, id),
      });
    }
    case 'send': {
      const id = Number(data.id);
      if (blockedEither(self, id)) return fail('chirp.errors.blocked');
      const media = (data.gif as string) || (data.src as string);
      const kind: Message['kind'] = media
        ? data.mediaType === 'video'
          ? 'video'
          : 'image'
        : data.post
          ? 'post'
          : 'text';
      messages.push({
        id: ++nextId,
        from: self,
        to: id,
        kind,
        body: media || (data.post ? String(data.post) : String(data.body ?? '')),
        created: now(),
        mine: true,
      });
      return ok();
    }
    case 'clearChat': {
      const id = Number(data.id);
      for (let i = messages.length - 1; i >= 0; i--) {
        const m = messages[i];
        if ((m.from === self && m.to === id) || (m.from === id && m.to === self))
          messages.splice(i, 1);
      }
      return ok();
    }
    case 'shared':
      return ok({ post: read(self, data.id) ?? false });
    case 'save': {
      const a = find(self)!;
      a.name = String(data.name ?? a.name).trim() || a.name;
      a.bio = String(data.bio ?? '');
      if (data.removeAvatar) a.avatar = null;
      else if (data.avatarSrc) a.avatar = String(data.avatarSrc);
      if (data.removeBanner) a.banner = null;
      else if (data.bannerSrc) a.banner = String(data.bannerSrc);
      return ok({ me: profile(self, self) });
    }
    case 'privacy':
      find(self)!.private = data.private === true;
      if (data.private !== true)
        follows.forEach((p, k) => p && k.endsWith(`:${self}`) && follows.set(k, false));
      return ok();
    case 'badge':
      find(self)!.badge = (data.badge as Person['badge']) || null;
      return ok();
    case 'password': {
      const a = find(self)!;
      if (data.current !== a.password) return fail('chirp.errors.wrongPassword');
      if (String(data.next ?? '').length < 8) return fail('chirp.errors.password');
      a.password = String(data.next);
      return ok();
    }
    case 'deleteAccount': {
      const a = find(self)!;
      if (data.password !== a.password) return fail('chirp.errors.wrongPassword');
      accounts.splice(accounts.indexOf(a), 1);
      signedIn.splice(signedIn.indexOf(self), 1);
      me = signedIn[0];
      return ok();
    }
  }
  return fail();
}
