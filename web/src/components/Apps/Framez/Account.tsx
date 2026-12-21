import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Button,
  Group,
  Image,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  ThemeIcon,
  UnstyledButton,
} from '@mantine/core';
import { usePhoneClipboard } from '../../../hooks/usePhoneClipboard';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { addMediaByUrl } from '../../../stores/photosStore';
import { phoneLength as u } from '../../../theme/theme';
import { GalleryPicker } from '../../GalleryPicker/GalleryPicker';
import { Glass, GlassDialog } from '../../Glass';
import { PillSwitch } from '../../Switch/PillSwitch';
import MessageAvatar from '../Message/MessageAvatar';
import {
  framez,
  samplePeople,
  selectPreview,
  type Identity,
  type Person,
  type Profile,
} from './api';
import { useCaptures } from './NewPost';
import { colors, Row } from './People';
import classes from './Framez.module.css';

export const accountSheet = { content: { background: 'var(--fz-sheet)', color: 'var(--fz-ink)' } };
type Props = { profile: Profile; refresh: () => void; logout: () => void; requests: () => void };
export function AccountSheet({
  profile,
  refresh,
  logout,
  requests,
  initial = 'menu',
}: Props & { initial?: 'menu' | 'edit' | 'accounts' }) {
  const { t } = useLocales();
  const { closeDrawer } = usePhoneDrawer();
  const [page, setPage] = useState<'menu' | 'edit' | 'accounts' | 'verify'>(initial);
  const [people, setPeople] = useState<Person[]>([]);
  const [badge, setBadge] = useState<NonNullable<Identity['badge']>>(profile.badge || 'public');
  const [photo, setPhoto] = useState('');
  const [picker, setPicker] = useState(false);
  const [username, setUsername] = useState(profile.username);
  const [displayName, setDisplay] = useState(profile.displayName ?? '');
  const [bio, setBio] = useState(profile.bio);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const images = useCaptures();
  const avatar = images.find((item) => item.id === photo)?.src ?? profile.avatar;
  useEffect(() => {
    if (page !== 'accounts') return;
    void framez<{ people: Person[] }>(
      'accounts',
      {},
      { ok: true, people: samplePeople.filter((p) => p.id <= 3 || p.id === 6) }
    ).then((r) => {
      if (r.ok) setPeople(r.people ?? []);
      else setError(t('framez.errors.failed'));
    });
  }, [page, t]);
  async function save(name: string, data: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    const r = await framez(name, data, { ok: true });
    setBusy(false);
    if (!r.ok) return setError(t(r.error ?? 'framez.errors.failed'));
    if (import.meta.env.DEV) {
      if (name === 'switch') selectPreview(Number(data.id ?? 3));
      else Object.assign(samplePeople.find((p) => p.id === profile.id) ?? {}, data, { avatar });
    }
    closeDrawer();
    refresh();
  }
  return (
    <Stack gap={u(page === 'menu' ? 10 : 16)} pb={u(8)} className={classes.account}>
      {page === 'menu' && (
        <>
          <Group gap={u(12)} wrap="nowrap" px={u(4)} py={u(6)} className={classes.identity}>
            <MessageAvatar name={profile.username} src={profile.avatar} size={52} />
            <Stack gap={0} miw={0}>
              <Text truncate fz={u(19)} fw={650}>
                {profile.displayName || profile.username}
              </Text>
              <Text truncate fz={u(14)} c="var(--fz-muted)">
                @{profile.username}
              </Text>
            </Stack>
          </Group>
          <Stack gap={0} className={classes.card}>
            <Group className={classes.menuRow} wrap="nowrap">
              <ThemeIcon size={u(38)} radius={u(13)} bg="var(--fz-tile)" c="var(--fz-ink)">
                <Icon icon="solar:lock-bold" />
              </ThemeIcon>
              <Stack flex={1} gap={0}>
                <Text fz={u(16)} fw={600}>
                  {t('framez.private')}
                </Text>
                <Text fz={u(12)} c="var(--fz-muted)">
                  {t('framez.privateHint')}
                </Text>
              </Stack>
              <PillSwitch
                size="xs"
                showIndicators={false}
                aria-label={t('framez.private')}
                checked={!!profile.locked}
                disabled={busy}
                onChange={(e) => save('privacy', { locked: e.currentTarget.checked })}
              />
            </Group>
            {(['requests', 'accounts', 'verify'] as const).map((key, i) =>
              key === 'requests' && !profile.requests ? null : (
                <UnstyledButton
                  key={key}
                  onClick={() => {
                    if (key === 'requests') {
                      closeDrawer();
                      requests();
                    } else setPage(key);
                  }}
                >
                  <Group className={classes.menuRow}>
                    <ThemeIcon size={u(38)} bg="var(--fz-tile)" c="var(--fz-ink)" radius={u(13)}>
                      <Icon
                        icon={
                          [
                            'solar:users-group-rounded-bold',
                            'solar:user-id-bold',
                            'solar:verified-check-bold',
                          ][i]
                        }
                      />
                    </ThemeIcon>
                    <Text flex={1} fw={600} fz={u(16)}>
                      {t('framez.' + key)}
                    </Text>
                    <Icon icon="solar:alt-arrow-right-bold" color="var(--fz-muted)" />
                  </Group>
                </UnstyledButton>
              )
            )}
          </Stack>
          <UnstyledButton
            bg="var(--fz-danger-bg)"
            c="var(--fz-danger)"
            className={classes.card}
            onClick={() => {
              closeDrawer();
              logout();
            }}
          >
            <Group className={classes.menuRow}>
              <ThemeIcon
                size={u(38)}
                radius={u(13)}
                bg="var(--fz-danger-tile)"
                c="var(--fz-danger)"
              >
                <Icon icon="solar:logout-2-bold" />
              </ThemeIcon>
              <Text fw={600} fz={u(16)}>
                {t('framez.logout')}
              </Text>
            </Group>
          </UnstyledButton>
        </>
      )}
      {page === 'accounts' && (
        <>
          <Text fz={u(24)} fw={650}>
            {t('framez.accountsTitle')} · {people.length}
          </Text>
          {people.map((p) => (
            <Row
              person={p}
              key={p.id}
              detail={'@' + p.username}
              onClick={() => save('switch', { id: p.id })}
            >
              <ActionIcon
                radius="xl"
                variant="light"
                color="gray"
                aria-label={t('framez.accounts')}
                onClick={() => save('switch', { id: p.id })}
              >
                <Icon icon={p.id === profile.id ? 'lucide:check' : 'lucide:arrow-left-right'} />
              </ActionIcon>
            </Row>
          ))}
          {people.length < 3 && (
            <Button
              radius="xl"
              color="var(--fz-ink)"
              c="var(--fz-bg)"
              onClick={() => save('switch', { create: true })}
            >
              {t('framez.newAccount')}
            </Button>
          )}
        </>
      )}
      {page === 'verify' && (
        <>
          <Text fz={u(24)} fw={650}>
            {t('framez.verify')}
          </Text>
          <SimpleGrid cols={3} spacing={u(8)}>
            {(Object.keys(colors) as Array<keyof typeof colors>).map((key) => (
              <UnstyledButton
                key={key}
                aria-pressed={badge === key}
                className={classes.option}
                onClick={() => setBadge(key)}
              >
                <Stack gap={u(4)} align="center">
                  <Icon color={colors[key]} fontSize={u(40)} icon="solar:verified-check-bold" />
                  <Text c="dimmed" fz={u(12)}>
                    {t('framez.verified')}
                  </Text>
                  <Text fw={600} fz={u(13)}>
                    {t('framez.' + key)}
                  </Text>
                </Stack>
              </UnstyledButton>
            ))}
          </SimpleGrid>
          <Group grow>
            <Button
              radius="xl"
              bg="var(--fz-ink)"
              c="var(--fz-bg)"
              onClick={() => save('verify', { badge })}
            >
              {t('framez.apply')}
            </Button>
            <Button
              bg="var(--fz-card)"
              c="red"
              radius="xl"
              onClick={() => save('verify', { badge: '' })}
            >
              {t('framez.remove')}
            </Button>
          </Group>
        </>
      )}
      {page === 'edit' && (
        <>
          <Group justify="space-between">
            <Text fz={u(23)} fw={650}>
              {t('framez.editProfile')}
            </Text>
            <Button
              radius="xl"
              bg="var(--fz-ink)"
              c="var(--fz-bg)"
              loading={busy}
              onClick={() =>
                save('saveProfile', { username, bio, displayName, photoId: photo || undefined })
              }
            >
              {t('framez.save')}
            </Button>
          </Group>
          <UnstyledButton
            mx="auto"
            pos="relative"
            aria-label={t('framez.choosePhoto')}
            onClick={() => setPicker(!picker)}
          >
            <MessageAvatar size={104} name={username} src={avatar} />
            <Icon icon="solar:camera-bold" className={classes.camera} />
          </UnstyledButton>
          {picker && (
            <GalleryPicker
              imagesOnly
              immediate
              library={images}
              onClose={() => setPicker(false)}
              onAdd={([item]) => setPhoto(item.id)}
            />
          )}
          <Group grow>
            <TextInput
              label={t('framez.display')}
              value={displayName}
              maxLength={40}
              onChange={(e) => setDisplay(e.currentTarget.value)}
            />
            <TextInput
              label={t('framez.username')}
              value={username}
              maxLength={20}
              onChange={(e) => setUsername(e.currentTarget.value)}
            />
          </Group>
          <Textarea
            label={t('framez.bio')}
            minRows={3}
            maxLength={150}
            value={bio}
            onChange={(e) => setBio(e.currentTarget.value)}
          />
        </>
      )}
      {error && (
        <Text c="red" role="alert">
          {error}
        </Text>
      )}
    </Stack>
  );
}

export function Portrait({ src, close }: { src: string; close: () => void }) {
  const { t } = useLocales();
  const clipboard = usePhoneClipboard(1200);
  const [result, setResult] = useState('');
  useEffect(() => setResult(''), [src]);
  async function save() {
    const ok = await addMediaByUrl(src, 'image').catch(() => false);
    setResult(t(ok ? 'framez.downloaded' : 'framez.errors.failed'));
  }
  return (
    <GlassDialog
      opened={!!src}
      onClose={close}
      styles={{
        root: { background: '#000d', top: u(-56) },
        card: {
          background: 'transparent',
          boxShadow: 'none',
          backdropFilter: 'none',
          width: u(380),
        },
        body: { padding: 0 },
      }}
    >
      <Image
        src={src || undefined}
        alt={t('framez.photo')}
        w={u(228)}
        h={u(228)}
        radius={u(22)}
        mx="auto"
      />
      <Glass className={classes.photoBar}>
        <Group gap={0} wrap="nowrap" justify="space-around">
          <Button
            variant="transparent"
            color="white"
            px={u(9)}
            fz={u(13)}
            leftSection={<Icon icon="solar:copy-linear" />}
            onClick={() => clipboard.copy(src)}
          >
            {t(clipboard.copied ? 'common.copied' : 'framez.copyLink')}
          </Button>
          <Button
            radius="xl"
            fz={u(13)}
            leftSection={<Icon icon="lucide:download" />}
            onClick={save}
          >
            {t('framez.download')}
          </Button>
          <Button variant="transparent" color="white" px={u(9)} fz={u(13)} onClick={close}>
            {t('common.done')}
          </Button>
        </Group>
      </Glass>
      {(result || clipboard.error) && (
        <Text c="white" ta="center">
          {clipboard.error ? t('errors.copyMessageFailed') : result}
        </Text>
      )}
    </GlassDialog>
  );
}
