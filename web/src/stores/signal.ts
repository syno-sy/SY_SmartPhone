import { useSyncExternalStore } from 'react';
import { getPhoneUiConfigSnapshot } from './phoneUiConfig';

/**
 * Cell signal from client/signal.lua: the bar level (0-4) and, per app, the fewest bars its
 * server requests need (Config.CellTower.apps). Read by the status bar and by fetchNui.
 */
let level = 4;
let rules: Record<string, number> = {};
const listeners = new Set<() => void>();

window.addEventListener('message', (event: MessageEvent<{ action?: string; data?: unknown }>) => {
  const { action, data } = event.data ?? {};
  if (action === 'signalUpdate') {
    level = Math.min(4, Math.max(0, Number(data) || 0));
    listeners.forEach((listener) => listener());
  } else if (action === 'signalRules' && data && typeof data === 'object') {
    rules = data as Record<string, number>;
  }
});

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useSignalLevel = () => useSyncExternalStore(subscribe, () => level);

/** Maps NUI requests to the apps that own them. */
function appOf(eventName: string): string | null {
  if (/^(bank:|message:(sendMoney|payRequest|getBalance)$)/.test(eventName)) return 'banking';
  if (eventName === 'music:request') return 'music';
  if (eventName === 'services:request') return 'services';
  if (eventName.startsWith('mail:')) return 'mail';
  if (eventName.startsWith('message:')) return 'message';
  if (eventName.startsWith('framez:')) return 'framez';
  if (eventName.startsWith('sparkd:')) return 'sparkd';
  if (eventName.startsWith('chirp:')) return 'chirp';
  if (eventName.startsWith('shade:')) return 'shade';
  if (eventName.startsWith('bills:')) return 'bills';
  if (eventName.startsWith('fetch:')) return 'fetch';
  if (eventName.startsWith('notes:')) return 'notes';
  if (eventName === 'cards:request') return 'cards';
  if (eventName === 'huddle:request') return 'huddle';
  if (eventName === 'news:request') return 'news';
  if (eventName.startsWith('voicememo:')) return 'voicememo';
  if (/^(CallContact|phone:addToCall|phone:leaveVoicemail)$/.test(eventName)) return 'phone';
  if (/^(getVehicles|requestVehicle|trackVehicle|returnVehicle|cancelDelivery)$/.test(eventName))
    return 'valet';
  return null;
}

let lastNoticeAt = 0;

/** Why a request cannot reach the server right now, or null when it may go. */
export function networkBlock(eventName: string): 'airplane' | 'no_signal' | null {
  const app = appOf(eventName);
  if (!app || rules[app] == null) return null;
  if (getPhoneUiConfigSnapshot().quickControls.airplaneMode) return 'airplane';
  return level < rules[app] ? 'no_signal' : null;
}

/** Limit network warning banners to one every 3 seconds. */
export function showNetworkNotice(reason: 'airplane' | 'no_signal') {
  if (Date.now() - lastNoticeAt < 3000) return;
  lastNoticeAt = Date.now();
  window.postMessage(
    {
      action: 'phoneNotification',
      data: {
        notice: true,
        appId: 'settings',
        title: reason === 'airplane' ? 'signal.airplaneTitle' : 'signal.noSignalTitle',
        message: 'signal.noConnection',
      },
    },
    '*'
  );
}
