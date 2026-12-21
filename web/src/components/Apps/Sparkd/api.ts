import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';

export type Gender = 'male' | 'female';
export type Interest = Gender | 'both';
/** What other players see: never a phone number. */
export type Person = { id: number; name: string; age: number; job: string; photos: string[] };
export type Me = Person & { gender: Gender; interest: Interest };
export type Match = {
  id: number;
  created: number;
  peer: Person;
  kind?: Message['kind'] | null;
  body?: string | null;
  mine?: boolean;
  last?: number | null;
};
export type Message = {
  id: number;
  kind: 'text' | 'image' | 'video' | 'location';
  body: string;
  created: number;
  mine: boolean;
};
/** A photo to save: a new gallery item has its id; one already on the profile only its URL. */
export type PhotoInput = { id?: string; src: string };
export type Reply<T = object> = { ok: boolean; error?: string } & Partial<T>;

export async function sparkd<T = object>(
  action: string,
  data: Record<string, unknown> = {}
): Promise<Reply<T>> {
  if (isEnvBrowser()) return (await import('./demo')).demo(action, data) as Reply<T>;
  return fetchNui<Reply<T>>('sparkd:request', { ...data, action }).catch(
    () => ({ ok: false }) as Reply<T>
  );
}

/** Sends the player's position to a match (read by the client, which knows the street). */
export async function shareLocation(match: number): Promise<Reply> {
  if (isEnvBrowser()) return (await import('./demo')).demo('location', { match });
  return fetchNui<Reply>('sparkd:location', { match }).catch(() => ({ ok: false }));
}
