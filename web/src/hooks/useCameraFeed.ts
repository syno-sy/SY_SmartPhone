import { useEffect, useRef, type RefObject } from 'react';
import { fetchNui } from '../utils/fetchNui';
import { createGameCapture } from '../utils/gameCapture';

const maxSize = 25 * 1024 * 1024;
const FPS = 30;

export type CameraFeedOptions = {
  /** Selfie camera (client/apps/camera.lua). */
  front: boolean;
  /** CSS filter applied to the preview and to everything captured from it. */
  filter?: string;
  /** Phone rotation in degrees (0, 90, -90): the picture is drawn upright on screen. */
  rotation?: number;
  /** Output aspect (width / height) instead of the element's, e.g. 16 / 9 for a wide shot. */
  aspect?: number;
  /** Camera is shown; false closes the game camera. */
  active: boolean;
};

/**
 * The phone camera: opens the game camera (client/apps/camera.lua) and draws the game view into
 * `canvasRef` at 30 fps, cropped to the canvas' aspect. Photos and videos are taken from that
 * canvas, so they look exactly like the preview.
 */
export function useCameraFeed(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  options: CameraFeedOptions
) {
  const { front, filter = 'none', rotation = 0, aspect, active } = options;
  const settings = useRef({ filter, rotation, aspect });
  settings.current = { filter, rotation, aspect };

  useEffect(() => {
    if (!active) return;
    void fetchNui('camera:open', { front }, { ok: true });
    return () => void fetchNui('camera:close', {}, {});
    // front changes go through camera:control below, not a reopen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useEffect(() => {
    if (active) void fetchNui('camera:control', { front }, {});
  }, [active, front]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!active || !canvas || !ctx) return;

    let game: ReturnType<typeof createGameCapture> | null = null;
    try {
      game = createGameCapture(1920, 1080);
    } catch {
      return;
    }
    const source = game;
    let frame = 0;
    let last = 0;

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < 1000 / FPS - 2) return;
      last = now;

      const { filter, rotation, aspect } = settings.current;
      const box = canvas.parentElement;
      if (!box) return;
      // The phone is rotated on screen, so a sideways phone shows a landscape picture.
      const sideways = rotation % 180 !== 0;
      const boxAspect = sideways
        ? box.offsetHeight / Math.max(1, box.offsetWidth)
        : box.offsetWidth / Math.max(1, box.offsetHeight);
      const outAspect = aspect ?? boxAspect;
      const height = outAspect >= 1 ? 720 : 1280;
      const width = Math.round(height * outAspect);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      source.draw();
      const sw = source.canvas.width;
      const sh = source.canvas.height;
      const cropW = Math.min(sw, sh * outAspect);
      const cropH = cropW / outAspect;
      ctx.filter = filter;
      ctx.drawImage(
        source.canvas,
        (sw - cropW) / 2,
        (sh - cropH) / 2,
        cropW,
        cropH,
        0,
        0,
        width,
        height
      );
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      source.dispose();
    };
  }, [active, canvasRef]);
}

/** The canvas as a WebP photo. */
export function canvasPhoto(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob?.type === 'image/webp' ? resolve(blob) : reject(new Error('WebP capture failed')),
      'image/webp',
      0.95
    );
  });
}

/** Records the canvas as WebM until `stop` is called. */
export function recordCanvas(canvas: HTMLCanvasElement) {
  const stream = canvas.captureStream(FPS);
  const mimeType = ['video/webm;codecs=vp8', 'video/webm'].find((type) =>
    MediaRecorder.isTypeSupported(type)
  );
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000 });
  const chunks: Blob[] = [];
  const done = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = ({ data }) => {
      if (data.size) chunks.push(data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      resolve(new Blob(chunks, { type: 'video/webm' }));
    };
    recorder.onerror = () => reject(new Error('Video recording failed'));
  });
  recorder.start(1000);
  return {
    stop: () => {
      if (recorder.state === 'recording') recorder.stop();
      return done;
    },
  };
}

/** Uploads a capture to the URL that getTarget's NUI callback returns (camera and screenshots). */
export async function uploadMedia(
  media: Blob,
  fileName: string,
  getTarget: (size: number) => Promise<unknown>,
  signal?: AbortSignal
): Promise<{ url: string } | { error: string }> {
  if (media.size > maxSize) return { error: 'tooLarge' };
  if (media.size === 0) return { error: 'captureFailed' };
  const target = await getTarget(media.size);
  signal?.throwIfAborted();

  if (typeof target !== 'object' || target === null) return { error: 'uploadFailed' };
  if ('error' in target && target.error === 'notConfigured') return { error: 'notConfigured' };
  if (!('uploadUrl' in target) || typeof target.uploadUrl !== 'string')
    return { error: 'uploadFailed' };

  const form = new FormData();
  form.append('file', media, fileName);
  const response = await fetch(target.uploadUrl, { method: 'POST', body: form, signal });
  if (!response.ok) return { error: 'uploadFailed' };

  const result: unknown = await response.json();
  if (typeof result !== 'object' || result === null || !('data' in result))
    return { error: 'uploadFailed' };
  const { data } = result;
  if (typeof data !== 'object' || data === null) return { error: 'uploadFailed' };
  if ('originalUrl' in data && typeof data.originalUrl === 'string')
    return { url: data.originalUrl };
  if ('url' in data && typeof data.url === 'string') return { url: data.url };
  return { error: 'uploadFailed' };
}
