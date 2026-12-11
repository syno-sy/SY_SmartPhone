import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Icon } from '@iconify/react';
import { uploadMedia } from '../../../hooks/useCameraFeed';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import {
  getPhoneUiConfigSnapshot,
  updatePhoneUiConfig,
  usePhoneUiConfigStore,
} from '../../../stores/phoneUiConfig';
import { fetchPhotosLibrary } from '../../../stores/photosStore';
import { toggleTorch } from '../../../stores/torch';
import { elementToBlob } from '../../../utils/domImage';
import { fetchNui } from '../../../utils/fetchNui';
import { ShareContactDrawer } from '../../Apps/Settings/ShareContactDrawer';
import { PHONE_ROOT_ATTR } from '../phoneUnits';
import layout from '../PhoneLayout.module.css';
import classes from './SideButtons.module.css';

// codem: a press moves the volume 10 steps and shows the pill for 2 s.
const VOLUME_STEP = 10;
const VOLUME_SHOWN_MS = 2000;

let volumeShownAt = 0;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

function setVolume(value: number) {
  updatePhoneUiConfig({ volume: Math.max(0, Math.min(100, Math.round(value))) });
  volumeShownAt = Date.now();
  listeners.forEach((listener) => listener());
}

const SHOT_SHOWN_MS = 3500;
let shooting = false;

/** Draws the phone screen, uploads it like a camera photo and saves it to Photos. */
async function takeScreenshot(onPreview: (url: string) => void) {
  const screen = document.querySelector<HTMLElement>(
    `[${PHONE_ROOT_ATTR}] .${layout.phoneContainer}`
  );
  if (shooting || !screen) return;
  shooting = true;
  try {
    const blob = await elementToBlob(screen, (el) =>
      el.hasAttribute('data-screenshot-exclude')
    ).catch(() => null);
    if (blob) onPreview(URL.createObjectURL(blob));
    const result = blob
      ? await uploadMedia(blob, 'screenshot.webp', (size) =>
          fetchNui<unknown>('screenshot:uploadTarget', { size })
        ).catch(() => ({ error: 'uploadFailed' }))
      : { error: 'captureFailed' };
    const saved = await fetchNui<{ ok?: boolean }>('screenshot:result', result, { ok: false });
    if (saved?.ok) void fetchPhotosLibrary();
  } finally {
    shooting = false;
  }
}

// The runner inside the drawer provider does the press; the side button only calls it.
let runAction: (() => void) | null = null;

/** The Action, Volume Up and Volume Down buttons on the left edge of the frame (codem .device__side). */
export function SideButtons() {
  const { t } = useLocales();
  const step = (delta: number) => setVolume(getPhoneUiConfigSnapshot().volume + delta);
  return (
    <>
      <button
        type="button"
        className={`${classes.side} ${classes.action}`}
        aria-label={t('settings.actionButton')}
        onClick={() => runAction?.()}
      />
      <button
        type="button"
        className={`${classes.side} ${classes.volUp}`}
        aria-label={t('device.volumeUp')}
        onClick={() => step(VOLUME_STEP)}
      />
      <button
        type="button"
        className={`${classes.side} ${classes.volDown}`}
        aria-label={t('device.volumeDown')}
        onClick={() => step(-VOLUME_STEP)}
      />
    </>
  );
}

/** codem .volind: a frosted pill on the screen's left edge; drag it to set the volume. */
export function VolumeIndicator() {
  const { t } = useLocales();
  const { volume } = usePhoneUiConfigStore();
  const shownAt = useSyncExternalStore(subscribe, () => volumeShownAt);
  const track = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);

  // Each change (button or drag) keeps the pill up for another 2 s.
  useEffect(() => {
    if (!shownAt) return;
    setOn(true);
    const timer = window.setTimeout(() => setOn(false), VOLUME_SHOWN_MS);
    return () => window.clearTimeout(timer);
  }, [shownAt]);

  const seek = (clientY: number) => {
    const rect = track.current?.getBoundingClientRect();
    if (rect) setVolume(100 - ((clientY - rect.top) / rect.height) * 100);
  };

  return (
    <div
      ref={track}
      className={classes.volume}
      data-screenshot-exclude=""
      data-on={on || undefined}
      role="slider"
      aria-label={t('device.volume')}
      aria-valuenow={volume}
      aria-valuemin={0}
      aria-valuemax={100}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        seek(e.clientY);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && seek(e.clientY)}
    >
      <i style={{ height: `${volume}%` }} />
      <Icon
        icon="solar:volume-loud-bold"
        className={classes.top}
        data-dark={volume > 85 || undefined}
        aria-hidden="true"
      />
      <Icon
        icon="solar:volume-small-bold"
        className={classes.bottom}
        data-dark={volume > 8 || undefined}
        aria-hidden="true"
      />
    </div>
  );
}

/**
 * Runs the Action Button's mode (Settings > Action Button). Lives inside the drawer provider
 * so Fast Share can open its sheet; onOpenCamera opens the Camera app. Renders the screenshot preview.
 */
export function ActionButtonRunner({ onOpenCamera }: { onOpenCamera: () => void }) {
  const { t } = useLocales();
  const { openDrawer } = usePhoneDrawer();
  const [shot, setShot] = useState<string | null>(null);

  // codem .ss-preview: the shot sits in the corner for a moment; a tap opens Photos.
  useEffect(() => {
    if (!shot) return;
    const timer = window.setTimeout(() => setShot(null), SHOT_SHOWN_MS);
    return () => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(shot);
    };
  }, [shot]);

  useEffect(() => {
    runAction = () => {
      const { actionButton, quickControls } = getPhoneUiConfigSnapshot();
      switch (actionButton) {
        case 'silent':
          return updatePhoneUiConfig({ quickControls: { silentMode: !quickControls.silentMode } });
        case 'flightmode':
          return updatePhoneUiConfig({
            quickControls: { airplaneMode: !quickControls.airplaneMode },
          });
        case 'flashlight':
          return void toggleTorch();
        case 'camera':
          return onOpenCamera();
        case 'screenshot':
          return void takeScreenshot(setShot);
        case 'fastshare':
          return openDrawer({
            icon: <Icon icon="reicon:airdrop-filled" aria-hidden="true" />,
            title: t('settings.actionMode.fastshare'),
            description: t('settings.shareWithSDrop'),
            children: <ShareContactDrawer />,
          });
      }
    };
    return () => {
      runAction = null;
    };
  }, [onOpenCamera, openDrawer, t]);

  if (!shot) return null;
  return (
    <button
      type="button"
      className={classes.shot}
      data-screenshot-exclude=""
      aria-label={t('camera.openPhotos')}
      onClick={() => {
        setShot(null);
        window.dispatchEvent(new CustomEvent('syphone:open-app', { detail: { appId: 'photos' } }));
      }}
    >
      <img src={shot} alt="" />
    </button>
  );
}
