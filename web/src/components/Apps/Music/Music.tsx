import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Box,
  Button,
  Center,
  Group,
  Loader,
  SimpleGrid,
  Slider,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { phoneLength as u } from '../../../theme/theme';
import { fetchNui } from '../../../utils/fetchNui';
import { notifyAction } from '../../../utils/notify';
import { GalleryPicker } from '../../GalleryPicker/GalleryPicker';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PhoneDrawer } from '../../PhoneDrawer/PhoneDrawer';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { useAppActive } from '../appActive';
import AppTemplate from '../AppTemplate';
import { defaults, parse, request, type Library, type List, type Request, type Song } from './api';
import * as player from './player';
import css from './Music.module.css';

const time = (n: number) => Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0');
function Art({ src, seed, size }: { src?: string; seed: string; size?: number }) {
  const hue = Array.from(seed).reduce((n, c) => n + c.charCodeAt(0), 0) % 360;
  return (
    <Box
      className={css.art}
      style={{
        width: size ? u(size) : '100%',
        background:
          'linear-gradient(135deg,hsl(' + hue + ' 78% 66%),hsl(' + (hue + 55) + ' 76% 32%))',
      }}
    >
      <Icon icon="solar:music-note-2-bold" />
      {src && <img key={src} src={src} alt="" onError={(e) => (e.currentTarget.hidden = true)} />}
    </Box>
  );
}
function Control({
  label,
  icon,
  press,
  red = false,
  plain = false,
  size = 40,
}: {
  label: string;
  icon: string;
  press: () => void;
  red?: boolean;
  /** The Now Playing transport: a bare white icon. */
  plain?: boolean;
  size?: number;
}) {
  return (
    <ActionIcon
      aria-label={label}
      title={label}
      variant={plain ? 'transparent' : 'subtle'}
      color={red ? 'pink' : 'gray'}
      radius="xl"
      size={u(size)}
      onClick={press}
      style={{ color: plain ? 'white' : red ? '#fa385d' : 'inherit' }}
    >
      <Icon icon={icon} style={{ width: u(size * 0.58), height: u(size * 0.58) }} />
    </ActionIcon>
  );
}

export default function Music() {
  const { t } = useLocales(),
    tr = (key: string) => t('music.' + key);
  const { openConfirmModal } = usePhoneModal();
  const active = useAppActive();
  const [lib, setLib] = useState<Library>({ lists: [], liked: [] });
  const [config, setConfig] = useState(defaults);
  const [busy, setBusy] = useState(true),
    [error, setError] = useState('');
  const [id, select] = useState<number>(),
    [sheet, setSheet] = useState(''),
    [name, setName] = useState(''),
    [url, setUrl] = useState('');
  const [adding, setAdding] = useState<Song>();
  const [filter, setFilter] = useState('');
  const {
    song,
    playing,
    position,
    duration,
    volume,
    speaker,
    expanded,
    error: playError,
  } = player.usePlayer();
  const liked: List = { title: tr('liked'), id: 0, songs: lib.liked, likes: 0 };
  const list = id === 0 ? liked : lib.lists.find((l) => l.id === id);
  function close() {
    setSheet('');
    setName('');
    setFilter('');
    setAdding(undefined);
  }
  async function run(data: Request) {
    setBusy(true);
    setError('');
    try {
      const result = await request(data, config.MaxSongsPerPlaylist);
      setLib(result);
      if (data.action === 'delete') select(undefined);
      if (data.action === 'create' && adding) {
        const created = result.lists.find((l) => l.mine && !lib.lists.some((x) => x.id === l.id));
        if (created) {
          setSheet('add');
          setName('');
          setFilter('');
          return;
        }
      }
      close();
    } catch (e) {
      const key =
        e instanceof Error && ['full', 'duplicate', 'invalid'].includes(e.message)
          ? e.message
          : 'error';
      if (data.action === 'view') setError(key);
      else notifyAction('music', t('apps.music'), tr(key));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!active) {
      if (song?.video) player.expand(false);
      return;
    }
    let cancelled = false;
    void fetchNui('music:config', {}, defaults)
      .then((c) => {
        if (cancelled) return;
        setConfig(c);
        if (!c.Enabled) {
          setError('disabled');
          setBusy(false);
          return;
        }
        player.configure(c);
        void run({ action: 'view' });
      })
      .catch(() => {
        setError('error');
        setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [active]);
  const videoOver = !!song?.video && !!expanded && active && !error && !sheet;
  useEffect(() => player.showVideo(videoOver), [videoOver]);
  useEffect(() => () => player.showVideo(false), []);
  useEffect(() => {
    if (playError && active) notifyAction('music', t('apps.music'), tr(playError));
  }, [playError, active]);
  const mine = lib.lists.filter((l) => l.mine);
  function add(s: Song) {
    setAdding(s);
    setSheet('add');
  }
  function heart(s: Song) {
    const on = lib.liked.some((x) => x.url === s.url);
    return (
      <Control
        label={tr(on ? 'unlike' : 'like')}
        icon={on ? 'solar:heart-bold' : 'solar:heart-linear'}
        red={on}
        press={() => void run({ action: 'heart', song: s, on: !on })}
      />
    );
  }
  function title(text: string, artist?: string) {
    return (
      <Box className={css.info}>
        <Text fw={700} truncate>
          {text}
        </Text>
        {artist && (
          <Text c="dimmed" size="sm" truncate>
            {artist}
          </Text>
        )}
      </Box>
    );
  }
  function row(l: List, pick = false) {
    const included = pick && l.songs.some((s) => s.url === adding?.url);
    return (
      <UnstyledButton
        className={css.row}
        key={l.id}
        disabled={included || busy}
        onClick={() => (pick ? void run({ action: 'add', id: l.id, song: adding }) : select(l.id))}
      >
        <Art src={l.cover || l.songs[0]?.artwork} seed={l.title} size={60} />
        {title(
          l.title,
          l.songs.length === 1 ? tr('one') : t('music.count', { count: l.songs.length })
        )}
        <Icon
          icon={
            included
              ? 'solar:check-circle-bold'
              : pick
                ? 'solar:add-circle-bold'
                : 'solar:alt-arrow-right-linear'
          }
        />
      </UnstyledButton>
    );
  }
  const create = (
    <Button
      variant="light"
      color="pink"
      radius="md"
      onClick={() => setSheet('create')}
      leftSection={<Icon icon="solar:add-circle-bold" />}
    >
      {tr('create')}
    </Button>
  );
  const browse = (
    <Stack>
      <Text fw={800} fz={u(34)}>
        {tr('browse')}
      </Text>
      <Text fw={700} fz={u(22)}>
        {tr('popular')}
      </Text>
      {lib.lists.length === 0 ? (
        <>
          <Text c="dimmed">{tr('empty')}</Text>
          {create}
        </>
      ) : (
        <SimpleGrid cols={2} spacing={u(14)} verticalSpacing={u(20)}>
          {[...lib.lists]
            .sort((a, b) => b.likes - a.likes)
            .map((l, i) => (
              <UnstyledButton key={l.id} className={css.tile} onClick={() => select(l.id)}>
                <Art src={l.cover || l.songs[0]?.artwork} seed={l.title} />
                <Text className={css.rank}>{i + 1}</Text>
                <Text fw={700} mt={u(7)} truncate>
                  {l.title}
                </Text>
                <Text size="sm" c="dimmed" truncate>
                  {l.author || tr(l.mine ? 'you' : 'unknown')} · ♥ {l.likes}
                </Text>
              </UnstyledButton>
            ))}
        </SimpleGrid>
      )}
    </Stack>
  );
  const library = (
    <Stack>
      <Text fw={800} fz={u(34)}>
        {tr('library')}
      </Text>
      {row(liked)}
      {create}
      <Text fw={700} fz={u(21)}>
        {tr('own')}
      </Text>
      {mine.map((l) => row(l))}
      <Text fw={700} fz={u(21)}>
        {tr('saved')}
      </Text>
      {lib.lists.filter((l) => l.liked).map((l) => row(l))}
    </Stack>
  );
  const candidate = parse(url);
  const search = (
    <Stack>
      <Text fw={800} fz={u(34)}>
        {tr('search')}
      </Text>
      <Text c="dimmed">{tr('hint')}</Text>
      <TextInput
        value={url}
        onChange={(e) => setUrl(e.currentTarget.value)}
        placeholder={tr('paste')}
        error={url && !candidate ? tr('invalid') : undefined}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && candidate) void player.start([candidate]);
        }}
      />
      {candidate && (
        <Group wrap="nowrap">
          <Art src={candidate.artwork} seed={candidate.title} size={54} />
          {title(candidate.title, candidate.artist)}
          {heart(candidate)}
          <Control label={tr('add')} icon="solar:add-circle-bold" press={() => add(candidate)} />
        </Group>
      )}
      <Button
        radius="xl"
        color="pink"
        disabled={!candidate}
        onClick={() => candidate && void player.start([candidate])}
      >
        {tr('play')}
      </Button>
      {lib.lists
        .filter((l) => url && l.title.toLowerCase().includes(url.toLowerCase()))
        .map((l) => row(l))}
    </Stack>
  );
  async function remove(l: List, s?: Song) {
    const action = s ? 'remove' : 'delete';
    if (
      await openConfirmModal({
        title: tr(action),
        description: t('music.confirm', { name: s?.title || l.title }),
        confirmLabel: tr(action),
        danger: true,
      })
    )
      void run({ action, id: l.id, song: s });
  }
  function detail(l: List) {
    return (
      <Stack>
        <Group justify="space-between">
          <BackButton onClick={() => select(undefined)} />
          {l.mine && (
            <Control
              label={tr('edit')}
              icon="solar:menu-dots-bold"
              press={() => setSheet('edit')}
            />
          )}
          {!!l.id && (
            <Control
              label={tr(l.liked ? 'unsave' : 'save')}
              red={l.liked}
              icon={l.liked ? 'solar:heart-bold' : 'solar:heart-linear'}
              press={() => void run({ action: 'favorite', id: l.id, on: !l.liked })}
            />
          )}
        </Group>
        <Center>
          <Art src={l.cover || l.songs[0]?.artwork} seed={l.title} size={205} />
        </Center>
        <Box ta="center">
          <Text fw={800} fz={u(26)}>
            {l.title}
          </Text>
          <Text c="dimmed">
            {l.author || tr(l.mine || !l.id ? 'you' : 'unknown')} ·{' '}
            {l.songs.length === 1 ? tr('one') : t('music.count', { count: l.songs.length })}
          </Text>
        </Box>
        <Group grow>
          {[false, true].map((shuffle) => (
            <Button
              key={String(shuffle)}
              color="pink"
              variant={shuffle ? 'light' : 'filled'}
              disabled={!l.songs.length}
              radius="md"
              onClick={() => {
                const q = [...l.songs];
                if (shuffle)
                  for (let i = q.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [q[i], q[j]] = [q[j], q[i]];
                  }
                void player.start(q);
              }}
            >
              {tr(shuffle ? 'shuffle' : 'play')}
            </Button>
          ))}
        </Group>
        {!l.songs.length && <Text c="dimmed">{tr('emptySongs')}</Text>}
        {l.songs.map((s, i) => (
          <Group key={s.url} gap={0} wrap="nowrap">
            <UnstyledButton className={css.row} onClick={() => void player.start(l.songs, i)}>
              <Art seed={s.title} src={s.artwork} size={50} />
              {title(s.title, s.artist)}
            </UnstyledButton>
            {heart(s)}
            <Control label={tr('add')} icon="solar:add-circle-bold" press={() => add(s)} />
            {l.mine && (
              <Control
                label={tr('remove')}
                icon="solar:minus-circle-linear"
                press={() => void remove(l, s)}
              />
            )}
          </Group>
        ))}
      </Stack>
    );
  }

  const play = (size?: number) => (
    <Control
      plain={!!size}
      size={size}
      label={tr(playing ? 'pause' : 'play')}
      icon={playing ? 'solar:pause-bold' : 'solar:play-bold'}
      press={player.toggle}
    />
  );
  const skip = (
    <Control label={tr('next')} icon="solar:skip-next-bold" press={() => player.next(1)} />
  );
  const full = song && expanded;
  const mini = song && !full;
  const panel = (body: React.ReactNode) => (
    <PhoneScrollArea h="100%">
      <Box className={css.page} pb={u(full ? 48 : mini ? 205 : 108)}>
        {body}
      </Box>
    </PhoneScrollArea>
  );
  const shareable = !!song && player.canShare(song);
  // Artwork (or the video, drawn over it by MusicVideo) runs edge to edge under the status bar.
  const playerPage = song && (
    <Box className={css.player}>
      <Box className={css.hero}>
        {!song.video && <Art seed={song.title} src={song.artwork} />}
        <span className={css.heroFade} />
      </Box>
      {!song.video && (
        <PillButton
          className={css.collapse}
          icon="solar:alt-arrow-down-linear"
          aria-label={tr('close')}
          onClick={() => player.expand(false)}
        />
      )}
      <Stack className={css.deck} justify="space-evenly" gap={0}>
        <Group wrap="nowrap" gap="xs">
          <Box className={css.info}>
            <Text fw={700} fz={u(20)} lh={1.25} lineClamp={2}>
              {song.title}
            </Text>
            <Text c="dimmed" size="sm" truncate>
              {song.artist}
            </Text>
          </Box>
          {heart(song)}
          <Control label={tr('add')} icon="solar:add-circle-bold" red press={() => add(song)} />
        </Group>
        <Box>
          <Slider
            thumbLabel={tr('seek')}
            value={position}
            max={duration || 1}
            disabled={!duration}
            step={0.1}
            onChange={player.seek}
            label={time}
            color="gray.0"
            size="xs"
            thumbSize={u(12)}
          />
          <Group justify="space-between" mt={u(6)}>
            <Text size="xs" c="dimmed">
              {time(position)}
            </Text>
            <Text size="xs" c="dimmed">
              -{time(Math.max(0, duration - position))}
            </Text>
          </Group>
        </Box>
        <Group justify="center" gap={u(34)}>
          <Control
            plain
            size={56}
            icon="solar:rewind-back-bold"
            label={tr('previous')}
            press={() => player.next(-1)}
          />
          {play(72)}
          <Control
            plain
            size={56}
            icon="solar:rewind-forward-bold"
            label={tr('next')}
            press={() => player.next(1)}
          />
        </Group>
        <Group wrap="nowrap" gap="sm">
          <Icon icon="solar:volume-small-bold" className={css.dim} />
          <Slider
            flex={1}
            thumbLabel={tr('volume')}
            size="xs"
            color="gray.0"
            thumbSize={u(12)}
            value={volume}
            max={1}
            step={0.01}
            onChange={player.volume}
            label={(n) => Math.round(n * 100) + '%'}
          />
          <Icon icon="solar:volume-loud-bold" className={css.dim} />
        </Group>
        <Center>
          <Button
            size="compact-sm"
            radius="xl"
            variant="subtle"
            color="gray"
            disabled={!shareable}
            leftSection={
              <Icon
                icon={
                  speaker && shareable ? 'solar:volume-loud-bold' : 'solar:headphones-round-bold'
                }
              />
            }
            onClick={player.output}
          >
            {tr(!shareable ? 'local' : speaker ? 'speaker' : 'headphones')}
          </Button>
        </Center>
        {playError && (
          <Text c="red" size="sm" ta="center">
            {tr(playError)}
          </Text>
        )}
      </Stack>
    </Box>
  );
  const overlay = error ? (
    <Center h="100%">
      <Stack>
        <Text>{tr(error)}</Text>
        {config.Enabled && (
          <Button onClick={() => void run({ action: 'view' })}>{tr('retry')}</Button>
        )}
      </Stack>
    </Center>
  ) : full ? (
    playerPage
  ) : list ? (
    panel(detail(list))
  ) : busy && !lib.lists.length ? (
    <Center h="100%">
      <Loader color="pink" />
    </Center>
  ) : undefined;
  return (
    <AppTemplate
      pageProps={{ className: css.root, background: 'var(--music-bg)', inlinePadding: 0 }}
      hideDock={!!full}
      subpage={overlay}
      onExitSubpage={() => (full ? player.expand(false) : select(undefined))}
      onTabChange={() => select(undefined)}
      tabs={[
        { value: 'browse', label: tr('browse'), icon: 'solar:compass-bold', panel: panel(browse) },
        {
          value: 'library',
          label: tr('library'),
          icon: 'solar:music-library-2-bold',
          panel: panel(library),
        },
        {
          value: 'search',
          label: tr('search'),
          icon: 'solar:magnifer-linear',
          panel: panel(search),
        },
      ]}
    >
      {mini && !error && (
        <Group className={css.mini} gap={0} wrap="nowrap">
          <UnstyledButton className={css.row} onClick={() => player.expand(true)}>
            <Art seed={song.title} src={song.artwork} size={46} />
            {title(song.title, song.artist)}
          </UnstyledButton>
          {play()}
          {skip}
        </Group>
      )}
      <PhoneDrawer
        opened={!!sheet && sheet !== 'cover'}
        onClose={close}
        title={tr(sheet || 'edit')}
      >
        {sheet === 'edit' && list && (
          <Stack>
            <Button
              variant="light"
              onClick={() => {
                setName(list.title);
                setSheet('rename');
              }}
            >
              {tr('rename')}
            </Button>
            <Button variant="light" onClick={() => setSheet('cover')}>
              {tr('cover')}
            </Button>
            <Button
              variant="light"
              color="red"
              onClick={() => {
                close();
                void remove(list);
              }}
            >
              {tr('delete')}
            </Button>
          </Stack>
        )}
        {sheet === 'add' && (
          <Stack>
            <TextInput
              placeholder={tr('filter')}
              value={filter}
              onChange={(e) => setFilter(e.currentTarget.value)}
            />
            {create}
            <PhoneScrollArea h={u(280)}>
              <Stack>
                {mine
                  .filter((l) => l.title.toLowerCase().includes(filter.toLowerCase()))
                  .map((l) => row(l, true))}
              </Stack>
            </PhoneScrollArea>
          </Stack>
        )}
        {(sheet === 'rename' || sheet === 'create') && (
          <Stack>
            <TextInput
              placeholder={tr('name')}
              maxLength={64}
              value={name}
              onChange={(e) => setName(e.currentTarget.value)}
            />
            <Button
              color="pink"
              disabled={!name.trim() || busy}
              onClick={() =>
                void run({ action: sheet as 'create' | 'rename', title: name.trim(), id })
              }
            >
              {tr(sheet)}
            </Button>
          </Stack>
        )}
      </PhoneDrawer>
      {sheet === 'cover' && (
        <GalleryPicker
          immediate
          imagesOnly
          onClose={close}
          onAdd={(items) => {
            if (items[0]) void run({ action: 'cover', id, cover: items[0].src });
          }}
        />
      )}
    </AppTemplate>
  );
}
