import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  Button,
  Group,
  Stack,
  Text,
  Textarea,
  ThemeIcon,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { fetchPhotosLibrary, usePhotosStore } from '../../../stores/photosStore';
import { phoneLength as u } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import { GalleryPicker, type PickerItem } from '../../GalleryPicker/GalleryPicker';
import { MediaPreview } from '../../MediaGrid/MediaGrid';
import { PillSwitch } from '../../Switch/PillSwitch';
import MessageAvatar from '../Message/MessageAvatar';
import { framez, mockPosts, type Person } from './api';
import classes from './Framez.module.css';

export function useCaptures(video = false) {
  useEffect(() => {
    void fetchPhotosLibrary().catch(() => {});
  }, []);
  return usePhotosStore().media.filter(
    (item) => item.source === 'camera' && (video || item.type === 'image')
  );
}

function CapturePicker({ pick, close }: { pick: (item: PickerItem) => void; close: () => void }) {
  const images = useCaptures(true);
  return (
    <GalleryPicker immediate library={images} onAdd={([item]) => pick(item)} onClose={close} />
  );
}
export default function NewPost({
  onShared,
  me,
  story = false,
}: {
  onShared: () => void;
  me?: Person;
  story?: boolean;
}) {
  const { t } = useLocales();
  const [selected, select] = useState<PickerItem>();
  const [picker, setPicker] = useState(false);
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');
  async function share() {
    if (!selected || sharing || !me) return;
    setSharing(true);
    setError('');
    const result = await framez(
      story ? 'story' : 'createPost',
      { photoId: Number(selected.id), caption, shareLocation: !story && location },
      { ok: true }
    );
    setSharing(false);
    if (!result.ok) return setError(t(result.error ?? 'framez.errors.failed'));
    if (import.meta.env.DEV && !story) {
      mockPosts.unshift({
        id: Date.now(),
        profileId: me.id,
        username: me.username,
        avatar: me.avatar,
        badge: me.badge,
        image: selected.src,
        kind: selected.type,
        caption,
        street: location ? 'Vespucci Boulevard' : undefined,
        date: Math.floor(Date.now() / 1000),
        likes: 0,
        comments: 0,
        liked: false,
        mine: true,
      });
    }
    select(undefined);
    setCaption('');
    setLocation(false);
    notifyAction('framez', t('apps.framez'), t('framez.shared'));
    onShared();
  }
  const submit = (
    <Button
      className={classes.share}
      radius="xl"
      h={u(40)}
      px={u(21)}
      fz={u(14)}
      disabled={!selected || !me || sharing}
      loading={sharing}
      onClick={share}
    >
      {t('framez.share')}
    </Button>
  );
  return (
    <Stack gap={u(12)} px={story ? 0 : u(10)} pt={story ? 0 : u(6)} pb={u(16)}>
      {!story && (
        <Group justify="space-between" px={u(9)} mb={u(6)}>
          <Title order={1} fz={u(28)}>
            {t('framez.newPost')}
          </Title>
          {submit}
        </Group>
      )}
      <UnstyledButton
        className={classes.pickMedia}
        disabled={sharing}
        aria-label={t('framez.chooseMedia')}
        onClick={() => setPicker(true)}
      >
        {selected ? (
          <MediaPreview item={selected} />
        ) : (
          <Stack align="center" gap={u(18)}>
            <ThemeIcon size={u(76)} radius={u(24)} bg="var(--fz-ink)" c="var(--fz-bg)">
              <Icon icon="solar:camera-bold" fontSize={u(32)} />
            </ThemeIcon>
            <Text fw={650} fz={u(16)}>
              {t('framez.chooseMedia')}
            </Text>
          </Stack>
        )}
      </UnstyledButton>
      <Stack gap={u(6)} px={u(16)} py={u(14)} className={classes.composeCard}>
        <Group wrap="nowrap" gap={u(10)}>
          {me && <MessageAvatar size={32} name={me.username} src={me.avatar} />}
          <Text truncate fw={650} fz={u(14)}>
            {me?.username}
          </Text>
          <Text ml="auto" c="var(--fz-muted)" fz={u(12)}>
            {caption.length}/500
          </Text>
        </Group>
        <Textarea
          variant="unstyled"
          rows={3}
          disabled={sharing}
          maxLength={500}
          value={caption}
          placeholder={t('framez.caption')}
          aria-label={t('framez.caption')}
          onChange={(e) => setCaption(e.currentTarget.value)}
        />
      </Stack>
      {story ? (
        submit
      ) : (
        <Group wrap="nowrap" gap={u(12)} p={u(13)} className={classes.composeCard}>
          <ThemeIcon bg="var(--fz-tile)" c="var(--fz-muted)" size={u(40)} radius={u(13)}>
            <Icon icon="solar:map-point-bold" fontSize={u(20)} />
          </ThemeIcon>
          <Stack flex={1} gap={0}>
            <Text fw={600} fz={u(15)}>
              {t('framez.location')}
            </Text>
            <Text c="var(--fz-muted)" fz={u(12)}>
              {t('framez.streetHint')}
            </Text>
          </Stack>
          <PillSwitch
            size="xs"
            checked={location}
            disabled={sharing}
            aria-label={t('framez.location')}
            showIndicators={false}
            onChange={(e) => setLocation(e.currentTarget.checked)}
          />
        </Group>
      )}
      {error && (
        <Text role="alert" c="red" ta="center" fz={u(14)}>
          {error}
        </Text>
      )}
      {picker && <CapturePicker pick={select} close={() => setPicker(false)} />}
    </Stack>
  );
}
