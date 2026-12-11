import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { createPortal } from 'react-dom';
import { UnstyledButton } from '@mantine/core';
import {
  canvasPhoto,
  recordCanvas,
  uploadMedia,
  useCameraFeed,
} from '../../../hooks/useCameraFeed';
import { useLocales } from '../../../providers/LocaleProvider';
import { setPhoneRotation, usePhoneRotation } from '../../../stores/phoneRotation';
import { fetchPhotosLibrary, usePhotosStore, type MediaType } from '../../../stores/photosStore';
import { fetchNui } from '../../../utils/fetchNui';
import { notifyAction } from '../../../utils/notify';
import { MediaPreview } from '../../MediaGrid/MediaGrid';
import { useAppActive, useAppStatusBar } from '../appActive';
import classes from './Camera.module.css';

type Mode = 'wide' | 'photo' | 'video';
const MODES: Mode[] = ['wide', 'photo', 'video'];
const ZOOMS = [0.5, 1, 2, 5];
// Shown on the game screen, outside the phone, while the camera is in front.
const KEYS: [string[], string][] = [
  [['Enter'], 'camera.key.shoot'],
  [['Num 8'], 'camera.key.flip'],
  [['W', 'A', 'S', 'D'], 'camera.key.move'],
  [['X'], 'camera.key.freeze'],
  [['Z', 'C'], 'camera.key.rotate'],
];

const RECORD_LIMIT_MS = 30_000;

/** Preview filters: CSS filters applied to the live picture and to what is saved. */
const FILTERS = [
  { id: 'natural', css: 'none', swatch: '#d9d9d9' },
  { id: 'vivid', css: 'saturate(1.6) contrast(1.05)', swatch: '#ff9f0a' },
  { id: 'warm', css: 'sepia(0.35) saturate(1.3) hue-rotate(-8deg)', swatch: '#e8a66b' },
  { id: 'cool', css: 'saturate(1.1) hue-rotate(18deg) brightness(1.03)', swatch: '#64b5f6' },
  { id: 'vintage', css: 'sepia(0.55) contrast(1.1) brightness(0.95)', swatch: '#b08850' },
  { id: 'light', css: 'brightness(1.18) contrast(0.92)', swatch: '#fff4dc' },
  { id: 'mono', css: 'grayscale(1)', swatch: '#8e8e93' },
  { id: 'noir', css: 'grayscale(1) contrast(1.45) brightness(0.9)', swatch: '#1c1c1e' },
  {
    id: 'night',
    css: 'brightness(0.85) contrast(1.2) saturate(0.7) hue-rotate(200deg)',
    swatch: '#1e3a6e',
  },
];

function openPhotosApp() {
  window.dispatchEvent(new CustomEvent('syphone:open-app', { detail: { appId: 'photos' } }));
}

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `00:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export default function Camera() {
  const { t } = useLocales();
  const active = useAppActive();
  const rotation = usePhoneRotation();
  const { media } = usePhotosStore();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const recorder = useRef<ReturnType<typeof recordCanvas> | null>(null);
  const [mode, setMode] = useState<Mode>('photo');
  const [zoom, setZoom] = useState(1);
  const [front, setFront] = useState(false);
  const [frozen, setFrozen] = useState(false);
  const [filterId, setFilterId] = useState('natural');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [recordStart, setRecordStart] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const filter = FILTERS.find((f) => f.id === filterId) ?? FILTERS[0];

  useAppStatusBar('light');
  useCameraFeed(canvasRef, {
    front,
    filter: filter.css,
    rotation,
    aspect: mode === 'wide' ? 16 / 9 : undefined,
    active,
  });

  useEffect(() => {
    if (!media.length) void fetchPhotosLibrary();
    return () => setPhoneRotation(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (active) void fetchNui('camera:control', { zoom }, {});
  }, [active, zoom]);

  useEffect(() => {
    if (active) void fetchNui('camera:control', { frozen }, {});
  }, [active, frozen]);

  const save = useCallback(
    async (blob: Blob, kind: MediaType) => {
      const label = t(kind === 'video' ? 'camera.video' : 'camera.photo');
      notifyAction('camera', t('camera.title'), t('camera.uploadingKind', { kind: label }));
      const result = await uploadMedia(
        blob,
        kind === 'video' ? 'capture.webm' : 'capture.webp',
        (size) => fetchNui<unknown>('camera:uploadTarget', { kind, size }, {})
      ).catch(() => ({ error: 'uploadFailed' }));
      if ('error' in result) {
        notifyAction('camera', t('camera.title'), t(`camera.${result.error}`));
        return;
      }
      const saved = await fetchNui<{ ok?: boolean }>(
        'camera:save',
        { url: result.url, kind },
        { ok: true }
      );
      notifyAction(
        'camera',
        t('camera.title'),
        saved?.ok ? t('camera.savedKind', { kind: label }) : t('camera.saveFailed')
      );
      if (saved?.ok) void fetchPhotosLibrary();
    },
    [t]
  );

  const stopRecording = useCallback(async () => {
    const current = recorder.current;
    if (!current) return;
    recorder.current = null;
    setRecordStart(null);
    setBusy(true);
    try {
      await save(await current.stop(), 'video');
    } catch {
      notifyAction('camera', t('camera.title'), t('camera.captureFailed'));
    } finally {
      setBusy(false);
    }
  }, [save, t]);

  const shoot = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || busy) return;
    if (mode === 'video') {
      if (recorder.current) return void stopRecording();
      try {
        recorder.current = recordCanvas(canvas);
        setRecordStart(Date.now());
        setNow(Date.now());
      } catch {
        notifyAction('camera', t('camera.title'), t('camera.captureFailed'));
      }
      return;
    }

    flashRef.current?.classList.remove(classes.flashActive);
    void flashRef.current?.offsetWidth;
    flashRef.current?.classList.add(classes.flashActive);
    setBusy(true);
    try {
      await save(await canvasPhoto(canvas), 'image');
    } catch {
      notifyAction('camera', t('camera.title'), t('camera.captureFailed'));
    } finally {
      setBusy(false);
    }
  }, [busy, mode, save, stopRecording, t]);

  // Recording clock, and the stop at the limit.
  useEffect(() => {
    if (recordStart === null) return;
    const id = window.setInterval(() => {
      setNow(Date.now());
      if (Date.now() - recordStart >= RECORD_LIMIT_MS) void stopRecording();
    }, 250);
    return () => window.clearInterval(id);
  }, [recordStart, stopRecording]);

  // Leaving the app mid-recording drops the clip.
  useEffect(() => () => void recorder.current?.stop(), []);

  // codem's camera keys: Enter shoots, Numpad 8 flips, X freezes, Z / C turn the phone.
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.key === 'Enter') void shoot();
      else if (event.code === 'Numpad8') setFront((v) => !v);
      else if (event.code === 'KeyX') setFrozen((v) => !v);
      else if (event.code === 'KeyZ') setPhoneRotation(rotation - 90);
      else if (event.code === 'KeyC') setPhoneRotation(rotation + 90);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, rotation, shoot]);

  const recording = recordStart !== null;
  const latest = media[0];

  return (
    <div
      className={classes.root}
      data-video={mode === 'video' || undefined}
      data-recording={recording || undefined}
    >
      <div className={classes.viewfinder}>
        <canvas
          ref={canvasRef}
          className={classes.feed}
          data-sideways={rotation % 180 !== 0 || undefined}
          style={{ '--feed-rotate': `${-rotation}deg` } as React.CSSProperties}
        />
        <div ref={flashRef} className={classes.flashOverlay} aria-hidden />
      </div>

      <div className={classes.top}>
        {mode === 'video' && (
          <span className={classes.timer} data-on={recording || undefined}>
            {clock(recording ? now - recordStart : 0)}
          </span>
        )}
        {frozen && <span className={classes.frozen}>{t('camera.frozen')}</span>}
        <UnstyledButton
          className={classes.filtersBtn}
          data-on={filtersOpen || filterId !== 'natural' || undefined}
          aria-label={t('camera.filters')}
          aria-pressed={filtersOpen}
          onClick={() => setFiltersOpen((v) => !v)}
        >
          <Icon icon="mingcute:color-filter-fill" />
        </UnstyledButton>
      </div>

      <div className={classes.bottom}>
        {filtersOpen && (
          <div className={classes.filters} role="radiogroup" aria-label={t('camera.filters')}>
            {FILTERS.map((f) => (
              <UnstyledButton
                key={f.id}
                className={classes.filter}
                role="radio"
                aria-checked={filterId === f.id}
                data-active={filterId === f.id || undefined}
                onClick={() => setFilterId(f.id)}
              >
                <span className={classes.swatch} style={{ background: f.swatch, filter: f.css }} />
                {t(`camera.filter.${f.id}`)}
              </UnstyledButton>
            ))}
          </div>
        )}

        <div className={classes.zooms} role="radiogroup" aria-label={t('camera.zoom')}>
          {ZOOMS.map((z) => (
            <UnstyledButton
              key={z}
              className={classes.zoom}
              role="radio"
              aria-checked={zoom === z}
              data-active={zoom === z || undefined}
              onClick={() => setZoom(z)}
            >
              {zoom === z ? `${z === 0.5 ? '.5' : z}×` : z === 0.5 ? '.5' : z}
            </UnstyledButton>
          ))}
        </div>

        <div className={classes.modes} role="radiogroup" aria-label={t('camera.mode')}>
          <div
            className={classes.modesTrack}
            style={{ transform: `translateX(calc(${-MODES.indexOf(mode) * 90} * var(--u)))` }}
          >
            {MODES.map((value) => (
              <UnstyledButton
                key={value}
                className={classes.mode}
                role="radio"
                aria-checked={mode === value}
                data-active={mode === value || undefined}
                disabled={recording || busy}
                onClick={() => setMode(value)}
              >
                {t(`camera.${value}`)}
              </UnstyledButton>
            ))}
          </div>
        </div>

        <div className={classes.controls}>
          <UnstyledButton
            className={classes.thumb}
            onClick={openPhotosApp}
            disabled={recording}
            aria-label={t('camera.openPhotos')}
          >
            {latest && <MediaPreview item={latest} />}
          </UnstyledButton>
          <UnstyledButton
            className={classes.shutter}
            onClick={() => void shoot()}
            disabled={busy}
            aria-label={t(
              recording ? 'camera.stop' : mode === 'video' ? 'camera.record' : 'camera.takePhoto'
            )}
          >
            <span className={classes.shutterCore} />
          </UnstyledButton>
          <UnstyledButton
            className={classes.flip}
            onClick={() => setFront((value) => !value)}
            aria-label={t('camera.flip')}
            aria-pressed={front}
          >
            <Icon icon="ion:camera-reverse-outline" />
          </UnstyledButton>
        </div>
      </div>
      {active &&
        createPortal(
          <ul className={classes.keys} aria-label={t('camera.keys')}>
            {KEYS.map(([caps, label]) => (
              <li key={label}>
                <span>
                  {caps.map((cap) => (
                    <kbd key={cap}>{cap}</kbd>
                  ))}
                </span>
                {t(label)}
              </li>
            ))}
          </ul>,
          document.body
        )}
    </div>
  );
}
