import { updatePhoneUiConfig, usePhoneUiConfigStore } from './phoneUiConfig';

export async function setWallpaper(src: string) {
  updatePhoneUiConfig({ wallpaperSrc: src });
}

export function useWallpaperStore() {
  const { wallpaperSrc } = usePhoneUiConfigStore();

  return { wallpaperSrc, setWallpaper };
}
