import { useSyncExternalStore } from 'react';
import type { MessageChannel } from '../components/Apps/Message/types';

type MessageUnreadState = {
  total: number;
  byChannel: Record<number, number>;
};

let state: MessageUnreadState = {
  total: 0,
  byChannel: {},
};

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function normalizeCount(value: unknown) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.floor(parsed));
}

function buildStateFromChannels(channels: MessageChannel[]): MessageUnreadState {
  const byChannel: Record<number, number> = {};
  let total = 0;

  for (const channel of channels) {
    const channelId = Number(channel?.id);
    if (!Number.isFinite(channelId)) continue;

    const unread = normalizeCount(channel.unread);
    byChannel[channelId] = unread;
    total += unread;
  }

  return { total, byChannel };
}

export function setMessageUnreadFromChannels(channels: MessageChannel[]) {
  const next = buildStateFromChannels(Array.isArray(channels) ? channels : []);
  const sameTotal = state.total === next.total;
  const sameSize = Object.keys(state.byChannel).length === Object.keys(next.byChannel).length;
  const sameMap =
    sameSize &&
    Object.keys(next.byChannel).every((key) =>
      Object.prototype.hasOwnProperty.call(state.byChannel, key)
        ? state.byChannel[Number(key)] === next.byChannel[Number(key)]
        : false
    );

  if (sameTotal && sameMap) return;

  state = next;
  emit();
}

export function setMessageUnreadTotal(total: unknown) {
  const nextTotal = normalizeCount(total);
  if (state.total === nextTotal) return;

  state = {
    ...state,
    total: nextTotal,
  };
  emit();
}

export function clearMessageUnread() {
  if (state.total === 0 && Object.keys(state.byChannel).length === 0) return;

  state = {
    total: 0,
    byChannel: {},
  };
  emit();
}

export function useMessageUnread() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state
  );
}
