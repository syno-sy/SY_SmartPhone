import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePhoneUiConfigStore } from '../../stores/phoneUiConfig';
import { networkBlock, useSignalLevel } from '../../stores/signal';
import { fetchNui } from '../../utils/fetchNui';
import { isEnvBrowser } from '../../utils/misc';

type Weather = {
  condition: string;
  zone?: string;
  region?: string;
  nextCondition?: string;
  nextInMinutes?: number;
  wind?: number;
  rain?: number;
  hour?: number;
};
type Radio = { inVehicle: boolean; canTune: boolean; station?: string };
export type RadioAction = 'previous' | 'toggle' | 'next';

type World = { weather?: Weather; radio?: Radio };
type WidgetData = World & {
  balance: number | null;
  tune: (action: RadioAction) => Promise<boolean>;
};

const WidgetContext = createContext<WidgetData>({ balance: null, tune: async () => false });

const STATIONS = ['Los Santos Rock Radio', 'Radio Mirror Park', 'Non-Stop-Pop FM'];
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
  const radio = value?.radio;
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
    radio:
      radio && typeof radio.inVehicle === 'boolean' && typeof radio.canTune === 'boolean'
        ? {
            inVehicle: radio.inVehicle,
            canTune: radio.canTune,
            station: typeof radio.station === 'string' ? radio.station : undefined,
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
  const { weather, music } = widgets;
  useSignalLevel();
  const [stationIndex, setStationIndex] = useState(0);
  const [radioOn, setRadioOn] = useState(true);
  const [revision, setRevision] = useState(0);

  const loadWorld = useCallback(async () => {
    const value = await fetchNui<World>(
      'widgets:read',
      { weather, music },
      {
        weather: weather ? previewWeather : undefined,
        radio: music
          ? {
              inVehicle: true,
              canTune: true,
              station: radioOn ? STATIONS[stationIndex] : undefined,
            }
          : undefined,
      }
    );
    return readWorld(value);
  }, [weather, music, stationIndex, radioOn]);

  const walletOnline = !quickControls.airplaneMode && !networkBlock(BALANCE_EVENT);
  const world = useReading(active && (weather || music) ? loadWorld : null, 3500, revision);
  const balance = useReading(active && widgets.wallet && walletOnline ? readBalance : null, 45000);

  const tune = async (action: RadioAction) => {
    const response = await fetchNui<{ ok?: boolean }>(
      'widgets:radio',
      { action },
      { ok: true }
    ).catch(() => null);
    if (response?.ok !== true) return false;

    if (isEnvBrowser()) {
      if (action === 'toggle') setRadioOn((value) => !value);
      else {
        setStationIndex(
          (value) => (value + STATIONS.length + (action === 'next' ? 1 : -1)) % STATIONS.length
        );
        setRadioOn(true);
      }
    }
    setRevision((value) => value + 1);
    return true;
  };

  return (
    <WidgetContext value={{ ...world, balance: walletOnline ? balance : null, tune }}>
      {children}
    </WidgetContext>
  );
}

export const useWidgetData = () => useContext(WidgetContext);
