import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { getPhoneUiConfigSnapshot, type IconStyle } from '../../stores/phoneUiConfig';

// Every icon of every set, by "<set>/<file>".
const ICON_URLS = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../../../sy-assets/apps/*/*.webp', { eager: true, import: 'default' })
  ).map(([path, url]) => [path.split('/').slice(-2).join('/').replace('.webp', ''), url])
);

/** Each app's file in the Prism set, and in Frost and Onyx (same name in both). */
const ICON_FILES: Record<string, { prism: string; mono: string }> = {
  phone: { prism: 'phone', mono: 'sy_dial' },
  message: { prism: 'message', mono: 'sy_chats' },
  calculator: { prism: 'calculator', mono: 'sy_numix' },
  camera: { prism: 'camera', mono: 'sy_lens' },
  settings: { prism: 'settings', mono: 'sy_config' },
  appstore: { prism: 'appstore', mono: 'sy_hub' },
  valet: { prism: 'valet', mono: 'sy_garage' },
  banking: { prism: 'wallet', mono: 'sy_purse' },
  socials: { prism: 'sy_chirp', mono: 'sy_chirp' },
  photos: { prism: 'gallery', mono: 'sy_album' },
  notes: { prism: 'sy_jot', mono: 'sy_jot' },
  clock: { prism: 'sy_tempo', mono: 'sy_tempo' },
};

/** An app's icon in one set. */
export function appIconIn(id: AppId, style: IconStyle): string {
  const files = ICON_FILES[id];
  if (!files) return '';
  return ICON_URLS[`${style}/${style === 'prism' ? files.prism : files.mono}`] ?? '';
}

/** The style an app shows with the phone's icon setting (Settings > App Icons). */
export function appIconStyle(id: AppId, config = getPhoneUiConfigSnapshot()): IconStyle {
  return config.iconSet === 'custom' ? (config.customIcons[id] ?? 'prism') : config.iconSet;
}

export const appIcon = (id: AppId, config = getPhoneUiConfigSnapshot()) =>
  appIconIn(id, appIconStyle(id, config));

const Phone = lazy(() => import('./Phone/Phone'));
const Message = lazy(() => import('./Message/Message'));
const Calculator = lazy(() => import('./Calculator/Calculator'));
const Camera = lazy(() => import('./Camera/Camera'));
const Settings = lazy(() => import('./Settings/Settings'));
const AppStore = lazy(() => import('./AppStore/AppStore'));
const Valet = lazy(() => import('./Valet/Valet'));
const Banking = lazy(() => import('./Banking/Banking'));
const Socials = lazy(() => import('./Socials/Socials'));
const Photos = lazy(() => import('./Photos/Photos'));
const Notes = lazy(() => import('./Notes/Notes'));
const Clock = lazy(() => import('./Clock/Clock'));
export type AppId = string;
type AppComponent = LazyExoticComponent<ComponentType<any>>;

export type AppMeta = {
  id: AppId;
  name: string;
  component: AppComponent;
};

export const APP_LIST: AppMeta[] = [
  {
    id: 'phone',
    name: 'Phone',
    component: Phone,
  },
  {
    id: 'message',
    name: 'Message',
    component: Message,
  },
  {
    id: 'calculator',
    name: 'Calculator',
    component: Calculator,
  },
  {
    id: 'camera',
    name: 'Camera',
    component: Camera,
  },
  {
    id: 'settings',
    name: 'Settings',
    component: Settings,
  },
  {
    id: 'appstore',
    name: 'App Store',
    component: AppStore,
  },
  {
    id: 'valet',
    name: 'Valet',
    component: Valet,
  },
  {
    id: 'banking',
    name: 'Banking',
    component: Banking,
  },
  {
    id: 'socials',
    name: 'Socials',
    component: Socials,
  },
  {
    id: 'photos',
    name: 'Photos',
    component: Photos,
  },
  {
    id: 'notes',
    name: 'Notes',
    component: Notes,
  },
  {
    id: 'clock',
    name: 'Clock',
    component: Clock,
  },
];

const legacyIconIds: Record<string, AppId> = {
  bank: 'banking',
  gallery: 'photos',
  garages: 'valet',
  messages: 'message',
};

export function getNotificationIcon(appId: AppId | null, iconUrl?: string) {
  const legacyName = iconUrl?.match(/^\.\/img\/apps\/([\w-]+)\.png$/)?.[1];
  if (iconUrl && !legacyName) return iconUrl;
  const id = legacyName ?? appId;
  return (id && appIcon(legacyIconIds[id] ?? id)) || iconUrl;
}
