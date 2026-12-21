import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useNuiEvent } from '../../hooks/useNuiEvent';
import { usePhoneUiConfigStore } from '../../stores/phoneUiConfig';
import { networkBlock, useSignalLevel } from '../../stores/signal';
import { fetchNui } from '../../utils/fetchNui';

export type Weather = {
  nextGameMinutes?: number;
  minute?: number;
  condition: string;
  zone?: string;
  region?: string;
  nextCondition?: string;
  progress?: number;
  nextInMinutes?: number;
  wind?: number;
  rain?: number;
  hour?: number;
};
type World = { weather?: Weather };
type WidgetData = World & { balance: number | null };

const WidgetContext = createContext<WidgetData>({ balance: null });

const BALANCE_EVENT = 'message:getBalance';

function useReading<T>(load: (() => Promise<T>) | null, interval: number, revision = 0) {
  const [value, setValue] = useState<T | null>(null);

  useEffect(() => {
    if (!load) return;
    let active = true;
    let timer: number;

    const refresh = async () => {
      const next = await load().catch(() => null);
      if (!active) return;
      setValue(next);
      timer = window.setTimeout(refresh, interval);
    };

    void refresh();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [load, interval, revision]);

  return value;
}

function readWorld(value: World | undefined): World {
  const weather = value?.weather;
  return {
    weather:
      weather && typeof weather.condition === 'string'
        ? {
            ...weather,
            zone: typeof weather.zone === 'string' ? weather.zone : undefined,
            region: typeof weather.region === 'string' ? weather.region : undefined,
            nextInMinutes:
              typeof weather.nextInMinutes === 'number' ? weather.nextInMinutes : undefined,
          }
        : undefined,
  };
}

export async function readBalance() {
  if (networkBlock(BALANCE_EVENT)) return null;
  const response = await fetchNui<{ ok?: boolean; balance?: unknown }>(
    BALANCE_EVENT,
    {},
    { ok: true, balance: 8420 }
  );
  return response?.ok === true &&
    typeof response.balance === 'number' &&
    Number.isFinite(response.balance)
    ? response.balance
    : null;
}

const previewWeather = {
  condition: 'clouds',
  zone: 'Vespucci Beach',
  region: 'Los Santos',
  wind: 14,
  rain: 0,
  nextCondition: 'clear',
  hour: 14,
};
async function loadWeather() {
  const world = await fetchNui<World>(
    'widgets:read',
    { weather: true },
    { weather: previewWeather }
  ).catch(() => undefined);
  return readWorld(world);
}
export function useWeather() {
  return useReading(loadWeather, 3500);
}

export function WidgetDataProvider({ active, children }: { active: boolean; children: ReactNode }) {
  const { widgets, quickControls } = usePhoneUiConfigStore();
  useSignalLevel();
  const walletOnline = !quickControls.airplaneMode && !networkBlock(BALANCE_EVENT);
  const world = useReading(active && widgets.weather ? loadWeather : null, 3500);
  const [bankRevision, setBankRevision] = useState(0);
  useNuiEvent('bank:refresh', () => setBankRevision((v) => v + 1));
  const balance = useReading(
    active && widgets.wallet && walletOnline ? readBalance : null,
    45000,
    bankRevision
  );

  return (
    <WidgetContext value={{ ...world, balance: walletOnline ? balance : null }}>
      {children}
    </WidgetContext>
  );
}

export const useWidgetData = () => useContext(WidgetContext);
