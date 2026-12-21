import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';

/** Shade's violet; also in Shade.module.css (--sh-accent). Sheets render outside the app. */
export const ACCENT = '#8f75f0';

export type Kind = 'text' | 'image' | 'video' | 'location';
/** A room in the hub list. `body` is only set for a text message. */
export type Room = {
  id: number;
  name: string;
  owner: boolean;
  kind?: Kind | null;
  body?: string | null;
  handle?: string | null;
  time: number;
  unread: number;
};
/** The open room; only its members get the invite code. */
export type RoomInfo = { id: number; name: string; code: string; owner: boolean };
export type Message = {
  id: number;
  handle: string;
  kind: Kind;
  body: string;
  created: number;
  mine: boolean;
};
export type Member = { handle: string; admin: boolean; mine: boolean };
export type Reply<T = object> = { ok: boolean; error?: string } & Partial<T>;

export async function shade<T = object>(
  action: string,
  data: Record<string, unknown> = {}
): Promise<Reply<T>> {
  if (isEnvBrowser()) return (await import('./demo')).demo(action, data) as Reply<T>;
  return fetchNui<Reply<T>>('shade:request', { ...data, action }).catch(
    () => ({ ok: false }) as Reply<T>
  );
}

/** Sends the player's position to a room (read by the client, which knows the street). */
export async function shareLocation(room: number): Promise<Reply> {
  if (isEnvBrowser()) return (await import('./demo')).demo('location', { room });
  return fetchNui<Reply>('shade:location', { room }).catch(() => ({ ok: false }));
}

/** Two letters for a name, as the room and member avatars show it. */
export function initials(name: string) {
  const words = name
    .replace(/^@/, '')
    .trim()
    .split(/[\s._]+/)
    .filter(Boolean);
  if (!words.length) return '#';
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
}

const SHADES = [
  ['#3a3a44', '#1d1d24'],
  ['#44363f', '#221a20'],
  ['#353f39', '#1a201c'],
  ['#443a33', '#221c18'],
  ['#343c46', '#191e24'],
  ['#403f35', '#201f19'],
];

/** A muted graphite gradient that stays the same for the same id or name. */
export function shadeOf(key: string | number) {
  let hash = 0;
  for (const char of String(key)) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  const [from, to] = SHADES[Math.abs(hash) % SHADES.length];
  return `linear-gradient(150deg, ${from}, ${to})`;
}
