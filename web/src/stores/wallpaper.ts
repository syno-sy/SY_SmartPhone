import {
  getPhoneUiConfigSnapshot,
  hydratePhoneUiConfigFromLua,
  updatePhoneUiConfig,
  usePhoneUiConfigStore,
} from './phoneUiConfig';

export async function hydrateWallpaperFromLua() {
  await hydratePhoneUiConfigFromLua();
}

export async function setWallpaper(src: string) {
  updatePhoneUiConfig({ wallpaperSrc: src });
}

export function getWallpaperSrc() {
  return getPhoneUiConfigSnapshot().wallpaperSrc;
}

export function useWallpaperStore() {
  const { wallpaperSrc } = usePhoneUiConfigStore();

  return { wallpaperSrc, setWallpaper };
}
