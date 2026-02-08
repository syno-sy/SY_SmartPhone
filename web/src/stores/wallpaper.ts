import { useSyncExternalStore } from 'react';
import { fetchNui } from '../utils/fetchNui';

const DEFAULT_WALLPAPER = './img/backgrounds/b1.png';

let wallpaperSrc = DEFAULT_WALLPAPER;
let hydrated = false;

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());


export async function hydrateWallpaperFromLua() {
  if (hydrated) return;
  hydrated = true;

  try {
    
    const res = await fetchNui<{ src?: string | null }>(
      'wallpaper:get',
      {},
      { src: DEFAULT_WALLPAPER } 
    );

    if (res?.src) {
      wallpaperSrc = res.src;
      emit();
    }
  } catch {
    
  }
}

export async function setWallpaper(src: string) {
  if (wallpaperSrc === src) return;

  wallpaperSrc = src;
  emit();

  try {
    await fetchNui('wallpaper:set', { src }, { ok: true } as any);
  } catch {
   
  }
}

export function getWallpaperSrc() {
  return wallpaperSrc;
}

export function useWallpaperStore() {
  const src = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => wallpaperSrc,
    () => wallpaperSrc
  );

  return { wallpaperSrc: src, setWallpaper };
}
