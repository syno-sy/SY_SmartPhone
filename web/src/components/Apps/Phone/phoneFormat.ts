import { digitsOnly } from '../../../utils/phoneNumber';
import type { PhoneContact, RecentCall, Voicemail } from './phone.types';

type T = (key: string, vars?: Record<string, string | number>) => string;

export { digitsOnly } from '../../../utils/phoneNumber';

export const findContact = (contacts: PhoneContact[], number: string) => {
  const digits = digitsOnly(number);
  return digits ? contacts.find((contact) => digitsOnly(contact.number) === digits) : undefined;
};

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

/** "Today", "Yesterday", a weekday this week, else a short date. */
export function dayLabel(unix: number | undefined, t: T) {
  if (!unix) return t('phone.recent');
  const date = new Date(unix * 1000);
  const days = Math.round(
    (startOfDay(new Date()).getTime() - startOfDay(date).getTime()) / 86400000
  );
  if (days <= 0) return t('phone.today');
  if (days === 1) return t('phone.yesterday');
  if (days < 7) return date.toLocaleDateString(undefined, { weekday: 'long' });
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export const clock = (unix?: number) =>
  unix ? new Date(unix * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

export const seconds = (value: number) => {
  const total = Math.max(0, Math.round(value));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export type CallLine = { key: string; ids: number[]; call: RecentCall; count: number };
export type CallDay = { day: string; lines: CallLine[] };

/** Groups calls by day and folds back-to-back calls with the same number and kind. */
export function groupCalls(calls: RecentCall[], t: T): CallDay[] {
  const days: CallDay[] = [];
  calls.forEach((call, index) => {
    const day = dayLabel(call.date, t);
    let group = days[days.length - 1];
    if (!group || group.day !== day) {
      group = { day, lines: [] };
      days.push(group);
    }
    const last = group.lines[group.lines.length - 1];
    if (last && last.call.number === call.number && last.call.type === call.type) {
      if (call.id != null) last.ids.push(call.id);
      last.count += 1;
    } else {
      group.lines.push({
        key: `${call.id ?? 'i'}-${index}`,
        ids: call.id != null ? [call.id] : [],
        call,
        count: 1,
      });
    }
  });
  return days;
}

function flag(value: unknown) {
  if (value === true) return true;
  if (typeof value === 'number') return value >= 1;
  if (typeof value === 'string')
    return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
  return false;
}

const record = (item: unknown) =>
  item && typeof item === 'object' ? (item as Record<string, unknown>) : null;
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const unixOf = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

export function normalizeRecentCalls(value: unknown): RecentCall[] {
  if (!Array.isArray(value)) return [];
  const list: RecentCall[] = [];
  for (const item of value) {
    const entry = record(item);
    const number = text(entry?.number);
    if (!entry || !number) continue;
    const kind = text(entry.type).toLowerCase();
    const id = Number(entry.id);
    list.push({
      id: Number.isInteger(id) && id > 0 ? id : undefined,
      name: text(entry.name) || number,
      number,
      type: kind === 'incoming' || kind === 'missed' ? kind : 'outgoing',
      time: text(entry.time) || '--:--',
      date: unixOf(entry.date),
      anonymous: entry.anonymous === true,
    });
  }
  return list;
}

export const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '#'];

/** A contact's A–Z section; names that start with anything else go under '#'. */
export const letterOf = (name: string) => {
  const first = name.trim().charAt(0).toUpperCase();
  return first >= 'A' && first <= 'Z' ? first : '#';
};

export function normalizeContacts(value: unknown): PhoneContact[] {
  if (!Array.isArray(value)) return [];
  const list: PhoneContact[] = [];
  for (const item of value) {
    const entry = record(item);
    const number = text(entry?.number);
    if (!entry || !number) continue;
    list.push({
      name: text(entry.name) || number,
      number,
      anonymous: flag(entry.anonymous),
      favorite: flag(entry.favorite ?? entry.fav),
      blocked: flag(entry.blocked ?? entry.block),
      avatar: text(entry.avatar) || undefined,
    });
  }
  return list;
}

export function normalizeVoicemails(value: unknown): Voicemail[] {
  if (!Array.isArray(value)) return [];
  const list: Voicemail[] = [];
  for (const item of value) {
    const entry = record(item);
    const id = Number(entry?.id);
    const url = text(entry?.url);
    if (!entry || !Number.isInteger(id) || !url.startsWith('data:audio/')) continue;
    list.push({
      id,
      phone: text(entry.phone) || undefined,
      hidden: entry.hidden === true,
      url,
      duration: Math.max(0, Number(entry.duration) || 0),
      read: entry.read === true,
      date: unixOf(entry.date),
    });
  }
  return list;
}
