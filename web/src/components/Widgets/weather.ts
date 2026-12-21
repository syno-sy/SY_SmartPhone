import { useLocalStorage } from '@mantine/hooks';
import { usePhoneTime } from '../../hooks/usePhoneTime';
import { settings as phoneSettings } from '../../publicConfig';
import { usePhoneUiConfigStore } from '../../stores/phoneUiConfig';
import type { Weather } from './WidgetData';

const WEATHER = {
  clear: { icon: 'solar:sun-bold', label: 'widgets.weatherClear' },
  clouds: { icon: 'solar:cloud-sun-bold', label: 'widgets.weatherClouds' },
  rain: { icon: 'solar:cloud-rain-bold', label: 'widgets.weatherRain' },
  storm: { icon: 'solar:cloud-bolt-bold', label: 'widgets.weatherStorm' },
  snow: { icon: 'solar:snowflake-bold', label: 'widgets.weatherSnow' },
  haze: { icon: 'solar:cloud-bold', label: 'widgets.weatherHaze' },
  unknown: { icon: 'solar:cloud-bold', label: 'widgets.unavailable' },
};
export function weatherCondition(key?: string) {
  return key && Object.hasOwn(WEATHER, key)
    ? WEATHER[key as keyof typeof WEATHER]
    : WEATHER.unknown;
}

const climate = new Map([
  ['clear', { low: 17, high: 30, humidity: 42, visibility: 28, uv: 9 }],
  ['clouds', { low: 16, high: 24, humidity: 63, visibility: 18, uv: 5 }],
  ['haze', { low: 18, high: 27, humidity: 72, visibility: 4, uv: 4 }],
  ['rain', { low: 13, high: 18, humidity: 89, visibility: 7, uv: 2 }],
  ['storm', { low: 12, high: 17, humidity: 94, visibility: 3, uv: 1 }],
  ['snow', { low: -6, high: 1, humidity: 84, visibility: 5, uv: 2 }],
]);
export const night = (hour: number) =>
  hour < phoneSettings.weather.Sunrise.hour ||
  hour >= phoneSettings.weather.Sunset.hour + phoneSettings.weather.Sunset.minute / 60;

export function useForecast(weather?: Weather) {
  const { hours } = usePhoneTime();
  const { timeFormat } = usePhoneUiConfigStore();
  // The player's own choice wins; Config.Weather.Units is the default.
  const [unit, setUnit] = useLocalStorage({
    key: 'sy-weather-unit',
    defaultValue: phoneSettings.weather.Units === 'imperial' ? '°F' : '°C',
  });
  const profile = climate.get(weather?.condition ?? '');
  if (!profile || !weather) return null;
  const hour = weather.hour ?? hours;
  const imperial = unit === '°F';
  const temp = (c: number) => Math.round(imperial ? c * 1.8 + 32 : c);
  const clock = (h: number) =>
    timeFormat === '12'
      ? (h % 12 || 12) + (h < 12 ? ' AM' : ' PM')
      : String(h).padStart(2, '0') + ':00';
  const conditionAt = (h: number) => {
    const delta = ((h - hour + 24) % 24) * 60 - (weather.minute ?? 0);
    const change = weather.nextGameMinutes ?? (weather.progress ? 0 : Infinity);
    return delta > 0 && delta >= change && weather.nextCondition
      ? weather.nextCondition
      : weather.condition;
  };
  const degrees = (h: number) => {
    const { high, low } = climate.get(conditionAt(h)) ?? profile;
    return low + ((high - low) * (1 + Math.cos(((h - 15) * Math.PI) / 12))) / 2;
  };
  return { hour, conditionAt, profile, imperial, temp, clock, degrees, unit, setUnit };
}
