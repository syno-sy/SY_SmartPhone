import { useSyncExternalStore } from 'react';
import type { HomeLayoutState } from '../components/Layout/Home/engine/homeTypes';
import { DEFAULT_WIDGETS, type WidgetPrefs } from '../components/Widgets/widgetCatalog';
import { settings as phoneSettings } from '../publicConfig';
import { me } from '../utils/demoUser';
import { fetchNui } from '../utils/fetchNui';
import { DEFAULT_LOCK_CLOCK, normalizeLockClock, type LockClock } from '../utils/lockClock';
import { isEnvBrowser } from '../utils/misc';
import { playVibrate } from '../utils/vibrate';
import { flashIsland } from './islandFlash';

export type PhoneAccount = {
  avatar?: string;
  name: string;
  number: string;
  mail?: string;
};

export type QuickControls = {
  airplaneMode: boolean;
  sdrop: boolean;
  silentMode: boolean;
  streamerMode: boolean;
  hideNumber: boolean;
};

/** App icon art: one of the sets in img/apps, or 'custom' to pick per app. */
export type IconStyle = 'prism' | 'frost' | 'onyx';
export type IconSet = IconStyle | 'custom';
/** What the Action Button on the side of the phone does. */
export const ACTION_MODES = [
  'silent',
  'screenshot',
  'fastshare',
  'flashlight',
  'flightmode',
  'camera',
] as const;
export type ActionMode = (typeof ACTION_MODES)[number];
/** Per-app notifications: missing means on. */
export type AppNotificationMode = 'silent' | 'off';

/** A Clock alarm, in phone time (game or local). `days` are 0 (Sunday) to 6; none means once. */
export type Alarm = {
  id: string;
  hour: number;
  minute: number;
  label: string;
  days: number[];
  enabled: boolean;
  /** An ALARM_TONES id (utils/tones). */
  tone: string;
};

export const MAX_ALARMS = phoneSettings.clock.MaxAlarms;

const isInt = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

/** A ringtone from an https link (Config.CustomMp3). */
export type CustomTone = { id: string; name: string; url: string };
export const MAX_CUSTOM_RINGTONES = 10;

function normalizeCustomRingtones(value: unknown, fallback: CustomTone[]): CustomTone[] {
  if (!phoneSettings.customMp3) return [];
  // Lua encodes an empty array as {}.
  if (!Array.isArray(value)) return value && typeof value === 'object' ? [] : fallback;
  return value
    .filter(
      (tone): tone is CustomTone =>
        !!tone &&
        typeof tone.id === 'string' &&
        typeof tone.name === 'string' &&
        typeof tone.url === 'string' &&
        tone.url.startsWith('https://')
    )
    .slice(0, MAX_CUSTOM_RINGTONES)
    .map(({ id, name, url }) => ({ id, name, url }));
}

function normalizeAlarms(value: unknown, fallback: Alarm[]): Alarm[] {
  // Lua encodes an empty array as {}.
  if (!Array.isArray(value)) return value && typeof value === 'object' ? [] : fallback;
  return value
    .filter(
      (alarm) =>
        alarm &&
        typeof alarm.id === 'string' &&
        alarm.id.length <= 32 &&
        isInt(alarm.hour, 0, 23) &&
        isInt(alarm.minute, 0, 59)
    )
    .slice(0, MAX_ALARMS)
    .map((alarm) => ({
      id: alarm.id,
      hour: alarm.hour,
      minute: alarm.minute,
      label: typeof alarm.label === 'string' ? alarm.label.slice(0, 40) : '',
      days: Array.isArray(alarm.days)
        ? [...new Set<number>(alarm.days.filter((day: unknown) => isInt(day, 0, 6)))].sort()
        : [],
      enabled: alarm.enabled !== false,
      tone: typeof alarm.tone === 'string' ? alarm.tone.slice(0, 32) : 'default',
    }));
}

export type PhoneUiConfig = {
  wallpaperSrc: string;
  brightness: number;
  /** Phone sound volume, 0–100. */
  volume: number;
  phoneScale: number;
  phoneLang: string;
  timeDisplay: 'local' | 'game';
  timeFormat: '24' | '12';
  /** Lock screen and Control Center date: 'Sunday 20 December' or 'Sun 20 Dec'. */
  dateFormat: 'long' | 'short';
  /** Light during the day, dark at night. */
  appearanceAuto: boolean;
  notificationSound: boolean;
  /** Close All Notifications keeps notifications in Notification Center and hides banners. */
  notificationsOff: boolean;
  appNotifications: Record<string, AppNotificationMode>;
  iconSet: IconSet;
  actionButton: ActionMode;
  customIcons: Record<string, IconStyle>;
  alarms: Alarm[];
  /** The ringtone in use: 'default' or the id of a custom one. */
  ringtone: string;
  customRingtones: CustomTone[];
  widgets: WidgetPrefs;
  /** Lock-screen clock font, weight and colour (Wallpaper > Font & Color). */
  lockClock: LockClock;
  islandZoo: boolean;
  islandZooAnimal: string;
  /** Case colour picked in Settings, used when no phone item gives one (see stores/phoneCase). */
  phoneCase: PhoneCase;
  darkMode: boolean;
  facePass: boolean;
  homePassword: string;
  setupFinished: boolean;
  setupHasCredentials: boolean;
  setupEmail: string;
  phonePosition: {
    x: number;
    y: number;
  };
  storeApps: string[];
  /** Plates starred in Valet. */
  valetFavourites: string[];
  /** Jobs starred in Services. */
  servicesFavourites: string[];
  homeLayout: HomeLayoutState | null;
  phoneAccount: PhoneAccount;
  quickControls: QuickControls;
};

export type PhoneUiConfigPatch = Partial<Omit<PhoneUiConfig, 'phoneAccount' | 'quickControls'>> & {
  phoneAccount?: Partial<PhoneAccount>;
  quickControls?: Partial<QuickControls>;
};

const MIN_SCALE = 0.5;
const MAX_SCALE = 1.5;

export const DEFAULT_PHONE_UI_CONFIG: PhoneUiConfig = {
  wallpaperSrc: phoneSettings.defaults.wallpaperSrc,
  brightness: phoneSettings.defaults.brightness,
  volume: phoneSettings.defaults.volume,
  phoneScale: phoneSettings.defaults.phoneScale,
  phoneLang: 'en',
  timeDisplay: 'local',
  timeFormat: '24',
  dateFormat: 'long',
  appearanceAuto: false,
  notificationSound: phoneSettings.defaults.notificationSound,
  notificationsOff: phoneSettings.defaults.notificationsOff,
  appNotifications: {},
  iconSet:
    phoneSettings.defaults.iconSet === 'frost' || phoneSettings.defaults.iconSet === 'onyx'
      ? phoneSettings.defaults.iconSet
      : 'prism',
  actionButton: 'silent',
  customIcons: {},
  alarms: [],
  ringtone: 'default',
  customRingtones: [],
  widgets: DEFAULT_WIDGETS,
  lockClock: DEFAULT_LOCK_CLOCK,
  islandZoo: true,
  islandZooAnimal: 'cat',
  phoneCase: 'rose',
  darkMode: phoneSettings.defaults.darkMode,
  facePass: false,
  homePassword: '',
  setupFinished: true,
  setupHasCredentials: true,
  setupEmail: '',
  phonePosition: import.meta.env.DEV && isEnvBrowser() ? { x: 0.5, y: 0.5 } : { x: 1, y: 1 },
  storeApps: [],
  valetFavourites: [],
  servicesFavourites: [],
  homeLayout: null,
  phoneAccount: {
    avatar: phoneSettings.defaultProfilePhoto,
    name: me.name,
    number: '555-1234',
    mail: me.email,
  },
  quickControls: {
    airplaneMode: false,
    sdrop: true,
    silentMode: false,
    streamerMode: false,
    hideNumber: false,
  },
};

const MIN_BRIGHTNESS = 10;
const MAX_BRIGHTNESS = 100;
const PIN_LENGTH = 4;

function cloneConfig(base: PhoneUiConfig): PhoneUiConfig {
  return {
    ...base,
    phonePosition: { ...base.phonePosition },
    phoneAccount: { ...base.phoneAccount },
    quickControls: { ...base.quickControls },
    widgets: { ...base.widgets },
    lockClock: { ...base.lockClock },
  };
}

let phoneUiConfig: PhoneUiConfig = cloneConfig(DEFAULT_PHONE_UI_CONFIG);
let phonePositionEditing = false;
let hydrated = false;
let saveTimer: number | null = null;

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

function clamp(v: number, min: number, max: number) {
  return Math.min(Math.max(v, min), max);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function normalizePhonePosition(
  value: unknown,
  fallback: PhoneUiConfig['phonePosition']
): PhoneUiConfig['phonePosition'] {
  const record = asRecord(value);
  if (!record) return fallback;

  const x = Number(record.x);
  const y = Number(record.y);
  return {
    x: Number.isFinite(x) ? clamp(x, 0, 1) : fallback.x,
    y: Number.isFinite(y) ? clamp(y, 0, 1) : fallback.y,
  };
}

function normalizeVolume(value: unknown, fallback: number) {
  const num = Number(value);
  return Number.isFinite(num) ? clamp(Math.round(num), 0, 100) : fallback;
}

function normalizeBrightness(value: unknown, fallback: number) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return clamp(Math.round(num), MIN_BRIGHTNESS, MAX_BRIGHTNESS);
}

function normalizePhoneScale(value: unknown, fallback: number) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return clamp(Math.round(num * 100) / 100, MIN_SCALE, MAX_SCALE);
}

function normalizePhoneLang(value: unknown, fallback: string) {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function normalizeTimeDisplay(value: unknown, fallback: 'local' | 'game'): 'local' | 'game' {
  if (value === 'local' || value === 'game') return value;
  return fallback;
}

const ICON_STYLES: IconStyle[] = ['prism', 'frost', 'onyx'];

function normalizeIconSet(value: unknown, fallback: IconSet): IconSet {
  return value === 'custom' || ICON_STYLES.includes(value as IconStyle)
    ? (value as IconSet)
    : fallback;
}

/** Keeps only entries whose value is in allowed, so a bad save cannot break the icons. */
function normalizeChoiceMap<T extends string>(
  value: unknown,
  fallback: Record<string, T>,
  allowed: readonly T[]
) {
  const record = asRecord(value);
  if (!record) return { ...fallback };
  const out: Record<string, T> = {};
  for (const [key, v] of Object.entries(record)) {
    if (allowed.includes(v as T)) out[key] = v as T;
  }
  return out;
}

/** Case colours of Config.PhoneCases; each has a frame in img/frames. */
export const PHONE_CASES = [
  'black',
  'white',
  'cream',
  'mint',
  'rose',
  'fuchsia',
  'lightgreen',
  'orange',
] as const;
export type PhoneCase = (typeof PHONE_CASES)[number];

export function normalizePhoneCase(value: unknown, fallback: PhoneCase): PhoneCase {
  return PHONE_CASES.find((c) => c === value) ?? fallback;
}

function normalizeIslandZooAnimal(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || value.trim() === '') return fallback;
  return value.trim().slice(0, 32);
}

function normalizeWallpaper(value: unknown, fallback: string) {
  // The old b1-b31 wallpapers were removed; anyone still on one gets the default.
  if (typeof value === 'string' && /^\.\/img\/backgrounds\/b\d+\.png$/.test(value)) {
    return DEFAULT_PHONE_UI_CONFIG.wallpaperSrc;
  }
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function normalizeBoolean(value: unknown, fallback: boolean) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const lowered = value.toLowerCase();
    if (lowered === 'true' || lowered === '1') return true;
    if (lowered === 'false' || lowered === '0') return false;
  }
  return fallback;
}

function normalizeHomePassword(value: unknown, fallback: string) {
  if (typeof value !== 'string') return fallback;
  return value.replace(/\D/g, '').slice(0, PIN_LENGTH);
}

function normalizeHomeLayout(value: unknown): HomeLayoutState | null {
  const record = asRecord(value);
  return record ? (record as unknown as HomeLayoutState) : null;
}

function normalizePhoneAccount(
  value: unknown,
  fallback: PhoneUiConfig['phoneAccount']
): PhoneUiConfig['phoneAccount'] {
  const record = asRecord(value);
  if (!record) return { ...fallback };

  const avatar =
    typeof record.avatar === 'string' && record.avatar.length > 0 ? record.avatar : fallback.avatar;
  const name =
    typeof record.name === 'string' && record.name.length > 0 ? record.name : fallback.name;
  const number =
    typeof record.number === 'string' && record.number.length > 0 ? record.number : fallback.number;
  const mail =
    typeof record.mail === 'string' && record.mail.length > 0 ? record.mail : fallback.mail;

  return { avatar, name, number, mail };
}

function normalizeToggles<Key extends string>(value: unknown, fallback: Record<Key, boolean>) {
  const record = asRecord(value) ?? {};
  const out = { ...fallback };
  for (const key in out) {
    out[key] = normalizeBoolean(record[key], fallback[key]);
  }
  return out;
}

function normalizeSetupEmail(value: unknown, fallback: string) {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function normalizeConfig(
  value: unknown,
  fallback: PhoneUiConfig = DEFAULT_PHONE_UI_CONFIG
): PhoneUiConfig {
  const base = cloneConfig(fallback);
  const record = asRecord(value);
  if (!record) return base;

  return {
    wallpaperSrc: normalizeWallpaper(record.wallpaperSrc, base.wallpaperSrc),
    brightness: normalizeBrightness(record.brightness, base.brightness),
    volume: normalizeVolume(record.volume, base.volume),
    phoneScale: normalizePhoneScale(record.phoneScale, base.phoneScale),
    phoneLang: normalizePhoneLang(record.phoneLang, base.phoneLang),
    timeDisplay: normalizeTimeDisplay(record.timeDisplay, base.timeDisplay),
    ...normalizePrefs(record, base),
    islandZoo: normalizeBoolean(record.islandZoo, base.islandZoo),
    islandZooAnimal: normalizeIslandZooAnimal(record.islandZooAnimal, base.islandZooAnimal),
    phoneCase: normalizePhoneCase(record.phoneCase, base.phoneCase),
    darkMode: normalizeBoolean(record.darkMode, base.darkMode),
    facePass: normalizeBoolean(record.facePass, base.facePass),
    homePassword: normalizeHomePassword(record.homePassword, base.homePassword),
    setupFinished: normalizeBoolean(record.setupFinished, base.setupFinished),
    setupHasCredentials: normalizeBoolean(record.setupHasCredentials, base.setupHasCredentials),
    setupEmail: normalizeSetupEmail(record.setupEmail, base.setupEmail),
    phonePosition: normalizePhonePosition(record.phonePosition, base.phonePosition),
    storeApps: Array.isArray(record.storeApps)
      ? record.storeApps.filter((id): id is string => typeof id === 'string')
      : [],
    valetFavourites: Array.isArray(record.valetFavourites)
      ? record.valetFavourites.filter((plate): plate is string => typeof plate === 'string')
      : [],
    servicesFavourites: Array.isArray(record.servicesFavourites)
      ? record.servicesFavourites.filter((job): job is string => typeof job === 'string')
      : [],
    homeLayout: normalizeHomeLayout(record.homeLayout),
    phoneAccount: normalizePhoneAccount(record.phoneAccount, base.phoneAccount),
    quickControls: normalizeToggles(record.quickControls, base.quickControls),
  };
}

function normalizeRingtones(record: Record<string, unknown>, base: PhoneUiConfig) {
  const customRingtones = normalizeCustomRingtones(record.customRingtones, base.customRingtones);
  const wanted = typeof record.ringtone === 'string' ? record.ringtone : base.ringtone;
  return {
    customRingtones,
    ringtone: customRingtones.some((tone) => tone.id === wanted) ? wanted : 'default',
  };
}

/** Additional phone Settings preferences. */
function normalizePrefs(record: Record<string, unknown>, base: PhoneUiConfig) {
  return {
    timeFormat:
      record.timeFormat === '12' || record.timeFormat === '24'
        ? record.timeFormat
        : base.timeFormat,
    dateFormat:
      record.dateFormat === 'long' || record.dateFormat === 'short'
        ? record.dateFormat
        : base.dateFormat,
    appearanceAuto: normalizeBoolean(record.appearanceAuto, base.appearanceAuto),
    notificationSound: normalizeBoolean(record.notificationSound, base.notificationSound),
    notificationsOff: normalizeBoolean(record.notificationsOff, base.notificationsOff),
    appNotifications: normalizeChoiceMap(record.appNotifications, base.appNotifications, [
      'silent',
      'off',
    ] as const),
    iconSet: normalizeIconSet(record.iconSet, base.iconSet),
    actionButton: ACTION_MODES.includes(record.actionButton as ActionMode)
      ? (record.actionButton as ActionMode)
      : base.actionButton,
    customIcons: normalizeChoiceMap(record.customIcons, base.customIcons, ICON_STYLES),
    alarms: normalizeAlarms(record.alarms, base.alarms),
    ...normalizeRingtones(record, base),
    widgets: normalizeToggles(record.widgets, base.widgets),
    lockClock: normalizeLockClock(record.lockClock, base.lockClock),
  };
}

/** Phone volume as a 0–1 gain for audio played on the phone. */
export const getPhoneVolume = () => phoneUiConfig.volume / 100;

export function getPhoneUiConfigSnapshot() {
  return phoneUiConfig;
}

export async function hydratePhoneUiConfigFromLua() {
  if (hydrated) return;
  hydrated = true;

  try {
    const res = await fetchNui<Partial<PhoneUiConfig>>(
      'phoneUi:getConfig',
      {},
      DEFAULT_PHONE_UI_CONFIG
    );
    phoneUiConfig = normalizeConfig(res, DEFAULT_PHONE_UI_CONFIG);
    emit();
  } catch {}
}

export function applyPhoneUiConfigFromLua(value: unknown) {
  phoneUiConfig = normalizeConfig(value, phoneUiConfig);
  hydrated = true;
  emit();
}

export function updatePhoneUiConfig(patch: PhoneUiConfigPatch) {
  if (!patch || typeof patch !== 'object') return;

  const merged: PhoneUiConfig = {
    ...phoneUiConfig,
    ...patch,
    phonePosition:
      patch.phonePosition !== undefined
        ? normalizePhonePosition(patch.phonePosition, phoneUiConfig.phonePosition)
        : phoneUiConfig.phonePosition,
    brightness:
      patch.brightness !== undefined
        ? normalizeBrightness(patch.brightness, phoneUiConfig.brightness)
        : phoneUiConfig.brightness,
    volume:
      patch.volume !== undefined
        ? normalizeVolume(patch.volume, phoneUiConfig.volume)
        : phoneUiConfig.volume,
    phoneScale:
      patch.phoneScale !== undefined
        ? normalizePhoneScale(patch.phoneScale, phoneUiConfig.phoneScale)
        : phoneUiConfig.phoneScale,
    phoneLang:
      patch.phoneLang !== undefined
        ? normalizePhoneLang(patch.phoneLang, phoneUiConfig.phoneLang)
        : phoneUiConfig.phoneLang,
    timeDisplay:
      patch.timeDisplay !== undefined
        ? normalizeTimeDisplay(patch.timeDisplay, phoneUiConfig.timeDisplay)
        : phoneUiConfig.timeDisplay,
    ...normalizePrefs({ ...phoneUiConfig, ...patch }, phoneUiConfig),
    islandZoo:
      patch.islandZoo !== undefined
        ? normalizeBoolean(patch.islandZoo, phoneUiConfig.islandZoo)
        : phoneUiConfig.islandZoo,
    islandZooAnimal:
      patch.islandZooAnimal !== undefined
        ? normalizeIslandZooAnimal(patch.islandZooAnimal, phoneUiConfig.islandZooAnimal)
        : phoneUiConfig.islandZooAnimal,
    phoneCase: normalizePhoneCase(patch.phoneCase, phoneUiConfig.phoneCase),
    wallpaperSrc:
      patch.wallpaperSrc !== undefined
        ? normalizeWallpaper(patch.wallpaperSrc, phoneUiConfig.wallpaperSrc)
        : phoneUiConfig.wallpaperSrc,
    darkMode:
      patch.darkMode !== undefined
        ? normalizeBoolean(patch.darkMode, phoneUiConfig.darkMode)
        : phoneUiConfig.darkMode,
    homePassword:
      patch.homePassword !== undefined
        ? normalizeHomePassword(patch.homePassword, phoneUiConfig.homePassword)
        : phoneUiConfig.homePassword,
    setupFinished:
      patch.setupFinished !== undefined
        ? normalizeBoolean(patch.setupFinished, phoneUiConfig.setupFinished)
        : phoneUiConfig.setupFinished,
    setupHasCredentials:
      patch.setupHasCredentials !== undefined
        ? normalizeBoolean(patch.setupHasCredentials, phoneUiConfig.setupHasCredentials)
        : phoneUiConfig.setupHasCredentials,
    setupEmail:
      patch.setupEmail !== undefined
        ? normalizeSetupEmail(patch.setupEmail, phoneUiConfig.setupEmail)
        : phoneUiConfig.setupEmail,
    homeLayout:
      patch.homeLayout !== undefined
        ? normalizeHomeLayout(patch.homeLayout)
        : phoneUiConfig.homeLayout,
    phoneAccount:
      patch.phoneAccount !== undefined
        ? normalizePhoneAccount(
            { ...phoneUiConfig.phoneAccount, ...patch.phoneAccount },
            phoneUiConfig.phoneAccount
          )
        : phoneUiConfig.phoneAccount,
    quickControls: normalizeToggles(
      { ...phoneUiConfig.quickControls, ...patch.quickControls },
      phoneUiConfig.quickControls
    ),
  };

  if (phoneUiConfig.setupHasCredentials || phoneUiConfig.setupFinished) {
    merged.phoneAccount.name = phoneUiConfig.phoneAccount.name;
    merged.phoneAccount.mail = phoneUiConfig.phoneAccount.mail;
    merged.phoneAccount.number = phoneUiConfig.phoneAccount.number;
    merged.setupEmail = phoneUiConfig.setupEmail;
    merged.setupHasCredentials = phoneUiConfig.setupHasCredentials;
    merged.setupFinished = phoneUiConfig.setupFinished;
  }
  if (!merged.homePassword) merged.facePass = false;

  // User changes only: config loaded from Lua does not come through here, so it never flashes.
  const before = phoneUiConfig;
  phoneUiConfig = merged;
  emit();
  if (merged.quickControls.silentMode !== before.quickControls.silentMode) {
    flashIsland('silent', merged.quickControls.silentMode);
    playVibrate(merged.quickControls.silentMode ? 2 : 1);
  } else if (merged.darkMode !== before.darkMode) {
    flashIsland('theme', merged.darkMode);
  } else if ((merged.volume === 0) !== (before.volume === 0)) {
    flashIsland('volume', merged.volume > 0);
  }

  if (saveTimer) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(async () => {
    await fetchNui('phoneUi:updateConfig', merged, { ok: true } as { ok: boolean }).catch(() => {});
  }, 220);
}

export function usePhoneUiConfigStore() {
  return useSyncExternalStore(
    subscribePhoneUiConfig,
    () => phoneUiConfig,
    () => phoneUiConfig
  );
}

function subscribePhoneUiConfig(callback: () => void) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

export function setPhonePositionEditing(editing: boolean) {
  if (phonePositionEditing === editing) return;
  phonePositionEditing = editing;
  emit();
}

export function usePhonePositionEditing() {
  return useSyncExternalStore(
    subscribePhoneUiConfig,
    () => phonePositionEditing,
    () => false
  );
}
