import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';

/** Huddle's blurple; also in Huddle.module.css (--hv-accent). Sheets render outside the app. */
export const ACCENT = '#5865f2';
export const SERVER_COLORS = [
  '#5865f2',
  '#eb459e',
  '#57f287',
  '#fee75c',
  '#ed4245',
  '#00b0f4',
  '#f47b67',
  '#9b59b6',
];
export const ROLE_COLORS = ['#99aab5', ...SERVER_COLORS, '#e67e22', '#1abc9c', '#e91e63'];
export const EMOJIS = ['👍', '❤️', '😂', '🔥', '👀', '✅'];

export type Me = { id: number; username: string; name: string; avatar?: string | null };
export type ServerRow = {
  id: number;
  name: string;
  badge?: string | null;
  color: string;
  icon?: string | null;
  unread: number;
};
export type Rights = { owner: boolean; manage: boolean; moderate: boolean };
export type Channel = { id: number; name: string; unread: number };
export type Role = { id: number; name: string; color: string; manage: boolean; moderate: boolean };
/** The open server; only its members get the invite code. */
export type ServerInfo = Omit<ServerRow, 'unread'> & {
  code: string;
  rights: Rights;
  channels: Channel[];
  roles: Role[];
};
export type Reaction = { emoji: string; count: number; mine: boolean };
export type Message = {
  id: number;
  sender: number;
  kind: 'text' | 'image' | 'video';
  body: string;
  reply_to?: number | null;
  /** '' when the replied-to message is a photo; null when it was deleted. */
  reply_body?: string | null;
  reply_name?: string | null;
  pinned: boolean;
  created: number;
  username: string;
  name: string;
  avatar?: string | null;
  role_color?: string | null;
  mine: boolean;
  reactions: Reaction[];
};
export type Member = {
  id: number;
  username: string;
  name: string;
  avatar?: string | null;
  role?: number | null;
  role_name?: string | null;
  role_color?: string | null;
  owner: boolean;
  mine: boolean;
  manage: boolean;
};
export type Reply<T = object> = { ok: boolean; error?: string } & Partial<T>;

export async function huddle<T = object>(
  action: string,
  data: Record<string, unknown> = {}
): Promise<Reply<T>> {
  if (isEnvBrowser()) return (await import('./demo')).demo(action, data) as Reply<T>;
  return fetchNui<Reply<T>>('huddle:request', { ...data, action }).catch(
    () => ({ ok: false }) as Reply<T>
  );
}
