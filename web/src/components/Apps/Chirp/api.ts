import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';

export type Badge = 'public' | 'company' | 'gov';
/** What other players see of an account: never a phone number. */
export type Person = {
  id: number;
  handle: string;
  name: string;
  avatar?: string | null;
  badge?: Badge | null;
  private?: boolean;
  bio?: string;
  active?: boolean;
};
export type Profile = Person & {
  banner?: string | null;
  created: number;
  posts: number;
  followers: number;
  following: number;
  followed: boolean;
  requested: boolean;
  followsYou: boolean;
  blocked: boolean;
  blockedMe: boolean;
  mine: boolean;
  /** A private account you don't follow: posts and lists are hidden. */
  locked: boolean;
  requests?: number;
};
export type Post = {
  id: number;
  /** Unique in a feed: a repost and its original share an id. */
  key?: string;
  body: string;
  media?: string | null;
  kind?: 'image' | 'video' | null;
  created: number;
  author: Pick<Person, 'id' | 'handle' | 'name' | 'avatar' | 'badge'>;
  replyTo?: { id: number; handle?: string | null };
  quoteOf?: number | null;
  /** The quoted post; false when it was deleted or you can't see it. */
  quote?: Post | false;
  repostedBy?: Pick<Person, 'id' | 'handle' | 'name'>;
  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  liked: boolean;
  reposted: boolean;
  mine: boolean;
};
export type Tag = { tag: string; posts: number };
export type ActivityKind = 'like' | 'repost' | 'quote' | 'reply' | 'mention' | 'follow' | 'request';
export type Activity = {
  id: number;
  kind: ActivityKind;
  post?: number | null;
  created: number;
  actor: Person;
  snippet?: string | null;
  thumb?: string | null;
};
export type Thread = {
  peer: Person;
  kind: Message['kind'];
  body: string;
  created: number;
  mine: boolean;
};
export type Message = {
  id: number;
  kind: 'text' | 'image' | 'video' | 'post';
  body: string;
  created: number;
  mine: boolean;
};
export type Session = { limit: number; me?: Profile; canVerify?: boolean };
export type Reply<T = object> = { ok: boolean; error?: string } & Partial<T>;

export async function chirp<T = object>(
  action: string,
  data: Record<string, unknown> = {}
): Promise<Reply<T>> {
  if (isEnvBrowser()) return (await import('./demo')).demo(action, data) as Reply<T>;
  return fetchNui<Reply<T>>('chirp:request', { ...data, action }).catch(
    () => ({ ok: false }) as Reply<T>
  );
}
