import { settings as phoneSettings } from '../../../publicConfig';

// Shapes of attachment message content. The server stores them as JSON strings
// (see sanitizeContent in server/apps/message.lua); older rows may hold plain text.

export type LocationContent = {
  x?: number;
  y?: number;
  z?: number;
  street?: string;
  area?: string;
};

export type ContactContent = { number: string; name?: string };

export type MoneyContent = {
  kind: 'send' | 'request';
  amount: number;
  status: 'paid' | 'pending';
};

export type VoiceContent = { src: string; duration: number };

/** Longest voice note, in seconds. Keeps the base64 payload under the server cap. */
export const VOICE_MAX_SECONDS = 20;

export const MONEY_PRESETS = [50, 100, 250, 500, 1000];
export const MONEY_MAX = 1_000_000;

function parseObject(content: string | null): Record<string, unknown> | null {
  const text = content?.trim();
  if (!text || !text.startsWith('{')) return null;
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

const str = (value: unknown) =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;
const num = (value: unknown) => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : undefined;
};

export function parseLocation(content: string | null): LocationContent {
  const data = parseObject(content);
  if (!data) return { street: str(content) };
  return {
    x: num(data.x),
    y: num(data.y),
    z: num(data.z),
    street: str(data.street),
    area: str(data.area),
  };
}

export function parseContact(content: string | null): ContactContent | null {
  const data = parseObject(content);
  const number = data ? str(data.number) : str(content);
  if (!number) return null;
  return { number, name: data ? str(data.name) : undefined };
}

export function parseMoney(content: string | null): MoneyContent | null {
  const data = parseObject(content);
  const amount = num(data?.amount);
  if (!data || !amount) return null;
  return {
    kind: data.kind === 'request' ? 'request' : 'send',
    amount,
    status: data.status === 'pending' ? 'pending' : 'paid',
  };
}

export function parseVoice(content: string | null): VoiceContent | null {
  const data = parseObject(content);
  const src = data ? str(data.src) : str(content);
  if (!src || !/^(data:audio\/|https?:|nui:)/.test(src)) return null;
  return { src, duration: Math.max(0, Math.round(num(data?.duration) ?? 0)) };
}

/** An amount in Config.Currency, rounded to whole units. */
export function formatMoney(amount: number) {
  return phoneSettings.currency + Math.round(amount).toLocaleString('en-US');
}

export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Stable bar heights (0.25–1) for a voice note's waveform, derived from its source. */
export function waveformFor(seed: string, count: number) {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += Math.max(1, Math.floor(seed.length / 64))) {
    hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  }
  return Array.from({ length: count }, (_, i) => {
    hash = Math.imul(hash ^ (i + 1), 16777619);
    return 0.25 + ((hash >>> 0) % 1000) / 1333;
  });
}
