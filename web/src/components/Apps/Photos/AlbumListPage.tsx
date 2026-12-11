import { Fragment } from 'react';
import { Icon } from '@iconify/react';
import {
  Box,
  Divider,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import type { Album, MediaItem } from '../../../stores/photosStore';
import { MediaPreview } from '../../MediaGrid/MediaGrid';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { SettingsRow } from '../Settings/SettingsRow';
import { mediaTypes, type MediaCategory } from './photoLibrary';
import classes from './Photos.module.css';

export default function AlbumListPage({
  albums,
  media,
  onOpenAlbum,
  onOpenCategory,
  createFailed,
}: {
  albums: Album[];
  media: MediaItem[];
  onOpenAlbum: (album: Album) => void;
  onOpenCategory: (category: MediaCategory) => void;
  createFailed: boolean;
}) {
  const { t } = useLocales();
  const mediaById = new Map(media.map((item) => [item.id, item]));

  return (
    <>
      <Stack gap={2} className={classes.heading}>
        <Title order={1} className={classes.title}>
          {t('photos.collections')}
        </Title>
        <Text size="xs" c="dimmed">
          {t('photos.collectionsCount', { count: albums.length })}
        </Text>
      </Stack>
      {createFailed && (
        <Text c="red" size="sm" role="alert" mb="xs">
          {t('photos.actionFailed')}
        </Text>
      )}
      <PhoneScrollArea className={classes.scroll}>
        <Stack gap="lg" className={classes.dockClearance}>
          <Stack component="section" gap="xs">
            <Title order={2} className={classes.sectionTitle}>
              {t('photos.mediaTypes')}
            </Title>
            <Paper radius="card" px="sm" py={2}>
              {mediaTypes.map((category, index) => (
                <Fragment key={category.key}>
                  {index > 0 && <Divider />}
                  <SettingsRow
                    compact
                    icon={category.icon}
                    label={t('photos.' + category.key)}
                    onClick={() => onOpenCategory(category)}
                    right={
                      <Group gap={6} wrap="nowrap" c="dimmed">
                        <Text component="span" size="xs">
                          {media.filter(category.matches).length}
                        </Text>
                        <Icon icon="mdi:menu-right" aria-hidden />
                      </Group>
                    }
                  />
                </Fragment>
              ))}
            </Paper>
          </Stack>
          <Stack component="section" gap="xs">
            <Title order={2} className={classes.sectionTitle}>
              {t('photos.myCollections')}
            </Title>
            {albums.length === 0 ? (
              <Text className={classes.empty}>{t('photos.noCollections')}</Text>
            ) : (
              <SimpleGrid cols={2} spacing="xs" verticalSpacing="sm">
                {albums.map((album) => {
                  const coverId = album.photoIds.find((id) => mediaById.has(id));
                  return (
                    <UnstyledButton
                      key={album.id}
                      className={classes.album}
                      onClick={() => onOpenAlbum(album)}
                    >
                      <Box className={classes.cover}>
                        <MediaPreview item={coverId ? mediaById.get(coverId) : undefined} />
                      </Box>
                      <Text component="span" size="sm" fw={600} truncate display="block">
                        {album.name}
                      </Text>
                      <Text component="span" size="xs" c="dimmed" display="block">
                        {t('photos.itemCount', { count: album.photoIds.length })}
                      </Text>
                    </UnstyledButton>
                  );
                })}
              </SimpleGrid>
            )}
          </Stack>
        </Stack>
      </PhoneScrollArea>
    </>
  );
}
