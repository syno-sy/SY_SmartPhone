import { Suspense, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { Box, Button, Group, Image, Stack, Text, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { BackButton } from '../../PillButton/PillButton';
import AppTemplate, { createAppTabs } from '../AppTemplate';
import { appIcon, STORE_APPS, type StoreApp } from '../registry';
import { useStoreApps } from './useStoreApps';
import classes from './AppStore.module.css';

const INSTALL_DELAY_MS = 2000;
const SLIDE_MS = 5000;
const RING = 2 * Math.PI * 15;
const SHOTS = [1, 2, 3];
// Made by `pnpm store-shots` (scripts/store-shots.mjs); a missing file just hides itself.
const detailImage = (id: string, name: string) => `./img/app_details/${id}/${name}.webp`;
type Scope = 'all' | 'apps' | 'games';

/** The app's screenshots side by side; the live preview stands in when it has none. */
function Shots({ app, fallback }: { app: StoreApp; fallback: ReactNode }) {
  const [broken, setBroken] = useState<number[]>([]);
  const shown = SHOTS.filter((n) => !broken.includes(n));
  if (!shown.length) return fallback;
  return (
    <PhoneScrollArea drag className={classes.shotsScroll}>
      <div className={classes.shots}>
        {shown.map((n) => (
          <img
            key={n}
            className={classes.shot}
            src={detailImage(app.id, String(n))}
            alt=""
            draggable={false}
            onError={() => setBroken((list) => [...list, n])}
          />
        ))}
      </div>
    </PhoneScrollArea>
  );
}

/** The app's hero picture; renders nothing until the file exists. */
function Hero({ app, className }: { app: StoreApp; className: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  return (
    <img
      className={className}
      src={detailImage(app.id, 'hero')}
      alt=""
      draggable={false}
      onError={() => setBroken(true)}
    />
  );
}

/** 0–1 while an install runs: time-based, held at 99% until the app has loaded. */
function useProgress(installing: string | undefined) {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    setProgress(0);
    if (!installing) return;
    const start = Date.now();
    const timer = window.setInterval(
      () => setProgress(Math.min(0.99, (Date.now() - start) / INSTALL_DELAY_MS)),
      100
    );
    return () => window.clearInterval(timer);
  }, [installing]);
  return progress;
}

function Ring({ progress }: { progress: number }) {
  return (
    <svg viewBox="0 0 36 36" className={classes.ring} aria-hidden>
      <circle cx="18" cy="18" r="15" className={classes.ringTrack} />
      <circle
        cx="18"
        cy="18"
        r="15"
        className={classes.ringFill}
        strokeDasharray={RING}
        strokeDashoffset={RING * (1 - progress)}
        transform="rotate(-90 18 18)"
      />
    </svg>
  );
}

/** Featured slides: swipe with the pointer, or wait for the next one. */
function Banner({ slides, paused }: { slides: ReactNode[]; paused: boolean }) {
  const [index, setIndex] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ x: number; id: number; moved: boolean } | null>(null);
  const moved = useRef(false);
  const count = slides.length;
  const current = Math.min(index, Math.max(0, count - 1));
  useEffect(() => {
    if (paused || drag !== null || count < 2) return;
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % count), SLIDE_MS);
    return () => window.clearTimeout(timer);
  }, [paused, drag, count, current]);
  if (!count) return null;
  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    start.current = { x: event.clientX, id: event.pointerId, moved: false };
    moved.current = false;
    setDrag(0);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s || s.id !== event.pointerId) return;
    const dx = event.clientX - s.x;
    if (!s.moved && Math.abs(dx) > 6) {
      s.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    // Rubber-band past the first and last slide.
    const edge = (current === 0 && dx > 0) || (current === count - 1 && dx < 0);
    if (s.moved) setDrag(edge ? dx * 0.35 : dx);
  };
  const up = (event: PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s || s.id !== event.pointerId) return;
    start.current = null;
    moved.current = s.moved;
    const dx = event.clientX - s.x;
    const width = event.currentTarget.offsetWidth || 1;
    if (s.moved && dx < -width * 0.18) setIndex(Math.min(count - 1, current + 1));
    if (s.moved && dx > width * 0.18) setIndex(Math.max(0, current - 1));
    setDrag(null);
  };
  return (
    <Box className={classes.banner}>
      <div
        className={classes.track}
        data-drag={drag !== null || undefined}
        style={{ transform: `translate3d(calc(${-current * 100}% + ${drag ?? 0}px), 0, 0)` }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClickCapture={(event) => {
          // A swipe is not a tap on the slide under it.
          if (moved.current) {
            moved.current = false;
            event.stopPropagation();
            event.preventDefault();
          }
        }}
      >
        {slides}
      </div>
      {count > 1 && (
        <span className={classes.count}>
          {current + 1}/{count}
        </span>
      )}
    </Box>
  );
}

export default function AppStore() {
  const { t } = useLocales();
  const { storeApps, change } = useStoreApps();
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<Scope>('all');
  const [detail, setDetail] = useState<StoreApp>();
  const [installing, setInstalling] = useState<string>();
  const [failed, setFailed] = useState<string>();
  const active = useRef<symbol | null>(null);
  const progress = useProgress(installing);
  async function install(app: StoreApp) {
    if (installing === app.id) {
      active.current = null;
      setInstalling(undefined);
      return;
    }
    if (active.current) return;
    const request = Symbol(app.id);
    active.current = request;
    setInstalling(app.id);
    setFailed(undefined);
    try {
      await Promise.all([
        app.load(),
        new Promise<void>((resolve) => window.setTimeout(resolve, INSTALL_DELAY_MS)),
      ]);
      if (active.current === request) await change(app.id, true);
    } catch {
      if (active.current === request) setFailed(app.id);
    } finally {
      if (active.current === request) {
        active.current = null;
        setInstalling(undefined);
      }
    }
  }
  const name = (app: StoreApp) => t(app.label);
  const isGame = (app: StoreApp) => app.category === 'games';
  const kind = (app: StoreApp) => t(isGame(app) ? 'store.games' : 'store.apps');
  const percent = Math.round(progress * 100);
  const open = (app: StoreApp) =>
    window.dispatchEvent(new CustomEvent('syphone:open-app', { detail: { appId: app.id } }));
  const state = (app: StoreApp) =>
    installing === app.id ? 'installing' : storeApps.includes(app.id) ? 'installed' : 'available';
  const meta = (app: StoreApp) => {
    const s = state(app);
    if (s === 'installing') return t('store.downloading', { percent });
    if (s === 'installed') return t('store.installed');
    return `${t('store.free')} · ${kind(app)}`;
  };
  /** Small Get / Open pill, or the progress ring (tap to cancel) while installing. */
  function action(app: StoreApp) {
    const s = state(app);
    if (s === 'installing')
      return (
        <UnstyledButton
          className={classes.busy}
          aria-label={t('common.cancel')}
          onClick={(event) => {
            event.stopPropagation();
            void install(app);
          }}
        >
          <Ring progress={progress} />
        </UnstyledButton>
      );
    return (
      <Button
        radius="xl"
        h={u(34)}
        miw={u(74)}
        px={u(16)}
        variant={s === 'installed' ? 'light' : 'filled'}
        disabled={!!installing && s === 'available'}
        onClick={(event) => {
          event.stopPropagation();
          if (s === 'installed') open(app);
          else void install(app);
        }}
      >
        {t(s === 'installed' ? 'store.open' : 'store.get')}
      </Button>
    );
  }
  function row(app: StoreApp, rank?: number) {
    return (
      <Group
        data-fade-up
        key={app.id}
        wrap="nowrap"
        gap={u(14)}
        className={classes.row}
        onClick={() => setDetail(app)}
      >
        {rank !== undefined && <Text className={classes.rank}>{rank}</Text>}
        <Image src={appIcon(app.id)} w={u(58)} h={u(58)} alt="" />
        <UnstyledButton flex={1} miw={0} onClick={() => setDetail(app)}>
          <Text fw={600} fz={u(16)} truncate>
            {name(app)}
          </Text>
          <Text c="dimmed" fz={u(13)} lineClamp={1}>
            {t(app.description)}
          </Text>
          <Text fz={u(12)} c={state(app) === 'installing' ? 'blue' : 'dimmed'}>
            {meta(app)}
          </Text>
        </UnstyledButton>
        {action(app)}
      </Group>
    );
  }
  function slide(app: StoreApp) {
    return (
      <article key={app.id} className={classes.slide} data-game={isGame(app)}>
        <UnstyledButton className={classes.slideArt} onClick={() => setDetail(app)}>
          <Hero app={app} className={classes.slideHero} />
          <Text className={classes.kicker}>{t('store.featured')}</Text>
          <Image src={appIcon(app.id)} className={classes.art} alt="" />
        </UnstyledButton>
        <Group wrap="nowrap" gap={u(12)} className={classes.slideFoot}>
          <Image src={appIcon(app.id)} w={u(46)} h={u(46)} alt="" />
          <Box flex={1} miw={0}>
            <Text fw={700} fz={u(16)} truncate>
              {name(app)}
            </Text>
            <Text fz={u(12)} opacity={0.8} lineClamp={1}>
              {t(app.description)}
            </Text>
          </Box>
          {action(app)}
        </Group>
      </article>
    );
  }
  function overview(app: StoreApp) {
    const s = state(app);
    const stats = [
      [kind(app), t('store.category')],
      [t('store.free'), t('store.price')],
      [
        s === 'installing'
          ? `${percent}%`
          : t(s === 'installed' ? 'store.installed' : 'store.available'),
        t('store.status'),
      ],
    ];
    const facts = [
      [t('store.developer'), app.developer],
      [t('store.category'), kind(app)],
      [t('store.price'), t('store.free')],
    ];
    const Preview = app.component;
    return (
      <PhoneAppPage
        inlinePadding={0}
        className={classes.overview}
        data-game={isGame(app)}
        // The header floats over the hero so the cover reaches the top edge.
        styles={{
          root: { paddingTop: 0 },
          header: { position: 'absolute', top: 'var(--page-safe-top)', insetInline: 0, zIndex: 2 },
        }}
        header={
          <Box px={u(20)} py={u(8)}>
            <BackButton onClick={() => setDetail(undefined)} />
          </Box>
        }
      >
        <Hero app={app} className={classes.detailHero} />
        <Stack px={u(20)} pb={u(40)} gap={u(22)} className={classes.detailBody}>
          <Group wrap="nowrap" gap={u(18)}>
            <Image w={u(96)} h={u(96)} src={appIcon(app.id)} alt="" />
            <Box miw={0}>
              <Text fw={700} fz={u(26)} lh={1.15}>
                {name(app)}
              </Text>
              <Text fz={u(14)} c="blue" fw={500}>
                {app.developer}
              </Text>
            </Box>
          </Group>
          <div className={classes.stats}>
            {stats.map(([value, label]) => (
              <div key={label}>
                <b>{value}</b>
                <span>{label}</span>
              </div>
            ))}
          </div>
          {s === 'installing' ? (
            <Box>
              <Group justify="space-between" fz={u(13)} mb={u(8)}>
                <Text inherit>{t('store.installing')}…</Text>
                <Text inherit>{percent}%</Text>
              </Group>
              <div className={classes.progress}>
                <span style={{ transform: `scaleX(${progress})` }} />
              </div>
            </Box>
          ) : (
            <Group wrap="nowrap" gap={u(10)}>
              {s === 'installed' && (
                <Button
                  flex={1}
                  h={u(46)}
                  radius="xl"
                  variant="light"
                  color="red"
                  leftSection={<Icon icon="solar:trash-bin-trash-bold" aria-hidden />}
                  onClick={() => void change(app.id, false)}
                >
                  {t('store.uninstall')}
                </Button>
              )}
              <Button
                flex={1}
                h={u(46)}
                radius="xl"
                disabled={!!installing}
                leftSection={
                  <Icon
                    icon={
                      s === 'installed' ? 'solar:play-bold' : 'solar:download-minimalistic-bold'
                    }
                    aria-hidden
                  />
                }
                onClick={() => (s === 'installed' ? open(app) : void install(app))}
              >
                {t(s === 'installed' ? 'store.open' : 'store.get')}
              </Button>
            </Group>
          )}
          {failed === app.id && <Text c="red">{t('store.failed')}</Text>}
          <Box>
            <Text fw={700} fz={u(19)} mb={u(12)}>
              {t('store.preview')}
            </Text>
            <Shots
              app={app}
              fallback={
                <Box className={classes.preview} inert>
                  <Suspense fallback={null}>
                    <Preview />
                  </Suspense>
                </Box>
              }
            />
          </Box>
          <Box className={classes.about}>
            <Text fw={700} fz={u(19)}>
              {t(isGame(app) ? 'store.aboutGame' : 'store.aboutApp')}
            </Text>
            <Text c="dimmed" fz={u(15)} mt={u(6)}>
              {t(app.description)}
            </Text>
            <div className={classes.facts}>
              {facts.map(([label, value]) => (
                <div key={label}>
                  <span>{label}</span>
                  <b>{value}</b>
                </div>
              ))}
            </div>
          </Box>
        </Stack>
      </PhoneAppPage>
    );
  }
  function panel(games: boolean) {
    const filter = query.trim().toLocaleLowerCase();
    const list = STORE_APPS.filter((app) => isGame(app) === games);
    const results = STORE_APPS.filter(
      (app) =>
        (scope === 'all' || isGame(app) === (scope === 'games')) &&
        (name(app).toLocaleLowerCase().includes(filter) ||
          t(app.description).toLocaleLowerCase().includes(filter))
    );
    return (
      <PhoneScrollArea h="100%">
        <Stack gap={u(18)} px={u(18)} pt={u(8)} pb={u(112)}>
          <Text fw={800} fz={u(34)}>
            {t(filter ? 'common.search' : games ? 'store.games' : 'store.apps')}
          </Text>
          {failed && !detail && <Text c="red">{t('store.failed')}</Text>}
          {filter ? (
            <>
              <OffsetSegmentedControl
                fullWidth
                value={scope}
                onChange={(value) => setScope(value as Scope)}
                data={[
                  { value: 'all', label: t('store.all') },
                  { value: 'apps', label: t('store.apps') },
                  { value: 'games', label: t('store.games') },
                ]}
              />
              {!results.length && (
                <Text ta="center" c="dimmed">
                  {t('store.empty')}
                </Text>
              )}
              {results.map((app) => row(app))}
            </>
          ) : (
            <>
              <Banner slides={list.map(slide)} paused={!!detail} />
              <Text fw={700} fz={u(19)} mt={u(6)}>
                {t('store.topCharts')}
              </Text>
              {list.map((app, i) => row(app, i + 1))}
            </>
          )}
        </Stack>
      </PhoneScrollArea>
    );
  }
  function library() {
    const mine = STORE_APPS.filter((app) => storeApps.includes(app.id));
    return (
      <PhoneScrollArea h="100%">
        <Stack gap={u(18)} px={u(18)} pt={u(8)} pb={u(112)}>
          <Text fw={800} fz={u(34)}>
            {t('store.library')}
          </Text>
          {mine.length ? (
            mine.map((app) => row(app))
          ) : (
            <Text ta="center" c="dimmed" mt={u(40)}>
              {t('store.libraryEmpty')}
            </Text>
          )}
        </Stack>
      </PhoneScrollArea>
    );
  }
  return (
    <AppTemplate
      subpage={detail ? overview(detail) : undefined}
      hideDock={!!detail}
      tabs={createAppTabs([
        {
          label: t('store.apps'),
          icon: 'solar:widget-bold',
          fullHeight: true,
          panel: panel(false),
        },
        {
          label: t('store.games'),
          icon: 'solar:gamepad-bold',
          fullHeight: true,
          panel: panel(true),
        },
        {
          label: t('store.library'),
          icon: 'solar:download-square-bold',
          fullHeight: true,
          panel: library(),
        },
      ])}
      dockSearch={{
        value: query,
        onChange: setQuery,
        placeholder: t('common.search'),
        // Results show in the Apps panel; the Library has none.
        tab: '1',
        onOpenChange: (open) => {
          if (!open) {
            setQuery('');
            setScope('all');
          }
        },
      }}
      pageProps={{
        inlinePadding: 0,
        styles: detail ? { root: { paddingTop: 0 }, content: { padding: 0 } } : undefined,
      }}
    />
  );
}
