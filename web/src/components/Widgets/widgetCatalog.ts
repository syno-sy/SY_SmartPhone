export const WIDGETS = [
  { id: 'weather', label: 'settings.weather', icon: 'solar:cloud-sun-bold', size: { w: 4, h: 2 } },
  { id: 'clock', label: 'apps.clock', icon: 'solar:clock-circle-bold', size: { w: 2, h: 2 } },
  { id: 'calendar', label: 'widgets.calendar', icon: 'solar:calendar-bold', size: { w: 4, h: 2 } },
  { id: 'music', label: 'widgets.music', icon: 'solar:music-note-2-bold', size: { w: 4, h: 2 } },
  { id: 'wallet', label: 'widgets.wallet', icon: 'solar:wallet-bold', size: { w: 4, h: 2 } },
  {
    id: 'battery',
    label: 'settings.battery',
    icon: 'solar:battery-charge-bold',
    size: { w: 2, h: 2 },
  },
] as const;

export type WidgetId = (typeof WIDGETS)[number]['id'];
export type WidgetPrefs = Record<WidgetId, boolean>;

export const DEFAULT_WIDGETS: WidgetPrefs = {
  weather: false,
  clock: false,
  calendar: false,
  music: false,
  wallet: false,
  battery: false,
};
