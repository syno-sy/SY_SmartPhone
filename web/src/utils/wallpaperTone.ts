import type { StatusBarStyle } from '../stores/statusBar';

export type WallpaperTone = { top: StatusBarStyle; bottom: StatusBarStyle };

const FALLBACK: WallpaperTone = { top: 'light', bottom: 'light' };
// Above this average luminance (0–1) white icons get hard to read, so use black ones.
const BRIGHT = 0.62;

const toneOf = (data: Uint8ClampedArray): StatusBarStyle => {
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    sum += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
  }
  return sum / (data.length / 4) > BRIGHT ? 'dark' : 'light';
};

/**
 * How bright the wallpaper is behind the status bar (top) and the home bar (bottom).
 * Falls back to white icons when the image cannot be read (load error, no CORS).
 */
export function measureWallpaper(src: string): Promise<WallpaperTone> {
  return new Promise((resolve) => {
    if (!src) return resolve(FALLBACK);
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onerror = () => resolve(FALLBACK);
    image.onload = () => {
      try {
        // A small copy is enough for an average; the phone screen is about 1:2.
        const width = 24;
        const height = 52;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) return resolve(FALLBACK);
        // Same crop as `background-size: cover` centred.
        const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
        const drawW = image.naturalWidth * scale;
        const drawH = image.naturalHeight * scale;
        context.drawImage(image, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
        resolve({
          top: toneOf(context.getImageData(0, 0, width, 4).data),
          bottom: toneOf(context.getImageData(0, height - 3, width, 3).data),
        });
      } catch {
        resolve(FALLBACK);
      }
    };
    image.src = src;
  });
}
