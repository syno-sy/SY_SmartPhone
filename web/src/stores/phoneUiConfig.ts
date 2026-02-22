import { useSyncExternalStore } from 'react';
import type { HomeLayoutState } from '../components/Layout/Home/engine/homeTypes';
import { fetchNui } from '../utils/fetchNui';

export type PhoneAccount = {
  avatar?: string;
  name: string;
  number: string;
  mail: string;
};

export type PhoneUiConfig = {
  wallpaperSrc: string;
  brightness: number;
  phoneScale: number;
  phoneLang: string;
  timeDisplay: 'local' | 'game';
  islandZoo: boolean;
  islandZooAnimal: string;
  darkMode: boolean;
  homePassword: string;
  setupFinished: boolean;
  setupHasCredentials: boolean;
  setupEmail: string;
  phonePosition: {
    x: number;
    y: number;
  };
  homeLayout: HomeLayoutState | null;
  phoneAccount: PhoneAccount;
};

export type PhoneUiConfigPatch = Partial<Omit<PhoneUiConfig, 'phoneAccount'>> & {
  phoneAccount?: Partial<PhoneAccount>;
};

const MIN_SCALE = 0.8;
const MAX_SCALE = 1.1;

export const DEFAULT_PHONE_UI_CONFIG: PhoneUiConfig = {
  wallpaperSrc: './img/backgrounds/b7.png',
  brightness: 100,
  phoneScale: 1.0,
  phoneLang: 'en',
  timeDisplay: 'local',
  islandZoo: true,
  islandZooAnimal: 'cat',
  darkMode: true,
  homePassword: '',
  setupFinished: true,
  setupHasCredentials: true,
  setupEmail: '',
  phonePosition: { x: 1, y: 1 },
  homeLayout: null,
  phoneAccount: {
    avatar: './img/app_details/default.png',
    name: 'Player',
    number: '1234567890',
    mail: 'player@example.com',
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
  };
}

let phoneUiConfig: PhoneUiConfig = cloneConfig(DEFAULT_PHONE_UI_CONFIG);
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

function normalizeIslandZooAnimal(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || value.trim() === '') return fallback;
  return value.trim().slice(0, 32);
}

function normalizeWallpaper(value: unknown, fallback: string) {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function normalizeDarkMode(value: unknown, fallback: boolean) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const lowered = value.toLowerCase();
    if (lowered === 'true' || lowered === '1') return true;
    if (lowered === 'false' || lowered === '0') return false;
  }
  return fallback;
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

function normalizePhoneAccount(value: unknown, fallback: PhoneUiConfig['phoneAccount']): PhoneUiConfig['phoneAccount'] {
  const record = asRecord(value);
  if (!record) return { ...fallback };

  const avatar =
    typeof record.avatar === 'string' && record.avatar.length > 0 ? record.avatar : fallback.avatar;
  const name = typeof record.name === 'string' && record.name.length > 0 ? record.name : fallback.name;
  const number =
    typeof record.number === 'string' && record.number.length > 0 ? record.number : fallback.number;
  const mail = typeof record.mail === 'string' && record.mail.length > 0 ? record.mail : fallback.mail;

  return { avatar, name, number, mail };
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
    phoneScale: normalizePhoneScale(record.phoneScale, base.phoneScale),
    phoneLang: normalizePhoneLang(record.phoneLang, base.phoneLang),
    timeDisplay: normalizeTimeDisplay(record.timeDisplay, base.timeDisplay),
    islandZoo: normalizeBoolean(record.islandZoo, base.islandZoo),
    islandZooAnimal: normalizeIslandZooAnimal(record.islandZooAnimal, base.islandZooAnimal),
    darkMode: normalizeDarkMode(record.darkMode, base.darkMode),
    homePassword: normalizeHomePassword(record.homePassword, base.homePassword),
    setupFinished: normalizeBoolean(record.setupFinished, base.setupFinished),
    setupHasCredentials: normalizeBoolean(record.setupHasCredentials, base.setupHasCredentials),
    setupEmail: normalizeSetupEmail(record.setupEmail, base.setupEmail),
    phonePosition: normalizePhonePosition(record.phonePosition, base.phonePosition),
    homeLayout: normalizeHomeLayout(record.homeLayout),
    phoneAccount: normalizePhoneAccount(record.phoneAccount, base.phoneAccount),
  };
}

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
  } catch { }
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
    islandZoo:
      patch.islandZoo !== undefined
        ? normalizeBoolean(patch.islandZoo, phoneUiConfig.islandZoo)
        : phoneUiConfig.islandZoo,
    islandZooAnimal:
      patch.islandZooAnimal !== undefined
        ? normalizeIslandZooAnimal(patch.islandZooAnimal, phoneUiConfig.islandZooAnimal)
        : phoneUiConfig.islandZooAnimal,
    wallpaperSrc:
      patch.wallpaperSrc !== undefined
        ? normalizeWallpaper(patch.wallpaperSrc, phoneUiConfig.wallpaperSrc)
        : phoneUiConfig.wallpaperSrc,
    darkMode:
      patch.darkMode !== undefined
        ? normalizeDarkMode(patch.darkMode, phoneUiConfig.darkMode)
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
  };

  phoneUiConfig = merged;
  emit();

  if (saveTimer) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(async () => {
    await fetchNui('phoneUi:updateConfig', merged, { ok: true } as { ok: boolean }).catch(() => {});
  }, 220);
}

export function usePhoneUiConfigStore() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => phoneUiConfig,
    () => phoneUiConfig
  );
}
