import { lazy } from 'react';
import loaders from 'virtual:phone-apps';
import { appDefaults, configuredApps, resolveAppId } from '../../appConfig';
import { settings as phoneSettings } from '../../publicConfig';
import { getPhoneUiConfigSnapshot, type IconStyle } from '../../stores/phoneUiConfig';

// Every icon of every set, by "<set>/<file>".
const ICON_URLS = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../../../sy-assets/apps/*/*.webp', { eager: true, import: 'default' })
  ).map(([path, url]) => [path.split('/').slice(-2).join('/'), url])
);

export type AppId = string;

export function appIconIn(id: AppId, style: IconStyle): string {
  const app = appDefaults(id);
  if (!app) return '';
  const file = style === 'prism' ? app.icon : app.monoIcon || app.icon;
  return ICON_URLS[style + '/' + file] ?? ICON_URLS['prism/' + app.icon] ?? '';
}

/** The style an app shows with the phone's icon setting (Settings > App Icons). */
export function appIconStyle(id: AppId, config = getPhoneUiConfigSnapshot()): IconStyle {
  const theme = appDefaults(id)?.iconTheme;
  if (config.iconSet === 'custom' && config.customIcons[id]) return config.customIcons[id];
  if (config.iconSet !== 'custom' && config.iconSet !== phoneSettings.defaults.iconSet)
    return config.iconSet;
  if (theme === 'onyx' || theme === 'frost' || theme === 'prism') return theme;
  return config.iconSet === 'custom' ? 'prism' : config.iconSet;
}

export const appIcon = (id: AppId, config = getPhoneUiConfigSnapshot()) =>
  appIconIn(id, appIconStyle(id, config));

const apps = configuredApps.flatMap((app) => {
  const load = loaders[app.component];
  if (!load || phoneSettings.disabled.includes(app.name)) return [];
  return [{ ...app, id: app.name, load, component: lazy(load) }];
});

export type AppMeta = (typeof apps)[number];
export const APP_LIST = apps.filter((app) => app.defaultapp).sort((a, b) => a.slot - b.slot);
export const DEFAULT_DOCK_APP_IDS = APP_LIST.filter((app) => app.slot === 9999).map(
  (app) => app.id
);

export const STORE_APPS = phoneSettings.catalog.flatMap((entry) => {
  const app = apps.find((candidate) => candidate.id === entry.name);
  if (!entry.enable || !app || app.defaultapp) return [];
  return [{ ...entry, ...app }];
});
export type StoreApp = (typeof STORE_APPS)[number];

export function installedApps(ids: string[]) {
  return [...APP_LIST, ...STORE_APPS.filter((app) => ids.includes(app.id))];
}

export function getNotificationIcon(appId: AppId | null, iconUrl?: string) {
  const legacyName = iconUrl?.match(/^\.\/img\/apps\/([\w-]+)\.png$/)?.[1];
  if (iconUrl && !legacyName) return iconUrl;
  const id = resolveAppId(legacyName ?? appId);
  return (id && appIcon(id)) || (appId && appIcon(appId)) || iconUrl;
}
