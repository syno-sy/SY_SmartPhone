import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Avatar,
  Box,
  Button,
  Chip,
  Group,
  Rating,
  Select,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  Textarea,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { useStackNav } from '../../../hooks/useStackNav';
import { useStaffCall } from '../../../hooks/useStaffCall';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { updatePhoneUiConfig, usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';
import { CALL_GRADIENT, MESSAGE_GRADIENT, phoneLength as u } from '../../../theme/theme';
import { fetchNui } from '../../../utils/fetchNui';
import { notifyAction } from '../../../utils/notify';
import OffsetSegmentedControl, {
  SegmentLabel,
} from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { PillSwitch } from '../../Switch/PillSwitch';
import { useAppActive } from '../appActive';
import AppTemplate, { createAppTabs } from '../AppTemplate';
import {
  SettingsGlyph,
  SettingsGroup,
  SettingsItem,
  SettingsSection,
} from '../Settings/SettingsList';
import {
  request,
  type Business,
  type Point,
  type Request,
  type Result,
  type Staff,
  type Ticket,
} from './api';
import css from './Services.module.css';

type Page = {
  id: 'home' | 'detail' | 'workers' | 'new' | 'thread';
  job?: string;
  ticket?: number;
};
type Home = Result & { mine?: Ticket[]; queue?: Ticket[] };
const date = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const array = <T,>(items?: T[]): T[] => (Array.isArray(items) ? items : []);
const tint = (color: string) => ({ '--c': color }) as CSSProperties;
const STATUSES = ['waiting', 'progress', 'closed'] as const;
/** The business icon on its own colour; `size` is in 956-unit phone lengths. */
function Logo({ item, size = 44 }: { item?: Business; size?: number }) {
  return (
    <span
      className={css.logo}
      style={{ ...tint(item?.color ?? '#8e8e93'), '--s': size } as CSSProperties}
    >
      <Icon icon={item?.icon ?? 'solar:case-round-bold'} />
    </span>
  );
}
export default function Services() {
  const { t } = useLocales();
  const tr = (key: string) => t('services.' + key);
  const { openConfirmModal } = usePhoneModal();
  const { servicesFavourites } = usePhoneUiConfigStore();
  const active = useAppActive();
  const { current, push, back } = useStackNav<Page>({ id: 'home' });
  const { id, job, ticket } = current;
  const [directory, setDirectory] = useState<Home>({});
  const [page, setPage] = useState<Result>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, refresh] = useState(0);
  useNuiEvent('job:refresh', () => refresh((v) => v + 1));
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [shown, setShown] = useState<'active' | 'closed'>('active');
  const [body, setBody] = useState('');
  const [stars, setStars] = useState(0);
  const [location, setLocation] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const { items, staff } = directory;
  const business = job ? items?.[job] : undefined;
  const thread = page.ticket;
  const messages = array(thread?.messages);
  const mine = staff?.job === job;
  const online = !!staff?.available && !!staff.duty;
  const all = Object.values(items ?? {}).sort((a, b) => a.name.localeCompare(b.name));
  const count = (b: Business) => array(b.workers).length;
  const callable = (b: Business) => array(b.workers).some((w) => w.phone);
  const favourite = (b: Business) => servicesFavourites.includes(b.job);
  const title = t('apps.services');
  useEffect(() => {
    setBody('');
    setStars(0);
    setLocation(false);
    setPick(current.id === 'new' ? (current.job ?? null) : null);
    setPage({});
    setLoading(true);
    setError('');
  }, [current]);
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let pending = false;
    async function load() {
      if (pending) return;
      pending = true;
      const detail: Request | undefined =
        id === 'detail'
          ? { action: 'reviews', job }
          : id === 'thread'
            ? { action: 'thread', job, id: ticket }
            : undefined;
      const [dir, data] = await Promise.all([
        id === 'thread' ? null : request({ action: 'list' }),
        detail ? request(detail) : Promise.resolve<Result>({}),
      ]);
      // The home tabs also need your requests and, on duty, the staff queue.
      const s = dir?.staff;
      const [own, queue] =
        id === 'home' && dir?.items
          ? await Promise.all([
              request({ action: 'mine' }),
              s?.duty && s.available
                ? request({ action: 'tickets', job: s.job, team: true })
                : Promise.resolve<Result>({}),
            ])
          : [];
      pending = false;
      if (stopped) return;
      setLoading(false);
      if ((dir && (dir.error || !dir.items)) || data.error || own?.error) {
        setError('failed');
        setPage({});
        return;
      }
      if (dir)
        setDirectory((old) => ({
          ...dir,
          mine: own ? array(own.tickets) : old.mine,
          queue: own ? array(queue?.tickets) : old.queue,
        }));
      setError((old) => (old === 'failed' ? '' : old));
      setPage(data);
    }
    void load();
    const timer = window.setInterval(load, id === 'thread' ? 5000 : 20000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [current, active, version]);
  useEffect(() => {
    if (viewport.current && id === 'thread')
      viewport.current.scrollTop = viewport.current.scrollHeight;
  }, [id, messages.length, loading]);
  async function write(input: Request) {
    if (busy) return;
    setBusy(true);
    setError('');
    const result = await request({ job, ...input });
    setBusy(false);
    if (!result.ok && !result.id) {
      setError(['invalid', 'slow'].includes(result.error || '') ? result.error! : 'failed');
      return;
    }
    setBody('');
    setStars(0);
    if (result.id) {
      notifyAction('services', title, tr('sent'));
      back();
      push({ id: 'thread', job: input.job ?? job, ticket: result.id });
    } else refresh((v) => v + 1);
  }
  async function route(point: Point) {
    const r = await fetchNui(
      'message:markLocation',
      { x: point.x, y: point.y },
      { ok: true }
    ).catch(() => null);
    notifyAction('services', title, tr(r?.ok ? 'marked' : 'failed'));
  }
  const callStaff = useStaffCall('services', title);
  async function call(b: Business, worker?: Business['workers'][number]) {
    const target = worker ?? array(b.workers).find((w) => w.phone);
    if (!target?.phone) return;
    await callStaff(target);
  }
  function star(b: Business) {
    const on = favourite(b);
    updatePhoneUiConfig({
      servicesFavourites: on
        ? servicesFavourites.filter((value) => value !== b.job)
        : [...servicesFavourites, b.job],
    });
    notifyAction('services', title, tr(on ? 'unstarred' : 'starred'));
  }
  const state = (key: string, on?: boolean) => (
    <span className={css.state} data-status={key} data-on={on || undefined}>
      {tr(key)}
    </span>
  );
  const loader = (
    <Stack gap={u(10)}>
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} height={u(86)} radius={u(22)} />
      ))}
    </Stack>
  );
  const retry = error && (
    <Button
      variant="light"
      color="red"
      radius="xl"
      onClick={() => {
        setError('');
        refresh((v) => v + 1);
      }}
    >
      {tr(error)} · {t('common.retry')}
    </Button>
  );
  /** A tab's scrolling body, under the floating dock. */
  const panel = (heading: string, children: React.ReactNode, aside?: React.ReactNode) => (
    <PhoneScrollArea h="100%">
      <Stack gap={u(14)} px={u(16)} pt={u(8)} pb={u(16)}>
        <Box>
          <Text className={css.title}>{heading}</Text>
          {aside}
        </Box>
        {retry}
        {loading && !items ? loader : children}
      </Stack>
    </PhoneScrollArea>
  );

  function card(b: Business) {
    const open = !!count(b);
    const on = favourite(b);
    return (
      <div key={b.job} data-fade-up className={css.item} style={tint(b.color)}>
        <Group gap={u(8)} wrap="nowrap" align="flex-start">
          <UnstyledButton
            className={css.itemMain}
            data-off={!open || undefined}
            onClick={() => push({ id: 'detail', job: b.job })}
          >
            <Logo item={b} size={52} />
            <Box flex={1} miw={0}>
              <Text fw={700} fz={u(16)} truncate>
                {b.name}
              </Text>
              <Group gap={u(6)} wrap="nowrap" mt={u(2)}>
                <span className={css.dot} data-on={open || undefined} />
                <Text size="xs" c="dimmed" truncate>
                  {tr(open ? 'open' : 'offline')} · {b.category}
                </Text>
              </Group>
              <Text size="xs" fw={700} c="yellow.6" mt={u(2)}>
                ★ {b.total ? `${b.rating.toFixed(1)} (${b.total})` : '–'}
              </Text>
            </Box>
          </UnstyledButton>
          <PillButton
            icon={on ? 'solar:star-bold' : 'solar:star-linear'}
            accent={on}
            aria-pressed={on}
            aria-label={tr(on ? 'unstar' : 'star') + ' ' + b.name}
            onClick={() => star(b)}
          />
        </Group>
        <Group gap={u(8)} grow wrap="nowrap" mt={u(12)}>
          <Button
            size="xs"
            h={u(38)}
            radius="xl"
            variant="gradient"
            gradient={CALL_GRADIENT}
            disabled={!callable(b)}
            leftSection={<Icon icon="solar:phone-bold" />}
            aria-label={tr('call') + ' ' + b.name}
            onClick={() => call(b)}
          >
            {tr('call')}
          </Button>
          <Button
            size="xs"
            h={u(38)}
            radius="xl"
            variant="gradient"
            gradient={MESSAGE_GRADIENT}
            leftSection={<Icon icon="solar:map-point-bold" />}
            aria-label={tr('route') + ' ' + b.name}
            onClick={() => route(b)}
          >
            {tr('route')}
          </Button>
        </Group>
      </div>
    );
  }

  function browse() {
    const words = query.trim().toLowerCase();
    const categories = [...new Set(all.map((b) => b.category))];
    const visible = all.filter(
      (b) =>
        (category === 'all' || b.category === category) &&
        (b.name + ' ' + b.category).toLowerCase().includes(words)
    );
    const opened = all.filter(count).length;
    const groups: [string, Business[]][] = [
      ['favourites', visible.filter(favourite)],
      ['open', visible.filter((b) => !favourite(b) && count(b))],
      ['offline', visible.filter((b) => !favourite(b) && !count(b))],
    ];
    return panel(
      title,
      <>
        <TextInput
          radius="xl"
          leftSection={<Icon icon="solar:magnifer-linear" aria-hidden />}
          value={query}
          aria-label={tr('search')}
          placeholder={tr('search')}
          onChange={(e) => setQuery(e.currentTarget.value)}
        />
        {categories.length > 1 && (
          <PhoneScrollArea drag type="never">
            <Chip.Group value={category} onChange={(value) => setCategory(String(value))}>
              <Group gap={u(8)} wrap="nowrap">
                {['all', ...categories].map((c) => (
                  <Chip key={c} value={c} size="sm" color="dark" className={css.chip}>
                    {c === 'all' ? tr('all') : c}
                  </Chip>
                ))}
              </Group>
            </Chip.Group>
          </PhoneScrollArea>
        )}
        {groups.map(
          ([key, rows]) =>
            rows.length > 0 && (
              <SettingsSection key={key} label={tr(key)} aside={rows.length}>
                <Stack gap={u(10)}>{rows.map(card)}</Stack>
              </SettingsSection>
            )
        )}
        {!visible.length && (
          <Text ta="center" c="dimmed" py={u(40)}>
            {tr('none')}
          </Text>
        )}
      </>,
      <Group gap={u(6)} mt={u(4)}>
        <span className={css.dot} data-on={opened > 0 || undefined} />
        <Text size="sm" c="dimmed">
          {opened} {tr('openCount')}
        </Text>
      </Group>
    );
  }

  /** One ticket in a list; staff see the customer, customers the business and handler. */
  function row(v: Ticket, team: boolean) {
    const b = items?.[(team ? staff?.job : v.job) ?? ''];
    const person = team ? v.customer : v.handler;
    return (
      <UnstyledButton
        data-fade-up
        key={`${v.job}-${v.id}`}
        className={css.ticket}
        data-status={v.status}
        onClick={() => push({ id: 'thread', job: b?.job, ticket: v.id })}
      >
        <Group wrap="nowrap" gap={u(12)} align="flex-start">
          {team ? (
            <Avatar name={v.customer} radius="xl" size={u(40)} />
          ) : (
            <Logo item={b} size={40} />
          )}
          <Box flex={1} miw={0}>
            <Group justify="space-between" wrap="nowrap" gap={u(8)}>
              <Text fw={700} size="sm" truncate>
                {team ? v.customer : (b?.name ?? v.job)}
              </Text>
              {state(v.status)}
            </Group>
            <Text size="sm" mt={u(4)} lh={1.45} lineClamp={2}>
              {v.description}
            </Text>
            <Text size="xs" c="dimmed" mt={u(6)} truncate>
              #{v.id} · {date(v.created)}
              {!team && ' · ' + (person || tr('unassigned'))}
            </Text>
          </Box>
        </Group>
      </UnstyledButton>
    );
  }

  function requests() {
    const tickets = array(directory.mine);
    const list = tickets.filter((v) => (shown === 'closed') === (v.status === 'closed'));
    return panel(
      tr('requests'),
      <>
        <OffsetSegmentedControl
          value={shown}
          onChange={(value) => setShown(value as typeof shown)}
          fullWidth
          data={(['active', 'closed'] as const).map((key) => ({
            value: key,
            label: (
              <SegmentLabel
                label={tr(key === 'active' ? 'activeRequests' : 'closed')}
                count={tickets.filter((v) => (key === 'closed') === (v.status === 'closed')).length}
              />
            ),
          }))}
        />
        {list.map((v) => row(v, false))}
        {!list.length && (
          <Stack align="center" gap={u(10)} py={u(40)}>
            <Text c="dimmed" ta="center">
              {tr('emptyTickets')}
            </Text>
            {shown === 'active' && (
              <Button
                radius="xl"
                leftSection={<Icon icon="solar:pen-new-square-bold" />}
                onClick={() => push({ id: 'new' })}
              >
                {tr('new')}
              </Button>
            )}
          </Stack>
        )}
      </>
    );
  }

  function dutyCard(s: Staff) {
    const b = items?.[s.job];
    return (
      <div className={css.duty} style={tint(b?.color ?? '#247cf5')}>
        <Group wrap="nowrap" gap={u(12)}>
          <Logo item={b} size={46} />
          <Box flex={1} miw={0}>
            <Text fw={700} truncate>
              {b?.name}
            </Text>
            <Group gap={u(6)} wrap="nowrap">
              <span className={css.dot} data-on={s.duty || undefined} />
              <Text size="xs" fw={700} c="dimmed" tt="uppercase">
                {tr(s.duty ? 'onDuty' : 'offDutyLabel')}
              </Text>
            </Group>
          </Box>
        </Group>
        {(['duty', 'available', 'calls'] as const).map((key) => (
          <Group key={key} className={css.row} justify="space-between" wrap="nowrap">
            <Text size="sm" fw={500}>
              {tr(key)}
            </Text>
            <PillSwitch
              aria-label={tr(key)}
              showIndicators={false}
              checked={s.duty && s[key]}
              disabled={busy || (key !== 'duty' && !s.duty)}
              onChange={() => write({ action: 'preferences', job: s.job, key, value: !s[key] })}
            />
          </Group>
        ))}
        {!online && (
          <Text size="xs" c="dimmed" mt={u(10)}>
            {tr('offDuty')}
          </Text>
        )}
      </div>
    );
  }

  function staffTab(s: Staff) {
    const queue = array(directory.queue);
    return panel(
      tr('staffTab'),
      <>
        {dutyCard(s)}
        {online && (
          <>
            <SimpleGrid cols={3} spacing={u(8)}>
              {STATUSES.map((key) => (
                <div className={css.stat} key={key} data-status={key}>
                  <Text fw={800} fz={u(20)}>
                    {queue.filter((v) => v.status === key).length}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {tr(key)}
                  </Text>
                </div>
              ))}
            </SimpleGrid>
            <SettingsSection label={tr('queue')} aside={queue.length || undefined}>
              <Stack gap={u(10)}>
                {queue.map((v) => row(v, true))}
                {!queue.length && (
                  <Text c="dimmed" ta="center" py={u(20)}>
                    {tr('emptyTickets')}
                  </Text>
                )}
              </Stack>
            </SettingsSection>
          </>
        )}
      </>
    );
  }

  function detailView(b: Business) {
    const open = !!count(b);
    const reviews = array(page.reviews);
    const on = favourite(b);
    return (
      <>
        <div className={css.hero} style={tint(b.color)}>
          <Logo item={b} size={76} />
          <Text fw={800} fz={u(24)} lh={1.2} ta="center" mt={u(14)}>
            {b.name}
          </Text>
          <Group gap={u(8)} justify="center" mt={u(6)}>
            <Text size="sm" c="dimmed">
              {b.category}
            </Text>
            {state(open ? 'open' : 'offline', open)}
          </Group>
          <SimpleGrid cols={3} spacing={u(8)} mt={u(18)} w="100%">
            {[
              [b.total ? b.rating.toFixed(1) : '–', 'rating'],
              [b.total, 'reviews'],
              [count(b), 'workers'],
            ].map(([value, key]) => (
              <div className={css.stat} key={key}>
                <Text fw={800} fz={u(18)}>
                  {value}
                </Text>
                <Text size="xs" c="dimmed">
                  {tr(String(key))}
                </Text>
              </div>
            ))}
          </SimpleGrid>
          <Group grow gap={u(10)} mt={u(14)} w="100%" wrap="nowrap">
            <Button
              h={u(46)}
              radius="xl"
              variant="gradient"
              gradient={CALL_GRADIENT}
              disabled={!callable(b)}
              leftSection={<Icon icon="solar:phone-bold" />}
              onClick={() => call(b)}
            >
              {tr('call')}
            </Button>
            <Button
              h={u(46)}
              radius="xl"
              variant="gradient"
              gradient={MESSAGE_GRADIENT}
              leftSection={<Icon icon="solar:map-point-bold" />}
              onClick={() => route(b)}
            >
              {tr('route')}
            </Button>
          </Group>
        </div>
        <SettingsGroup>
          <SettingsItem
            label={tr('workers')}
            hint={count(b) + ' ' + tr('available')}
            icon={
              <SettingsGlyph icon="solar:users-group-rounded-bold" from="#64d2ff" to="#0a84ff" />
            }
            onClick={() => push({ id: 'workers', job })}
          />
          {!mine && (
            <SettingsItem
              label={tr('new')}
              hint={tr('help')}
              icon={<SettingsGlyph icon="solar:pen-new-square-bold" from="#5be37d" to="#28b04b" />}
              onClick={() => push({ id: 'new', job })}
            />
          )}
          <SettingsItem
            label={tr(on ? 'unstar' : 'star')}
            icon={<SettingsGlyph icon="solar:star-bold" from="#ffd60a" to="#ff9f0a" />}
            onClick={() => star(b)}
          />
        </SettingsGroup>
        <SettingsSection label={tr('reviews')} aside={reviews.length || undefined}>
          <Stack gap={u(10)}>
            {reviews.map((r) => (
              <div data-fade-up key={r.id} className={css.panel}>
                <Group wrap="nowrap" gap={u(10)}>
                  <Avatar name={r.author} radius="xl" size={u(38)} />
                  <Box flex={1} miw={0}>
                    <Text fw={600} size="sm" truncate>
                      {r.author}
                    </Text>
                    <Rating readOnly size="xs" value={r.stars} />
                  </Box>
                  {!!r.mine && (
                    <ActionIcon
                      aria-label={t('common.delete')}
                      variant="subtle"
                      color="red"
                      radius="xl"
                      onClick={async () => {
                        if (
                          await openConfirmModal({
                            title: tr('remove'),
                            description: tr('confirm'),
                            confirmLabel: t('common.delete'),
                            danger: true,
                          })
                        )
                          void write({ action: 'remove', id: r.id });
                      }}
                    >
                      <Icon icon="solar:trash-bin-trash-bold" />
                    </ActionIcon>
                  )}
                </Group>
                {r.body && (
                  <Text size="sm" mt={u(8)} lh={1.5}>
                    {r.body}
                  </Text>
                )}
              </div>
            ))}
            {!reviews.length && (
              <Text c="dimmed" size="sm" ta="center" py={u(14)}>
                {tr('emptyReviews')}
              </Text>
            )}
          </Stack>
        </SettingsSection>
      </>
    );
  }

  function newView() {
    const chosen = pick ? items?.[pick] : undefined;
    return (
      <>
        <div className={css.panel}>
          <Group wrap="nowrap" gap={u(12)} mb={u(14)}>
            <Logo item={chosen} size={44} />
            <Select
              flex={1}
              radius="xl"
              aria-label={tr('business')}
              placeholder={tr('pickBusiness')}
              value={pick}
              onChange={setPick}
              allowDeselect={false}
              comboboxProps={{ withinPortal: false }}
              data={all
                .filter((b) => b.job !== staff?.job)
                .map((b) => ({ value: b.job, label: b.name }))}
            />
          </Group>
          <Textarea
            label={tr('describe')}
            placeholder={tr('hint')}
            minRows={6}
            autosize
            maxLength={500}
            value={body}
            onChange={(e) => setBody(e.currentTarget.value)}
          />
          <Text ta="right" size="xs" c="dimmed" mt={u(4)}>
            {body.length}/500
          </Text>
        </div>
        <SettingsGroup>
          <SettingsItem
            label={tr('location')}
            hint={tr('locationInfo')}
            icon={<SettingsGlyph icon="solar:map-point-bold" from="#64d2ff" to="#0a84ff" />}
            right={
              <PillSwitch
                aria-label={tr('location')}
                checked={location}
                onChange={(e) => setLocation(e.currentTarget.checked)}
              />
            }
          />
        </SettingsGroup>
      </>
    );
  }

  function content() {
    if (id === 'new') return newView();
    if (!business) return null;
    if (id === 'detail') return detailView(business);
    if (id === 'workers')
      return count(business) ? (
        <SettingsGroup>
          {business.workers.map((w, i) => (
            <SettingsItem
              key={i}
              label={w.name}
              icon={<Avatar name={w.name} radius="xl" size={u(34)} />}
              right={
                <ActionIcon
                  radius="xl"
                  size={u(36)}
                  variant="gradient"
                  gradient={CALL_GRADIENT}
                  aria-label={tr('call') + ' ' + w.name}
                  disabled={!w.phone}
                  onClick={() => call(business, w)}
                >
                  <Icon icon="solar:phone-bold" />
                </ActionIcon>
              }
            />
          ))}
        </SettingsGroup>
      ) : (
        <Text c="dimmed" ta="center" py={u(40)}>
          {tr('emptyWorkers')}
        </Text>
      );
    if (!thread) return null;
    return (
      <>
        <div className={css.ticket} data-status={thread.status}>
          <Group justify="space-between" wrap="nowrap">
            <Group gap={u(8)} wrap="nowrap" miw={0}>
              <Logo item={business} size={30} />
              <Text fw={700} truncate>
                {business.name}
              </Text>
            </Group>
            {state(thread.status)}
          </Group>
          <Group gap={u(8)} wrap="nowrap" mt={u(12)}>
            <Avatar name={thread.customer} radius="xl" size={u(26)} />
            <Text size="sm" fw={600} truncate>
              {thread.customer}
            </Text>
            <Text size="xs" c="dimmed" ml="auto" style={{ flex: 'none' }}>
              {date(thread.created)}
            </Text>
          </Group>
          <Text size="sm" mt={u(8)} lh={1.5}>
            {thread.description}
          </Text>
          {thread.x != null && thread.y != null && (
            <Button
              mt={u(12)}
              size="xs"
              radius="xl"
              variant="gradient"
              gradient={MESSAGE_GRADIENT}
              leftSection={<Icon icon="solar:map-point-bold" />}
              onClick={() => route({ x: thread.x!, y: thread.y! })}
            >
              {tr('mark')}
            </Button>
          )}
        </div>
        {messages.map((m, i) => (
          <Box key={i} className={css.bubble} data-own={!!thread.mine !== !!m.staff}>
            <Text fw={700} size="xs" opacity={0.75}>
              {m.author} {m.staff ? '· ' + tr('agent') : ''}
            </Text>
            <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
              {m.body}
            </Text>
            <Text size="xs" opacity={0.6} ta="right">
              {date(m.created)}
            </Text>
          </Box>
        ))}
        {thread.status === 'closed' && (
          <Text ta="center" c="dimmed" size="sm">
            {tr('closedNotice')}
          </Text>
        )}
      </>
    );
  }
  const review = id === 'detail' && !mine && business;
  const reply = id === 'thread' && thread && thread.status !== 'closed';
  const submit = () =>
    write(review ? { action: 'review', body, stars } : { action: 'reply', body, id: ticket });
  const footer =
    review || reply ? (
      <Stack gap={u(8)}>
        {review && (
          <Group justify="space-between">
            <Text size="sm" fw={600}>
              {tr('yourRating')}
            </Text>
            <Rating
              value={stars}
              onChange={setStars}
              getSymbolLabel={(n) => tr('rating') + ' ' + n}
            />
          </Group>
        )}
        <Group wrap="nowrap" gap={u(8)}>
          <TextInput
            flex={1}
            radius="xl"
            value={body}
            disabled={busy}
            aria-label={tr(review ? 'comment' : 'reply')}
            onChange={(e) => setBody(e.currentTarget.value)}
            placeholder={tr(review ? 'comment' : 'reply')}
            maxLength={500}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && (review ? stars : body.trim()))
                void submit();
            }}
          />
          <ActionIcon
            radius="xl"
            size={u(44)}
            variant="gradient"
            gradient={MESSAGE_GRADIENT}
            aria-label={tr('send')}
            loading={busy}
            disabled={review ? !stars : !body.trim()}
            onClick={submit}
          >
            <Icon icon="solar:arrow-up-linear" />
          </ActionIcon>
        </Group>
      </Stack>
    ) : id === 'new' ? (
      <Button
        fullWidth
        h={u(50)}
        radius="xl"
        loading={busy}
        disabled={!pick || body.trim().length < 5}
        onClick={() => write({ action: 'create', job: pick!, body, location })}
      >
        {tr('send')}
      </Button>
    ) : null;
  const subpage = id !== 'home' && (
    <PhoneAppPage
      key={id}
      className={css.page}
      inlinePadding={16}
      viewportRef={viewport}
      bottomInset={footer ? (review ? 112 : 84) : 36}
      header={
        <Group py="xs" justify="space-between" wrap="nowrap">
          <BackButton label={id === 'thread' ? '#' + ticket : tr(id)} onClick={back} />
          {reply && (
            <PillButton
              disabled={busy}
              onClick={async () => {
                if (
                  await openConfirmModal({
                    title: tr('close'),
                    description: tr('closeInfo'),
                    confirmLabel: tr('close'),
                  })
                )
                  void write({ action: 'close', id: ticket });
              }}
            >
              {tr('close')}
            </PillButton>
          )}
        </Group>
      }
      footer={footer && <Box className={css.footer}>{footer}</Box>}
    >
      <Stack gap={u(14)}>
        {retry}
        {loading ? loader : content()}
      </Stack>
    </PhoneAppPage>
  );
  const open = array(directory.mine).filter((v) => v.status !== 'closed').length;
  const waiting = array(directory.queue).filter((v) => v.status === 'waiting').length;
  return (
    <AppTemplate
      subpage={subpage || undefined}
      hideDock={!!subpage}
      onExitSubpage={back}
      pageProps={{
        className: css.page,
        // A sub-page brings its own PhoneAppPage: no tab padding around it.
        styles: subpage ? { root: { paddingTop: 0 }, content: { padding: 0 } } : undefined,
      }}
      dockAction={{
        icon: 'solar:pen-new-square-bold',
        label: tr('new'),
        onClick: () => push({ id: 'new' }),
      }}
      tabs={createAppTabs([
        {
          label: tr('browse'),
          icon: 'solar:shop-2-bold',
          fullHeight: true,
          panel: browse(),
        },
        {
          label: tr('requests'),
          icon: 'solar:ticket-bold',
          fullHeight: true,
          badge: open || undefined,
          panel: requests(),
        },
        ...(staff
          ? [
              {
                label: tr('staffTab'),
                icon: 'solar:user-id-bold',
                fullHeight: true,
                badge: waiting || undefined,
                panel: staffTab(staff),
              },
            ]
          : []),
      ])}
    />
  );
}
