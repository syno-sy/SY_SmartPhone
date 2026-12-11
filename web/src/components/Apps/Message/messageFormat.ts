import type { MessageRow } from './types';

export function toDate(value: string | null | undefined) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function daysAgo(date: Date) {
  return Math.round((startOfDay(new Date()) - startOfDay(date)) / 86_400_000);
}

export function formatClock(date: Date) {
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

/** Inbox time: "15:20", "Yesterday", "Monday" or "3 Dec". */
export function formatListTime(value: string | null | undefined, yesterday: string) {
  const date = toDate(value);
  if (!date) return '';
  const days = daysAgo(date);
  if (days <= 0) return formatClock(date);
  if (days === 1) return yesterday;
  if (days < 7) return new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(date);
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(date);
}

/** Thread separator label: day part ("Today", "Yesterday", weekday or date). */
export function formatDayLabel(date: Date, today: string, yesterday: string) {
  const days = daysAgo(date);
  if (days <= 0) return today;
  if (days === 1) return yesterday;
  if (days < 7) return new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(date);
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(date);
}

/** Messages more than 30 minutes apart (or on another day) get a time separator. */
export function needsSeparator(previous: MessageRow | undefined, current: MessageRow) {
  if (!previous) return true;
  const a = toDate(previous.created_at);
  const b = toDate(current.created_at);
  if (!a || !b) return false;
  return startOfDay(a) !== startOfDay(b) || b.getTime() - a.getTime() > 30 * 60_000;
}

export function initialsOf(name: string) {
  const parts = name
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '#';
  if (/^\d/.test(parts[0])) return '#';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : '';
  return (first + last).toUpperCase();
}

const MONOGRAM_COLORS = [
  '#5e5ce6',
  '#0a84ff',
  '#30b0c7',
  '#34c759',
  '#ff9f0a',
  '#ff6482',
  '#bf5af2',
  '#64748b',
];

/** Stable colour per name for letter avatars. */
export function monogramColor(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return MONOGRAM_COLORS[Math.abs(hash) % MONOGRAM_COLORS.length];
}

export function normalizePhoneKey(value: string | null | undefined) {
  if (!value) return '';
  const trimmed = value.trim();
  if (trimmed.length === 0) return '';
  const digitsOnly = trimmed.replace(/\D/g, '');
  return digitsOnly.length > 0 ? digitsOnly : trimmed;
}
