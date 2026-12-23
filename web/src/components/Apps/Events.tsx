import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Avatar,
  Box,
  Button,
  Group,
  Stack,
  Text,
  Textarea,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import { useStackNav } from '../../hooks/useStackNav';
import { useLocales } from '../../providers/LocaleProvider';
import { usePhoneModal } from '../../providers/PhoneModalProvider';
import { settings } from '../../publicConfig';
import { usePhoneUiConfigStore } from '../../stores/phoneUiConfig';
import { phoneLength as u } from '../../theme/theme';
import { demoUsers } from '../../utils/demoUser';
import { fetchNui } from '../../utils/fetchNui';
import { isEnvBrowser } from '../../utils/misc';
import { GalleryPicker } from '../GalleryPicker/GalleryPicker';
import OffsetSegmentedControl from '../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneAppPage } from '../PhoneAppPage/PhoneAppPage';
import { PhoneScrollArea } from '../PhoneAppPage/PhoneScrollArea';
import { PhoneDrawer } from '../PhoneDrawer/PhoneDrawer';
import { BackButton, PillButton } from '../PillButton/PillButton';
import { useAppActive, useAppStatusBar } from './appActive';
import { dateKey } from './Calendar/events';
import MapView, { city, onIsland, type Point } from './Maps/MapView';
import css from './Events.module.css';

type Draft = {
  title: string;
  starts: number;
  details?: string;
  place?: string;
  cover?: string;
  x?: number;
  y?: number;
};
type Row = Draft & {
  id: number;
  mine: number;
  attending: number;
  guests: number;
  host?: string;
  avatar?: string;
};
type Request = Partial<Draft> & { action?: string; id?: number; going?: boolean };
type Result = {
  rows: Row[];
  allowed: boolean;
  names?: { guest: string; avatar?: string }[];
  reason?: string;
  error?: boolean;
};
const demo: Row[] = isEnvBrowser()
  ? [
      {
        id: 1,
        title: 'Sunset car meet',
        place: 'Legion Square',
        host: demoUsers.taylor.name,
        avatar: demoUsers.taylor.avatar,
        mine: 0,
        guests: 0,
        attending: 0,
        starts: Math.floor(Date.now() / 1000) + 7200,
        ...city,
      },
    ]
  : [];
const accent = 'var(--app-accent)';
const now = () => Math.floor(Date.now() / 1000);
const validStart = (starts?: number) => !!starts && starts > now() && starts <= now() + 31536000;
function preview(input: Request) {
  const index = demo.findIndex((e) => e.id === input.id);
  const row = demo[index];
  if (input.action === 'delete' && row) demo.splice(index, 1);
  else if (input.title && input.starts) {
    const fields = { ...input, title: input.title, starts: input.starts };
    if (row) Object.assign(row, fields);
    else demo.push({ ...fields, id: Date.now(), mine: 1, attending: 0, guests: 0 });
  } else if (input.action === 'rsvp' && row) {
    row.attending = Number(input.going);
    row.guests = row.attending;
  }
  return {
    allowed: true,
    names: row?.attending ? [{ guest: demoUsers.alex.name, avatar: demoUsers.alex.avatar }] : [],
    rows: [...demo].sort((a, b) => a.starts - b.starts),
  };
}
export function usePublicEvents(enabled = true) {
  const active = useAppActive();
  const [data, set] = useState<Result>({ rows: [], allowed: false });
  const [failed, fail] = useState(false);
  const [saveError, setSaveError] = useState('');
  async function refresh(input: Request = {}) {
    if (input.title) setSaveError('');
    try {
      const result = await fetchNui<Result>(
        'events:list',
        input,
        isEnvBrowser() ? preview(input) : undefined
      );
      if (result.error && input.title) {
        setSaveError(result.reason || 'events.saveFailed');
        return false;
      }
      if (result.error) throw Error();
      const rows = Array.isArray(result.rows) ? result.rows : [];
      if (input.title) {
        const current = now();
        rows.sort(
          (a, b) => Number(a.starts < current) - Number(b.starts < current) || a.starts - b.starts
        );
      }
      set({ ...result, rows });
      fail(false);
      return true;
    } catch {
      if (input.title) setSaveError('events.saveFailed');
      else fail(true);
      return false;
    }
  }
  useEffect(() => {
    if (!enabled || !active) return;
    void refresh();
    const timer = setInterval(() => void refresh(), Math.max(1, settings.eventInterval) * 60000);
    return () => clearInterval(timer);
  }, [enabled, active]);
  return { ...data, failed, refresh, saveError, setSaveError };
}
const date = (row: Pick<Row, 'starts'>) => new Date(row.starts * 1000);
const day = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short' });
const month = (d: Date) => d.toLocaleDateString(undefined, { month: 'short' });
const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
type Screen = 'home' | 'mine' | 'detail' | 'search' | 'editor';
export default function Events() {
  const { t } = useLocales();
  useAppStatusBar();
  const nav = useStackNav<Screen>('home'),
    screen = nav.current;
  const { openConfirmModal } = usePhoneModal();
  const { rows, allowed, failed, refresh, names, saveError, setSaveError } = usePublicEvents();
  const [selected, select] = useState(''),
    [query, search] = useState(''),
    [id, show] = useState(0);
  const [panel, open] = useState<'gallery' | 'map' | 'guests' | 'when'>();
  // The sheet keeps its last content while it animates closed.
  const lastSheet = useRef<typeof panel>(undefined);
  if (panel && panel !== 'gallery') lastSheet.current = panel;
  const sheet = lastSheet.current;
  const [center, move] = useState<Point>(city);
  // Location picker: the tapped spot, its area name (loading while undefined) and the place name.
  const [spot, setSpot] = useState<Point & { label?: string }>();
  const [placeName, setPlaceName] = useState('');
  const lookup = useRef(0);
  function openPicker() {
    const at = draft.x || draft.y ? { x: draft.x!, y: draft.y!, label: draft.place } : undefined;
    setSpot(at);
    setPlaceName(draft.place ?? '');
    move(at ?? city);
    open('map');
  }
  async function pickSpot({ x, y }: Point) {
    const n = ++lookup.current;
    setSpot({ x, y });
    const result = await fetchNui<{ area?: string }>(
      'maps:area',
      { x, y },
      { area: 'Mission Row' }
    ).catch(() => ({}) as { area?: string });
    if (n !== lookup.current) return;
    const label = result.area || Math.round(x) + ', ' + Math.round(y);
    setSpot({ x, y, label });
    setPlaceName(label);
  }
  const [draft, change] = useState<Partial<Row>>({});
  const [busy, wait] = useState(false);
  const [missing, flag] = useState(false);
  const event = rows.find((e) => e.id === id);
  const home = screen === 'home',
    editor = screen === 'editor';
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return d;
  });
  const visible = rows.filter((e) =>
    screen === 'mine'
      ? !!e.mine
      : e.starts >= now() &&
        (screen === 'search'
          ? (e.title + ' ' + (e.place ?? '')).toLowerCase().includes(query.toLowerCase())
          : !selected || dateKey(date(e)) === selected)
  );
  const groups = new Map<string, Row[]>();
  for (const row of visible) {
    const key = dateKey(date(row));
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const host = (e: Row) => e.host || t(e.mine ? 'events.you' : 'apps.events');
  function edit(row?: Row) {
    flag(false);
    setSaveError('');
    change(row ?? {});
    nav.push('editor');
  }
  async function submit(input: Request) {
    if (busy) return;
    if (input.title && !validStart(input.starts)) {
      setSaveError('events.invalidDate');
      return;
    }
    wait(true);
    const ok = await refresh(input);
    wait(false);
    if (!ok) return;
    if (input.title && !input.id) select('');
    if (input.action === 'guests') open('guests');
    else if (input.action === 'delete' || input.title) nav.back();
  }
  const action = (label: string, icon: string, fn: () => void) => (
    <PillButton icon={icon} aria-label={t(label)} onClick={fn} />
  );
  const avatar = usePhoneUiConfigStore().phoneAccount.avatar;
  type Card = Partial<Row> & { chip?: string; avatar?: string; placeholder?: boolean };
  // Ticket from the reference: date stub, torn edge, then title, place and host.
  const card = (e: Card, onClick?: () => void) => {
    const d = e.starts ? date(e as Row) : undefined;
    return (
      <UnstyledButton
        data-fade-up
        key={e.id}
        component={onClick ? 'button' : 'div'}
        className={css.ticket}
        onClick={onClick}
      >
        <Stack className={css.stub} gap={0} align="center" justify="center">
          <Text c="var(--event-link)" tt="uppercase" fz={u(13)} fw={600}>
            {d ? month(d) : '---'}
          </Text>
          <Text fz={u(40)} fw={700} lh={1.1}>
            {d ? d.getDate() : '--'}
          </Text>
          {d && <Text fz={u(13)}>{day(d)}</Text>}
          <Box className={css.stubTime}>{d ? time(d) : '--:--'}</Box>
        </Stack>
        <Stack gap={u(6)} p={u(18)} miw={0} justify="center" pos="relative">
          {e.cover && <Box component="img" src={e.cover} className={css.cover} />}
          {e.chip && <span className={css.chip}>{e.chip}</span>}
          <Text
            fw={600}
            fz={u(24)}
            lineClamp={2}
            c={e.placeholder ? 'var(--event-muted)' : undefined}
          >
            {e.title || t('events.titlePlaceholder')}
          </Text>
          <Group gap={u(6)} wrap="nowrap" c="var(--event-muted)">
            <Icon icon="solar:map-point-bold" width="1em" />
            <Text truncate fz={u(15)}>
              {e.place || t('events.location')}
            </Text>
          </Group>
          <Group justify="space-between" wrap="nowrap" mt={u(10)}>
            <Group gap={u(8)} wrap="nowrap" miw={0}>
              <Avatar src={e.avatar} name={e.host} size={u(30)} />
              <Text truncate fz={u(14)} fw={500}>
                {t('events.hostedBy', { name: e.host ?? '' })}
              </Text>
            </Group>
            {!!e.guests && (
              <Text c="var(--event-link)" fz={u(13)}>
                {e.guests} {t('events.going')}
              </Text>
            )}
          </Group>
        </Stack>
      </UnstyledButton>
    );
  };
  const row = (
    label: string,
    value: string | undefined,
    empty: string,
    icon: string,
    fn: () => void,
    image?: string
  ) => (
    <UnstyledButton className={css.row} onClick={fn}>
      <span className={css.tile}>
        {image ? <img src={image} alt="" /> : <Icon icon={icon} width="1.4em" />}
      </span>
      <Stack gap={u(2)} miw={0} style={{ flex: 1 }}>
        <Text fz={u(14)} fw={500}>
          {t(label)}
        </Text>
        <Text fz={u(17)} truncate c={value ? 'var(--event-ink)' : 'var(--event-muted)'}>
          {value || t(empty)}
        </Text>
      </Stack>
      <Icon icon="solar:alt-arrow-right-bold" width="1.2em" color="var(--event-muted)" />
    </UnstyledButton>
  );
  const rail = useRef<HTMLDivElement>(null);
  const dateValue = draft.starts ? new Date(draft.starts * 1000) : null;
  const retry = failed && (
    <Button variant="light" color="red" onClick={() => void refresh()}>
      {t('events.retry')}
    </Button>
  );
  const when = event ? date(event) : undefined;
  const hasSpot = !!event && !!(event.x || event.y);
  const [markState, setMarkState] = useState<'idle' | 'pending' | 'done' | 'error'>('idle');
  const [pendingRsvp, setPendingRsvp] = useState<boolean>();
  const going = pendingRsvp ?? Boolean(Number(event?.attending));
  useEffect(() => {
    setMarkState('idle');
  }, [id, screen]);
  useEffect(() => {
    if (markState !== 'done' && markState !== 'error') return;
    const timeout = window.setTimeout(() => setMarkState('idle'), 2500);
    return () => window.clearTimeout(timeout);
  }, [markState]);
  async function mark() {
    if (!event || !hasSpot || markState === 'pending') return;
    setMarkState('pending');
    const result = await fetchNui<{ ok: boolean }>(
      'message:markLocation',
      { x: event.x, y: event.y },
      { ok: true }
    ).catch(() => null);
    setMarkState(result?.ok ? 'done' : 'error');
  }
  async function respond(value: string) {
    if (busy) return;
    const next = value === 'going';
    setPendingRsvp(next);
    try {
      await submit({ action: 'rsvp', id, going: next });
    } finally {
      setPendingRsvp(undefined);
    }
  }
  async function remove() {
    if (
      event &&
      (await openConfirmModal({
        title: t('common.deleteItem', { name: event.title }),
        description: t('events.confirm'),
        confirmLabel: t('common.delete'),
      }))
    )
      void submit({ action: 'delete', id });
  }
  return (
    <PhoneAppPage
      background="var(--event-bg)"
      inlinePadding={16}
      className={css.page}
      footer={
        home && allowed ? (
          <ActionIcon
            className={css.fab}
            size={u(62)}
            radius="xl"
            bg={accent}
            c="black"
            aria-label={t('events.create')}
            onClick={() => edit()}
          >
            <Icon icon="solar:add-circle-linear" width="2em" />
          </ActionIcon>
        ) : editor ? (
          <Box className={css.foot}>
            {saveError && (
              <Text role="alert" c="red" fz={u(14)} mb={u(8)}>
                {t(saveError)}
              </Text>
            )}
            <Button
              fullWidth
              h={u(58)}
              color={accent}
              c="black"
              radius="xl"
              fz={u(17)}
              loading={busy}
              onClick={() => {
                if (!draft.title?.trim()) {
                  flag(true);
                  setSaveError('events.enterTitle');
                } else if (!validStart(draft.starts)) {
                  setSaveError('events.invalidDate');
                  open('when');
                } else void submit({ ...draft, title: draft.title.trim() });
              }}
            >
              {t(draft.id ? 'common.save' : 'events.create')}
            </Button>
          </Box>
        ) : screen === 'detail' && event ? (
          <Box className={css.foot}>
            {event.mine ? (
              <Group gap={u(10)} wrap="nowrap">
                <ActionIcon
                  size={u(58)}
                  radius="xl"
                  className={css.delete}
                  aria-label={t('common.delete')}
                  onClick={remove}
                >
                  <Icon icon="solar:trash-bin-trash-bold" width="1.4em" />
                </ActionIcon>
                {allowed && (
                  <Button
                    flex={1}
                    h={u(58)}
                    color={accent}
                    c="black"
                    radius="xl"
                    fz={u(17)}
                    leftSection={<Icon icon="solar:pen-bold" width="1.2em" />}
                    onClick={() => edit(event)}
                  >
                    {t('events.editEvent')}
                  </Button>
                )}
              </Group>
            ) : (
              <OffsetSegmentedControl
                fullWidth
                className={css.rsvp}
                data-going={going || undefined}
                aria-busy={busy}
                transitionDuration={180}
                value={going ? 'going' : 'not'}
                onChange={respond}
                data={[
                  {
                    value: 'going',
                    label: (
                      <Group gap={u(8)} justify="center" wrap="nowrap">
                        <Icon icon="solar:check-circle-bold" width="1.25em" />
                        {t('events.join')}
                      </Group>
                    ),
                  },
                  {
                    value: 'not',
                    label: (
                      <Group gap={u(8)} justify="center" wrap="nowrap">
                        <Icon icon="solar:close-circle-bold" width="1.25em" />
                        {t('events.leave')}
                      </Group>
                    ),
                  },
                ]}
              />
            )}
          </Box>
        ) : undefined
      }
    >
      <Stack gap={u(14)} pb={u(editor || screen === 'detail' ? 110 : 76)}>
        <Group justify="space-between" wrap="nowrap">
          {home ? (
            <Text c="var(--event-link)" fw={600} fz={u(15)}>
              {days[0].toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
              })}
            </Text>
          ) : editor ? (
            <Group gap={u(14)} wrap="nowrap">
              {action('common.close', 'mingcute:close-line', nav.back)}
              <Text fw={600} fz={u(22)}>
                {t(draft.id ? 'common.edit' : 'events.new')}
              </Text>
            </Group>
          ) : (
            <BackButton onClick={nav.back} />
          )}
          {home ? (
            <Group gap={u(8)}>
              {action('events.mine', 'solar:ticket-bold', () => nav.push('mine'))}
              {action('common.search', 'solar:magnifer-linear', () => nav.push('search'))}
            </Group>
          ) : editor || screen === 'detail' ? null : (
            <Text fw={600}>
              {t(
                screen === 'search'
                  ? 'common.search'
                  : screen === 'mine'
                    ? 'events.mine'
                    : 'apps.events'
              )}
            </Text>
          )}
          {!home && !editor && screen !== 'detail' && <Box w={u(44)} />}
        </Group>
        {retry}
        {home && (
          <>
            <Text fz={u(46)} fw={300} lh={1} lts="-0.035em">
              {t('apps.events')}
            </Text>
            <PhoneScrollArea
              type="never"
              scrollbars="x"
              viewportRef={rail}
              onWheel={(e) => {
                if (rail.current) rail.current.scrollLeft += e.deltaY;
              }}
              h={u(92)}
            >
              <Group wrap="nowrap" gap={u(8)} w="max-content">
                {['', ...days.map(dateKey)].map((key, i) => (
                  <UnstyledButton
                    key={key}
                    className={css.day}
                    aria-pressed={key === selected}
                    onClick={() => select(key)}
                  >
                    {i === 0 ? (
                      t('events.all')
                    ) : (
                      <>
                        <Text fz={u(13)}>{day(days[i - 1])}</Text>
                        <Text fz={u(21)} fw={600}>
                          {days[i - 1].getDate()}
                        </Text>
                        <Box
                          h={u(5)}
                          w={u(5)}
                          bg={
                            rows.some((r) => dateKey(date(r)) === key)
                              ? 'currentColor'
                              : 'transparent'
                          }
                          style={{ borderRadius: '50%' }}
                        />
                      </>
                    )}
                  </UnstyledButton>
                ))}
              </Group>
            </PhoneScrollArea>
          </>
        )}
        {screen === 'search' && (
          <TextInput
            radius="xl"
            placeholder={t('common.search')}
            value={query}
            onChange={(e) => search(e.currentTarget.value)}
          />
        )}
        {screen === 'mine' && allowed && (
          <Button color={accent} c="black" radius="xl" onClick={() => edit()}>
            {t('events.create')}
          </Button>
        )}
        {screen !== 'detail' && !editor && (
          <>
            {!visible.length && (
              <Stack align="center" mt={u(80)} c="var(--event-muted)">
                <Icon icon="solar:ticket-bold" width="4em" />
                <Text>{t('events.empty')}</Text>
              </Stack>
            )}
            {[...groups].map(([key, list]) => (
              <Stack gap={u(10)} key={key}>
                <Group justify="space-between">
                  <Text fw={600}>
                    {key === dateKey(days[0])
                      ? t('calendar.today')
                      : date(list[0]).toLocaleDateString(undefined, {
                          weekday: 'long',
                          month: 'short',
                          day: 'numeric',
                        })}
                  </Text>
                  <Text opacity={0.6}>{list.length}</Text>
                </Group>
                {list.map((e) =>
                  card(
                    {
                      ...e,
                      host: host(e),
                      chip: e.mine
                        ? t('events.hosting')
                        : e.attending
                          ? t('events.going')
                          : undefined,
                    },
                    () => {
                      show(e.id);
                      nav.push('detail');
                    }
                  )
                )}
              </Stack>
            ))}
          </>
        )}
        {editor && (
          <>
            {card({
              ...draft,
              chip: t('events.hosting'),
              host: t('events.you'),
              avatar,
              placeholder: !draft.title?.trim(),
            })}
            <TextInput
              error={missing}
              label={t('events.titleLabel')}
              placeholder={t(missing ? 'events.enterTitle' : 'events.titlePlaceholder')}
              maxLength={120}
              value={draft.title ?? ''}
              onChange={(e) => {
                flag(false);
                change({ ...draft, title: e.currentTarget.value });
              }}
            />
            <Box className={css.group}>
              {row(
                'events.when',
                dateValue?.toLocaleString(undefined, {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                }),
                'events.setWhen',
                'solar:calendar-bold',
                () => open('when')
              )}
              {row(
                'events.location',
                draft.place,
                'events.setPlace',
                'solar:map-point-bold',
                openPicker
              )}
              {row(
                'events.coverLabel',
                draft.cover && t('events.changeCover'),
                'events.addCover',
                'solar:gallery-bold',
                () => open('gallery'),
                draft.cover
              )}
            </Box>
            <Textarea
              label={t('events.about')}
              placeholder={t('events.aboutPlaceholder')}
              maxLength={500}
              autosize
              minRows={3}
              value={draft.details ?? ''}
              onChange={(e) => change({ ...draft, details: e.currentTarget.value })}
            />
          </>
        )}
        {screen === 'detail' && event && when && (
          <>
            <Box className={css.show}>
              <Box className={css.showCover} data-image={!!event.cover || undefined}>
                {event.cover ? (
                  <>
                    <img src={event.cover} alt="" />
                    <span className={css.coverTag}>
                      <b>{when.getDate()}</b>
                      {month(when)} · {time(when)}
                    </span>
                  </>
                ) : (
                  <Stack gap={0} align="center">
                    <Text c="var(--event-link)" tt="uppercase" fw={600} fz={u(15)}>
                      {when.toLocaleDateString(undefined, { month: 'long' })}
                    </Text>
                    <Text fz={u(76)} fw={700} lh={1}>
                      {when.getDate()}
                    </Text>
                    <Text opacity={0.75} fz={u(15)}>
                      {when.toLocaleDateString(undefined, { weekday: 'long' })} · {time(when)}
                    </Text>
                  </Stack>
                )}
              </Box>
              <Stack gap={u(8)} p={u(20)} className={css.showAdmit}>
                {!!(event.mine || event.attending) && (
                  <span className={css.chip}>
                    {t(event.mine ? 'events.hosting' : 'events.going')}
                  </span>
                )}
                <Text fw={600} fz={u(32)} lh={1.15}>
                  {event.title}
                </Text>
                {event.place && (
                  <Group gap={u(6)} wrap="nowrap" c="var(--event-muted)">
                    <Icon icon="solar:map-point-bold" width="1em" />
                    <Text truncate fz={u(15)}>
                      {event.place}
                    </Text>
                  </Group>
                )}
              </Stack>
            </Box>
            <Box className={css.group}>
              <Box className={css.info}>
                <span className={css.tile}>
                  <Icon icon="solar:calendar-bold" width="1.4em" />
                </span>
                <Stack gap={0} miw={0} style={{ flex: 1 }}>
                  <Text fw={600} fz={u(16)}>
                    {when.toLocaleDateString(undefined, {
                      weekday: 'long',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </Text>
                  <Text fz={u(14)} c="var(--event-muted)">
                    {time(when)}
                  </Text>
                </Stack>
              </Box>
              <Box className={css.info}>
                <span className={css.tile}>
                  <Icon icon="solar:map-point-bold" width="1.4em" />
                </span>
                <Stack gap={0} miw={0} style={{ flex: 1 }}>
                  <Text fw={600} fz={u(16)} truncate>
                    {event.place || t('events.location')}
                  </Text>
                  <Text fz={u(14)} c="var(--event-muted)">
                    {t('events.location')}
                  </Text>
                </Stack>
                {hasSpot && (
                  <UnstyledButton
                    className={css.markBtn}
                    onClick={mark}
                    disabled={markState === 'pending'}
                    aria-live="polite"
                  >
                    <Icon
                      icon={
                        markState === 'done'
                          ? 'solar:check-circle-bold'
                          : 'solar:map-arrow-right-bold'
                      }
                      width="1.1em"
                    />
                    {t(
                      markState === 'done'
                        ? 'maps.marked'
                        : markState === 'error'
                          ? 'common.retry'
                          : 'events.mark'
                    )}
                  </UnstyledButton>
                )}
              </Box>
              {markState === 'error' && (
                <Text role="alert" c="red" px="md" size="xs">
                  {t('maps.failed')}
                </Text>
              )}
              {hasSpot && (
                <UnstyledButton
                  className={css.mapPreview}
                  aria-label={t('events.mark')}
                  disabled={markState === 'pending'}
                  onClick={mark}
                >
                  <MapView
                    layer={onIsland(event as Point) ? 'island' : 'streets'}
                    center={event as Point}
                    marker={event as Point}
                    initialZoom={1.6}
                    pins={[]}
                    onMove={() => {}}
                    onPick={() => {}}
                  />
                </UnstyledButton>
              )}
              <Box className={css.info}>
                <Avatar src={event.mine ? avatar : event.avatar} name={host(event)} size={u(46)} />
                <Stack gap={0} miw={0}>
                  <Text fw={600} fz={u(16)} truncate>
                    {host(event)}
                  </Text>
                  <Text fz={u(14)} c="var(--event-muted)">
                    {t('events.host')}
                  </Text>
                </Stack>
              </Box>
            </Box>
            {event.details && (
              <Box className={css.field}>
                <Text className={css.label}>{t('events.about')}</Text>
                <Text fz={u(16)} style={{ whiteSpace: 'pre-wrap' }}>
                  {event.details}
                </Text>
              </Box>
            )}
            <UnstyledButton
              className={css.field + ' ' + css.guestRow}
              onClick={() => submit({ action: 'guests', id })}
            >
              <Stack gap={u(2)} style={{ flex: 1 }}>
                <Text className={css.label}>{t('events.guests')}</Text>
                <Text fw={600} fz={u(22)}>
                  {event.guests} {t('events.going')}
                </Text>
              </Stack>
              <span className={css.tile}>
                <Icon icon="solar:alt-arrow-right-bold" width="1.2em" />
              </span>
            </UnstyledButton>
          </>
        )}
      </Stack>
      {panel === 'gallery' && (
        <GalleryPicker
          imagesOnly
          immediate
          onClose={() => open(undefined)}
          onAdd={(items) => {
            change({ ...draft, cover: items[0]?.src });
            open(undefined);
          }}
        />
      )}
      <PhoneDrawer
        classNames={{ content: css.sheet }}
        title={
          sheet === 'map'
            ? t('events.setPlace')
            : sheet === 'when'
              ? t('events.setWhen')
              : t('events.guests') + ' · ' + (Array.isArray(names) ? names.length : 0)
        }
        opened={!!panel && panel !== 'gallery'}
        onClose={() => open(undefined)}
        height={u(sheet === 'map' ? 640 : 560)}
      >
        {sheet === 'when' ? (
          <Stack>
            <TextInput
              type="datetime-local"
              aria-label={t('events.when')}
              value={
                dateValue ? dateKey(dateValue) + 'T' + dateValue.toTimeString().slice(0, 5) : ''
              }
              onChange={(e) =>
                change({
                  ...draft,
                  starts: e.currentTarget.value
                    ? Math.floor(Date.parse(e.currentTarget.value) / 1000)
                    : undefined,
                })
              }
            />
            {!validStart(draft.starts) && <Text c="dimmed">{t('events.invalidDate')}</Text>}
            <Button
              color={accent}
              c="black"
              radius="xl"
              disabled={!validStart(draft.starts)}
              onClick={() => {
                setSaveError('');
                open(undefined);
              }}
            >
              {t('common.done')}
            </Button>
          </Stack>
        ) : sheet === 'map' ? (
          <Stack gap={u(12)}>
            <Box className={css.pickMap}>
              <MapView
                center={center}
                layer={onIsland(center) ? 'island' : 'streets'}
                pins={[]}
                marker={spot && { ...spot, label: spot.label ?? t('events.loading') }}
                zoomControls
                onMove={move}
                onPick={pickSpot}
              />
            </Box>
            <Box className={css.pickName}>
              <Icon icon="solar:map-point-bold" width="1.3em" color={accent} />
              <TextInput
                variant="unstyled"
                style={{ flex: 1 }}
                aria-label={t('events.placeName')}
                placeholder={t(spot ? 'events.loading' : 'events.pickHint')}
                maxLength={100}
                disabled={!spot}
                value={placeName}
                onChange={(e) => setPlaceName(e.currentTarget.value)}
              />
            </Box>
            <Button
              h={u(54)}
              color={accent}
              c="black"
              radius="xl"
              disabled={!spot?.label}
              onClick={() => {
                if (spot)
                  change({ ...draft, x: spot.x, y: spot.y, place: placeName.trim() || spot.label });
                open(undefined);
              }}
            >
              {t('common.done')}
            </Button>
          </Stack>
        ) : (
          <Stack gap={u(14)}>
            {event && (
              <Group wrap="nowrap">
                <Avatar src={event.mine ? avatar : event.avatar} name={host(event)} size={u(44)} />
                <Text fw={600} fz={u(16)} style={{ flex: 1 }} truncate>
                  {host(event)}
                </Text>
                <span className={css.chip + ' ' + css.solid}>{t('events.host')}</span>
              </Group>
            )}
            <Text className={css.label}>
              {t('events.guestsCount', { count: Array.isArray(names) ? names.length : 0 })}
            </Text>
            {Array.isArray(names) &&
              names.map((n, i) => (
                <Group key={i} wrap="nowrap">
                  <Avatar src={n.avatar} name={n.guest} size={u(44)} />
                  <Text fw={500} fz={u(16)} style={{ flex: 1 }} truncate>
                    {n.guest}
                  </Text>
                  <span className={css.chip}>{t('events.going')}</span>
                </Group>
              ))}
          </Stack>
        )}
      </PhoneDrawer>
    </PhoneAppPage>
  );
}
