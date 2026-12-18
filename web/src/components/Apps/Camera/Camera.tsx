import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Box, Group, Stack, Text, UnstyledButton } from '@mantine/core';
import {
  canvasPhoto,
  recordCanvas,
  uploadMedia,
  useCameraFeed,
} from '../../../hooks/useCameraFeed';
import { useEscapeClose } from '../../../hooks/useEscapeClose';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { useLocales } from '../../../providers/LocaleProvider';
import { settings } from '../../../publicConfig';
import { setPhoneRotation, usePhoneRotation } from '../../../stores/phoneRotation';
import { fetchPhotosLibrary, usePhotosStore, type MediaType } from '../../../stores/photosStore';
import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';
import { notifyAction } from '../../../utils/notify';
import { Glass } from '../../Glass';
import { MediaPreview } from '../../MediaGrid/MediaGrid';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PillButton } from '../../PillButton/PillButton';
import { useAppActive, useAppStatusBar } from '../appActive';
import classes from './Camera.module.css';

type Mode = 'wide' | 'photo' | 'video';
const MODES: Mode[] = ['wide', 'photo', 'video'];
const ZOOMS = [0.5, 1, 2, 5];
// Shown on the game screen, outside the phone, while the camera is in front.
const { freeze, roll } = settings;
const KEYS: [string[], string][] = [
  [['Enter'], 'camera.key.shoot'],
  [['Num 8'], 'camera.key.flip'],
  [['W', 'A', 'S', 'D'], 'camera.key.move'],
];
if (freeze.Enabled) KEYS.push([[freeze.Key], 'camera.key.freeze']);
if (roll.Enabled) KEYS.push([[roll.LeftKey, roll.RightKey], 'camera.key.rotate']);

const RECORD_LIMIT_MS = 30_000;

/** Preview filters: CSS filters applied to the live picture and to what is saved. */
const presets = [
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

const FILTERS = settings.cameraFilters.length
  ? settings.cameraFilters.map(({ label }, index) => {
      const id = index === 0 ? 'natural' : label.toLowerCase();
      return { id, css: 'none', swatch: presets.find((f) => f.id === id)?.swatch ?? '#aaa', label };
    })
  : presets.map((f) => ({ ...f, label: '' }));

function openPhotosApp() {
  window.dispatchEvent(new CustomEvent('syphone:open-app', { detail: { appId: 'photos' } }));
}

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `00:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export default function Camera({
  onCapture,
  onCancel,
}: { onCapture?: (file: { src: string; type: MediaType }) => void; onCancel?: () => void } = {}) {
  const { t } = useLocales();
  const active = useAppActive();
  const rotation = usePhoneRotation();
  const { media } = usePhotosStore();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const filterDrag = useRef(0);
  const flashRef = useRef<HTMLDivElement>(null);
  const recorder = useRef<ReturnType<typeof recordCanvas> | null>(null);
  const [mode, setMode] = useState<Mode>('photo');
  const [zoom, setZoom] = useState(1);
  const [front, setFront] = useState(false);
  const [frozen, setFrozen] = useState(false);
  useNuiEvent('camera:unfreeze', () => setFrozen(false));
  const [filterId, setFilterId] = useState('natural');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [recordStart, setRecordStart] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const filter = FILTERS.find((f) => f.id === filterId) ?? FILTERS[0];

  useAppStatusBar('light');
  useEscapeClose(active && filtersOpen, () => setFiltersOpen(false));
  useCameraFeed(canvasRef, {
    front,
    zoom,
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
  useEffect(() => {
    if (active && settings.cameraFilters.length)
      void fetchNui('camera:control', { filter: FILTERS.indexOf(filter) + 1 }, {});
  }, [active, filter]);

  const save = useCallback(
    async (blob: Blob, kind: MediaType) => {
      if (import.meta.env.DEV && onCapture && isEnvBrowser())
        return onCapture({ src: URL.createObjectURL(blob), type: kind });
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
      if (saved?.ok) {
        void fetchPhotosLibrary();
        onCapture?.({ src: result.url, type: kind });
      }
    },
    [t, onCapture]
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

  // Camera shortcuts. Enter shoots, Numpad 8 flips, X freezes, Z / C turn the phone.
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.defaultPrevented) return;
      if (event.key === 'Enter' && event.target instanceof HTMLButtonElement) return;
      if (event.key === 'Enter') void shoot();
      else if (event.code === 'Numpad8' && !recorder.current) setFront((v) => !v);
      else if (freeze.Enabled && event.key.toUpperCase() === freeze.Key.toUpperCase())
        setFrozen((v) => !v);
      else if (
        roll.Enabled &&
        event.key.toUpperCase() === roll.LeftKey.toUpperCase() &&
        !recorder.current
      )
        setPhoneRotation(rotation - 90);
      else if (
        roll.Enabled &&
        event.key.toUpperCase() === roll.RightKey.toUpperCase() &&
        !recorder.current
      )
        setPhoneRotation(rotation + 90);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, rotation, shoot]);

  const recording = recordStart !== null;
  const latest = media[0];
  function changeMode(next: string) {
    if (busy || recording) return;
    if (next === 'wide') setPhoneRotation(rotation || 90);
    else if (mode === 'wide') setPhoneRotation(0);
    setMode(next as Mode);
  }

  return (
    <PhoneAppPage
      scrollable={false}
      inlinePadding={0}
      bottomInset={0}
      className={classes.root}
      data-video={mode === 'video' || undefined}
      data-recording={recording || undefined}
    >
      <Box className={classes.viewfinder}>
        <canvas
          ref={canvasRef}
          className={classes.feed}
          data-sideways={rotation % 180 !== 0 || undefined}
          style={{ '--feed-rotate': `${-rotation}deg` } as React.CSSProperties}
        />
        <Box ref={flashRef} className={classes.flashOverlay} aria-hidden />
      </Box>
      <Group className={classes.top} wrap="nowrap">
        {mode === 'video' && (
          <Glass className={classes.timer} data-on={recording || undefined}>
            {clock(recording ? now - recordStart : 0)}
          </Glass>
        )}
        {frozen && <Glass className={classes.frozen}>{t('camera.frozen')}</Glass>}
        <PillButton
          icon="solar:filters-outline"
          aria-label={t('camera.filters')}
          aria-expanded={filtersOpen}
          className={classes.filtersBtn}
          accent={filterId !== 'natural'}
          onClick={() => setFiltersOpen((v) => !v)}
        />
      </Group>
      <Stack className={classes.bottom} gap={0}>
        {filtersOpen && (
          <PhoneScrollArea
            w="100%"
            scrollbars="x"
            viewportProps={{
              onWheel: (e) => {
                e.currentTarget.scrollLeft += e.deltaY;
              },
              onPointerDown: (e) => {
                filterDrag.current = 0;
                if (e.pointerType === 'mouse' && e.button === 0)
                  (e.target as HTMLElement).setPointerCapture(e.pointerId);
              },
              onPointerMove: (e) => {
                if (e.pointerType === 'mouse' && e.buttons === 1) {
                  filterDrag.current += Math.abs(e.movementX);
                  e.currentTarget.scrollLeft -= e.movementX;
                }
              },
            }}
          >
            <Group
              wrap="nowrap"
              w="max-content"
              className={classes.filters}
              role="group"
              aria-label={t('camera.filters')}
            >
              {FILTERS.map((f) => (
                <UnstyledButton
                  key={f.id}
                  className={classes.filter}
                  aria-pressed={filterId === f.id}
                  onClick={(e) => {
                    if (!e.detail || filterDrag.current < 5) setFilterId(f.id);
                  }}
                >
                  <Box
                    className={classes.swatch}
                    style={{ backgroundColor: f.swatch, filter: f.css }}
                  />
                  <Text span inherit truncate maw="100%">
                    {f.label || t('camera.filter.' + f.id)}
                  </Text>
                </UnstyledButton>
              ))}
            </Group>
          </PhoneScrollArea>
        )}
        <OffsetSegmentedControl
          className={classes.zooms}
          aria-label={t('camera.zoom')}
          value={String(zoom)}
          onChange={(v) => setZoom(Number(v))}
          data={ZOOMS.map((z) => ({
            value: String(z),
            label: (z === 0.5 ? '.5' : String(z)) + (z === zoom ? '×' : ''),
          }))}
        />
        <Box className={classes.modes}>
          <OffsetSegmentedControl
            className={classes.track}
            style={{
              transform: 'translateX(' + (-100 * (MODES.indexOf(mode) + 0.5)) / MODES.length + '%)',
            }}
            aria-label={t('camera.mode')}
            disabled={recording || busy}
            value={mode}
            onChange={changeMode}
            data={MODES.map((value) => ({ value, label: t('camera.' + value) }))}
          />
        </Box>
        <Group className={classes.controls} wrap="nowrap">
          {onCancel ? (
            <PillButton
              icon="solar:close-circle-bold"
              aria-label={t('common.cancel')}
              disabled={busy || recording}
              onClick={onCancel}
            />
          ) : (
            <UnstyledButton
              className={classes.thumb}
              onClick={openPhotosApp}
              disabled={recording}
              aria-label={t('camera.openPhotos')}
            >
              <MediaPreview item={latest} />
            </UnstyledButton>
          )}
          <UnstyledButton
            className={classes.shutter}
            onClick={() => void shoot()}
            disabled={busy}
            aria-label={t(
              recording ? 'camera.stop' : mode === 'video' ? 'camera.record' : 'camera.takePhoto'
            )}
          >
            <Box component="span" className={classes.shutterCore} />
          </UnstyledButton>
          <PillButton
            icon="ion:camera-reverse-outline"
            className={classes.flip}
            disabled={recording || busy}
            onClick={() => setFront((v) => !v)}
            aria-label={t('camera.flip')}
            aria-pressed={front}
          />
        </Group>
      </Stack>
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
    </PhoneAppPage>
  );
}
