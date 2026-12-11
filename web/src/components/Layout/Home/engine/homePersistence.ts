import {
  getPhoneUiConfigSnapshot,
  hydratePhoneUiConfigFromLua,
  updatePhoneUiConfig,
} from '../../../../stores/phoneUiConfig';
import { defaultState } from './homeEngine';
import type { HomeLayoutState } from './homeTypes';

function isLayoutState(data: unknown): data is HomeLayoutState {
  if (!data || typeof data !== 'object') return false;

  const layout = data as Partial<HomeLayoutState>;
  return (
    layout.version === 1 &&
    typeof layout.cols === 'number' &&
    typeof layout.rows === 'number' &&
    typeof layout.dockCols === 'number' &&
    typeof layout.pages === 'number' &&
    Array.isArray(layout.placements)
  );
}

export function coerceLayoutState(data: unknown): HomeLayoutState | null {
  return isLayoutState(data) ? data : null;
}

export async function loadLayoutFromDB(): Promise<HomeLayoutState> {
  await hydratePhoneUiConfigFromLua();
  const configLayout = coerceLayoutState(getPhoneUiConfigSnapshot().homeLayout);
  return configLayout ?? defaultState();
}

let saveTimer: number | null = null;
export function saveLayoutDebounced(state: HomeLayoutState, ms = 350) {
  if (saveTimer) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    updatePhoneUiConfig({ homeLayout: state });
  }, ms);
}
