import type { HomeLayoutState } from './homeTypes';
import { defaultState } from './homeEngine';
const LS_KEY = 'home_layout_v1';
async function fetchNui<T = any>(event: string, data?: any): Promise<T> {
    try {
        const res = await fetch(`https://nui-event/${event}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data ?? {}),
        });
        return (await res.json()) as T;
    }
    catch {
        return null as any;
    }
}
export async function loadLayoutFromDB(): Promise<HomeLayoutState> {
    const fromDb = await fetchNui<HomeLayoutState | null>('home:getLayout');
    if (fromDb && fromDb.version === 1)
        return fromDb;
    try {
        const raw = localStorage.getItem(LS_KEY);
        if (raw) {
            const parsed = JSON.parse(raw) as HomeLayoutState;
            if (parsed?.version === 1)
                return parsed;
        }
    }
    catch { }
    return defaultState();
}
let saveTimer: number | null = null;
export function saveLayoutDebounced(state: HomeLayoutState, ms = 350) {
    try {
        localStorage.setItem(LS_KEY, JSON.stringify(state));
    }
    catch { }
    if (saveTimer)
        window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(async () => {
        await fetchNui('home:saveLayout', state);
    }, ms);
}
