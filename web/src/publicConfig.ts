import catalog from '../../config/AppStore.json';
import defaults from '../../config/DefaultPhoneData.json';
import { isEnvBrowser } from './utils/misc';

export const settings = {
  defaultProfilePhoto: import.meta.env.VITE_DEFAULT_PROFILE_PHOTO as string,
  catalog,
  defaults,
  disabled: [] as string[],
  eventInterval: 1,
  showEvents: true,
  cameraFilters: [] as { label: string }[],
  freeze: { Enabled: true, Key: 'X' },
  roll: { Enabled: true, LeftKey: 'Z', RightKey: 'C' },
  clock: { MaxAlarms: 20, SnoozeMinutes: 9, RingSeconds: 60 },
  browser: {
    SearchUrl: 'https://yep.com/web?q=%s',
    MaxTabs: 6,
    HistoryLimit: 150,
    WhitelistedDomains: [] as string[],
    BlacklistedDomains: [] as string[],
    DefaultBookmarks: [
      { title: 'Yep', url: 'https://yep.com' },
      { title: 'Wikipedia', url: 'https://wikipedia.org' },
    ],
  },
  calendar: {
    MaxEntries: 200,
    MaxTitleLength: 120,
    MaxNoteLength: 500,
    ReminderChoices: [0, 5, 15, 30, 60, 120, 1440],
    Colors: {
      coral: '#ff6b5b',
      amber: '#f7b955',
      mint: '#3ecf8e',
      sky: '#4aa8ff',
      violet: '#a87dff',
      slate: '#8b93a7',
    },
  },
  weather: { Sunrise: { hour: 6, minute: 0 }, Sunset: { hour: 20, minute: 30 } },
  valet: { fee: 2500, vat: 0.02 },
};

export async function loadPublicConfig() {
  if (isEnvBrowser()) return;
  const resource = (
    window as unknown as { GetParentResourceName: () => string }
  ).GetParentResourceName();
  const response = await fetch('https://' + resource + '/phoneUi:publicConfig', {
    method: 'POST',
    body: '{}',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!response.ok) throw new Error('Phone configuration unavailable');
  const data = await response.json();
  Object.assign(settings, data);
  if (!Array.isArray(settings.disabled)) settings.disabled = [];
  if (!Array.isArray(settings.catalog)) settings.catalog = [];
}
