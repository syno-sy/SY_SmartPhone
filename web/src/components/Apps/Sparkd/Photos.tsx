import { useState } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { GalleryPicker } from '../../GalleryPicker/GalleryPicker';
import type { PhotoInput } from './api';
import css from './Sparkd.module.css';

export const MAX_PHOTOS = 6;
export const MIN_PHOTOS = 2;

/** Six photo slots: the first is the main photo; an empty slot opens the gallery. */
export function PhotoSlots({
  photos,
  onChange,
}: {
  photos: PhotoInput[];
  onChange: (next: PhotoInput[]) => void;
}) {
  const { t } = useLocales();
  const [picking, setPicking] = useState(false);
  return (
    <>
      <div className={css.slots}>
        {Array.from({ length: MAX_PHOTOS }, (_, i) => {
          const photo = photos[i];
          if (!photo)
            return (
              <UnstyledButton
                key={i}
                className={css.slot}
                data-empty
                aria-label={t('sparkd.addPhotos')}
                onClick={() => setPicking(true)}
              >
                <Icon icon="lucide:plus" aria-hidden="true" />
              </UnstyledButton>
            );
          return (
            <div key={photo.src + i} className={css.slot}>
              <img src={photo.src} alt="" />
              {i === 0 && <span className={css.slotTag}>{t('sparkd.main')}</span>}
              <ActionIcon
                size="sm"
                radius="xl"
                variant="filled"
                className={css.slotRemove}
                aria-label={t('sparkd.removePhoto')}
                onClick={() => onChange(photos.filter((_, j) => j !== i))}
              >
                <Icon icon="lucide:x" aria-hidden="true" />
              </ActionIcon>
            </div>
          );
        })}
      </div>
      {picking && (
        <GalleryPicker
          imagesOnly
          libraryOnly
          max={MAX_PHOTOS - photos.length}
          exclude={photos.map((photo) => photo.src)}
          onClose={() => setPicking(false)}
          onAdd={(items) => {
            onChange(
              [...photos, ...items.map(({ id, src }) => ({ id, src }))].slice(0, MAX_PHOTOS)
            );
            setPicking(false);
          }}
        />
      )}
    </>
  );
}
