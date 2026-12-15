import { useEffect } from 'react';
import { Icon } from '@iconify/react';
import { usePhoneTime } from '../../../../../hooks/usePhoneTime';
import { useLocales } from '../../../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../../../providers/PhoneDrawerProvider';
import { fetchPhotosLibrary, usePhotosStore } from '../../../../../stores/photosStore';
import { useWallpaperStore } from '../../../../../stores/wallpaper';
import { MediaGrid } from '../../../../MediaGrid/MediaGrid';
import { SettingsPage, SettingsSection } from '../../SettingsList';
import { WallpaperData } from './WallpaperData';
import classes from '../../Settings.module.css';

/** The Photos source: the gallery's images in a sheet; a tap sets the wallpaper. */
function GalleryPicker({ onPick }: { onPick: (src: string) => void }) {
  const { t } = useLocales();
  const { media } = usePhotosStore();
  useEffect(() => {
    void fetchPhotosLibrary();
  }, []);
  const images = media.filter((item) => item.type === 'image');
  return images.length ? (
    <MediaGrid items={images} onPick={(item) => onPick(item.src)} />
  ) : (
    <p className={classes.note}>{t('settings.noPhotos')}</p>
  );
}

const SOURCES = [
  { id: 'photos', labelKey: 'settings.wpPhotos', icon: 'solar:gallery-bold', color: '#ff9f43' },
  {
    id: 'emoji',
    labelKey: 'settings.wpEmoji',
    icon: 'solar:emoji-funny-circle-bold',
    color: '#ffcc00',
  },
  { id: 'color', labelKey: 'settings.wpColor', icon: 'solar:pallete-2-bold', color: '#ff5cf0' },
  { id: 'ai', labelKey: 'settings.wpAi', icon: 'solar:magic-stick-3-bold', color: '#0a84ff' },
] as const;

/** Wallpaper settings show previews, image sources, and built-in wallpapers. */
function Wallpaper({ onBack }: { onBack: () => void }) {
  const { t } = useLocales();
  const { hour12, timeLabel, dateLabel } = usePhoneTime();
  const { wallpaperSrc, setWallpaper } = useWallpaperStore();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const current = WallpaperData.find((w) => w.src === wallpaperSrc);

  const openGallery = () =>
    openDrawer({
      icon: <Icon icon="solar:gallery-bold" aria-hidden="true" />,
      title: t('settings.wpPhotos'),
      description: t('settings.wpPhotosHint'),
      children: (
        <GalleryPicker
          onPick={(src) => {
            void setWallpaper(src);
            closeDrawer();
          }}
        />
      ),
    });

  const shot = (home: boolean) => (
    <span className={classes.wpShot} style={{ backgroundImage: `url(${wallpaperSrc})` }}>
      {home ? (
        <span className={classes.wpHome}>
          {Array.from({ length: 12 }, (_, i) => (
            <i key={i} />
          ))}
        </span>
      ) : (
        <>
          <small>{dateLabel}</small>
          <b>
            <span className={hour12 ? classes.shortClock : undefined}>{timeLabel}</span>
          </b>
        </>
      )}
    </span>
  );

  return (
    <SettingsPage title={t('settings.wallpaper')} onBack={onBack}>
      <section className={`${classes.card} ${classes.wpCurrent}`}>
        <div className={classes.wpShots}>
          {shot(false)}
          {shot(true)}
        </div>
        <small className={classes.dim}>{t('settings.currentWallpaper')}</small>
        <b>
          {current ? t('settings.wallpaperNumber', { number: current.id }) : t('settings.wpPhotos')}
        </b>
      </section>

      <SettingsSection label={t('settings.sources')}>
        <div className={classes.langGrid}>
          {SOURCES.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`${classes.lang} ${classes.wpSource}`}
              disabled={s.id !== 'photos'}
              onClick={openGallery}
            >
              <span className={classes.glyph} style={{ background: s.color }}>
                <Icon icon={s.icon} aria-hidden="true" />
              </span>
              <span className={classes.rowLabel}>
                <span>{t(s.labelKey)}</span>
                <small>
                  {t(s.id === 'photos' ? 'settings.wpPhotosHint' : 'settings.notAvailable')}
                </small>
              </span>
            </button>
          ))}
        </div>
      </SettingsSection>

      <SettingsSection label={t('settings.wallpapers')} aside={WallpaperData.length}>
        <div className={classes.wpGrid}>
          {WallpaperData.map((w) => (
            <button
              key={w.id}
              type="button"
              className={classes.wpTile}
              data-on={w.src === wallpaperSrc || undefined}
              style={{ backgroundImage: `url(${w.src})` }}
              onClick={() => void setWallpaper(w.src)}
              aria-label={t('settings.wallpaperNumber', { number: w.id })}
            >
              <b>
                <span className={hour12 ? classes.shortClock : undefined}>{timeLabel}</span>
              </b>
            </button>
          ))}
        </div>
      </SettingsSection>
    </SettingsPage>
  );
}

export default Wallpaper;
