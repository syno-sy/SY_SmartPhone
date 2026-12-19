import { useSyncExternalStore } from 'react';
import { isEnvBrowser } from '../utils/misc';
import { normalizePhoneCase, usePhoneUiConfigStore, type PhoneCase } from './phoneUiConfig';

// The case colour on screen. Lua sends 'phone:case' { case, choose }: the colour of the phone item in use,
// or choose = true when no item gives one (Config.ItemRequired off), so the player picks it in Settings.
// Without cases, or for an unknown colour, the phone is rose.
// In the browser (no Lua) the colour can be picked, to try the frames.
let state: { itemCase: PhoneCase; choose: boolean } = { itemCase: 'rose', choose: isEnvBrowser() };
const listeners = new Set<() => void>();

export function setPhoneCase(value: unknown) {
  const data = (value && typeof value === 'object' ? value : {}) as {
    case?: unknown;
    choose?: unknown;
  };
  const next = { itemCase: normalizePhoneCase(data.case, 'rose'), choose: data.choose === true };
  if (next.itemCase === state.itemCase && next.choose === state.choose) return;
  state = next;
  listeners.forEach((listener) => listener());
}

/** The case colour to show, and whether the player may pick it in Settings. */
export function usePhoneCase(): { phoneCase: PhoneCase; choose: boolean } {
  const { itemCase, choose } = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state
  );
  const { phoneCase } = usePhoneUiConfigStore();
  return { phoneCase: choose ? phoneCase : itemCase, choose };
}
