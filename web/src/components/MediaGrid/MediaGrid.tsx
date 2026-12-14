import { Icon } from '@iconify/react';
import { Box, SimpleGrid, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../providers/LocaleProvider';
import { lpx } from '../../theme/theme';
import { ensureSecureUrl } from '../../utils/cdn';
import classes from './MediaGrid.module.css';

type Preview = { src: string; type: 'image' | 'video'; favourite?: boolean };

export function MediaPreview({ item }: { item?: Preview }) {
  const src = item && ensureSecureUrl(item.src);

  return (
    <Box className={classes.preview} data-empty={!src || undefined} aria-hidden>
      {!item || !src ? (
        <Icon icon="solar:gallery-bold" className={classes.placeholder} />
      ) : item.type === 'video' ? (
        <>
          <video src={src} muted playsInline preload="metadata" />
          <Icon icon="solar:play-bold" className={classes.videoBadge} />
        </>
      ) : (
        <img src={src} alt="" loading="lazy" decoding="async" draggable={false} />
      )}
    </Box>
  );
}

export function MediaGrid<T extends Preview & { id: string }>({
  items,
  onPick,
  selectedIds,
  className,
}: {
  items: T[];
  onPick: (item: T) => void;
  className?: string;
  selectedIds?: ReadonlySet<string>;
}) {
  const { t } = useLocales();

  return (
    <SimpleGrid className={className} cols={3} spacing={lpx(2)}>
      {items.map((item, index) => {
        const selected = selectedIds?.has(item.id);
        return (
          <UnstyledButton
            key={item.id}
            className={classes.tile}
            aria-label={t(
              item.type === 'video' ? 'photos.videoThumbnail' : 'photos.imageThumbnail',
              {
                number: index + 1,
              }
            )}
            aria-pressed={selected}
            onClick={() => onPick(item)}
          >
            <MediaPreview item={item} />
            {item.favourite && <Icon icon="solar:heart-bold" className={classes.favourite} />}
            {selectedIds && (
              <span className={classes.check} aria-hidden>
                {selected && <Icon icon="solar:check-read-linear" />}
              </span>
            )}
          </UnstyledButton>
        );
      })}
    </SimpleGrid>
  );
}
