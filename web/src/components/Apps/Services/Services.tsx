import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Avatar,
  Box,
  Button,
  Group,
  Menu,
  Rating,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  Textarea,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import { useStackNav } from '../../../hooks/useStackNav';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { CALL_GRADIENT, MESSAGE_GRADIENT, phoneLength as u } from '../../../theme/theme';
import { fetchNui } from '../../../utils/fetchNui';
import { notifyAction } from '../../../utils/notify';
import { digitsOnly } from '../../../utils/phoneNumber';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { PillSwitch } from '../../Switch/PillSwitch';
import { useAppActive } from '../appActive';
import {
  SettingsGlyph,
  SettingsGroup,
  SettingsItem,
  SettingsSection,
} from '../Settings/SettingsList';
import { request, type Business, type Point, type Request, type Result, type Staff } from './api';
import css from './Services.module.css';

type Page = {
  id: 'list' | 'detail' | 'workers' | 'tickets' | 'new' | 'thread';
  job?: string;
  team?: boolean;
  ticket?: number;
};
const date = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const array = <T,>(items?: T[]): T[] => (Array.isArray(items) ? items : []);
const tint = (color: string) => ({ '--c': color }) as CSSProperties;
/** The business icon on its own colour; `size` is in 956-unit phone lengths. */
function Logo({ item, size = 44 }: { item: Business; size?: number }) {
  return (
    <span className={css.logo} style={{ ...tint(item.color), '--s': size } as CSSProperties}>
      <Icon icon={item.icon} />
    </span>
  );
}
export default function Services() {
  const { t } = useLocales();
  const tr = (key: string) => t('services.' + key);
  const { openConfirmModal } = usePhoneModal();
  const active = useAppActive();
  const { current, push, back } = useStackNav<Page>({ id: 'list' });
  const { id, job, team, ticket } = current;
  const [directory, setDirectory] = useState<Result>({});
  const [page, setPage] = useState<Result>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, refresh] = useState(0);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [body, setBody] = useState('');
  const [stars, setStars] = useState(0);
  const [location, setLocation] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const { items, staff } = directory;
  const business = job ? items?.[job] : undefined;
  const thread = page.ticket;
  const messages = array(thread?.messages);
  const mine = staff?.job === job;
  const online = staff?.available && staff.duty;
  const all = Object.values(items ?? {});
  const visible = all.filter(
    (b) =>
      (!category || b.category === category) &&
      (b.name + ' ' + b.category).toLowerCase().includes(query.trim().toLowerCase())
  );
  const count = (b: Business) => array(b.workers).length;
  const callable = (b: Business) => array(b.workers).some((w) => w.phone);
  const title = t('apps.services');
  useEffect(() => {
    setBody('');
    setStars(0);
    setLocation(false);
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
          : id === 'tickets'
            ? { action: 'tickets', job, team }
            : id === 'thread'
              ? { action: 'thread', job, id: ticket }
              : undefined;
      const [dir, data] = await Promise.all([
        id === 'thread' || id === 'new' || id === 'tickets' ? null : request({ action: 'list' }),
        detail ? request(detail) : Promise.resolve<Result>({}),
      ]);
      pending = false;
      if (stopped) return;
      setLoading(false);
      if ((dir && (dir.error || !dir.items)) || data.error) {
        setError('failed');
        setPage({});
        return;
      }
      if (dir) setDirectory(dir);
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
      back();
      push({ id: 'thread', job, ticket: result.id });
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
  async function call(b: Business, worker?: Business['workers'][number]) {
    const target = worker ?? array(b.workers).find((w) => w.phone);
    if (!target?.phone) return;
    const r = await fetchNui(
      'CallContact',
      { ContactData: { name: target.name, number: digitsOnly(target.phone) }, Anonymous: false },
      { CanCall: true, IsOnline: true, InCall: false }
    ).catch(() => null);
    if (!r?.CanCall || !r.IsOnline || r.InCall)
      notifyAction(
        'services',
        title,
        t(
          r?.InCall
            ? 'phone.alreadyInCall'
            : !r?.IsOnline
              ? 'phone.numberOffline'
              : 'phone.unableToCall'
        )
      );
    else if (import.meta.env.DEV) notifyAction('services', title, target.name);
  }
  const state = (key: string, on?: boolean) => (
    <span className={css.state} data-status={key} data-on={on || undefined}>
      {tr(key)}
    </span>
  );

  function dutyCard(s: Staff) {
    const b = items?.[s.job];
    return (
      <div className={css.duty} style={tint(b?.color ?? '#247cf5')}>
        <Group wrap="nowrap" gap={u(12)}>
          {b && <Logo item={b} size={42} />}
          <Box flex={1} miw={0}>
            <Group gap={u(6)} wrap="nowrap">
              <span className={css.dot} data-on={s.duty || undefined} />
              <Text size="xs" fw={700} c="dimmed" tt="uppercase">
                {tr(s.duty ? 'onDuty' : 'offDutyLabel')}
              </Text>
            </Group>
            <Text fw={700} truncate>
              {b?.name}
            </Text>
          </Box>
        </Group>
        {(['available', 'calls'] as const).map((key) => (
          <Group key={key} className={css.row} justify="space-between" wrap="nowrap">
            <Text size="sm" fw={500}>
              {tr(key)}
            </Text>
            <PillSwitch
              aria-label={tr(key)}
              showIndicators={false}
              checked={s.duty && s[key]}
              disabled={busy || !s.duty}
              onChange={() => write({ action: 'preferences', job: s.job, key, value: !s[key] })}
            />
          </Group>
        ))}
        {!s.duty && (
          <Text size="xs" c="dimmed" mt={u(8)}>
            {tr('offDuty')}
          </Text>
        )}
        {online && (
          <Button
            mt={u(12)}
            fullWidth
            radius="xl"
            variant="gradient"
            gradient={MESSAGE_GRADIENT}
            leftSection={<Icon icon="solar:inbox-bold" />}
            onClick={() => push({ id: 'tickets', job: s.job, team: true })}
          >
            {tr('staff')}
          </Button>
        )}
      </div>
    );
  }

  function card(b: Business) {
    const open = !!count(b);
    return (
      <div key={b.job} className={css.card} data-off={!open || undefined} style={tint(b.color)}>
        <UnstyledButton className={css.cardMain} onClick={() => push({ id: 'detail', job: b.job })}>
          <div className={css.cardTop}>
            <Logo item={b} size={56} />
            <span className={css.dot} data-on={open || undefined} />
          </div>
          <Box px={u(12)} pt={u(10)}>
            <Text fw={700} fz={u(15)} lh={1.25} lineClamp={2}>
              {b.name}
            </Text>
            <Group gap={u(6)} wrap="nowrap" mt={u(2)} justify="space-between">
              <Text size="xs" c="dimmed" truncate>
                {b.category}
              </Text>
              <Text size="xs" fw={700} c="yellow.6" style={{ flex: 'none' }}>
                ★ {b.total ? b.rating.toFixed(1) : '–'}
              </Text>
            </Group>
          </Box>
        </UnstyledButton>
        <Group gap={u(8)} p={u(12)} grow wrap="nowrap">
          <Button
            size="xs"
            radius="xl"
            variant="gradient"
            gradient={CALL_GRADIENT}
            disabled={!callable(b)}
            aria-label={tr('call') + ' ' + b.name}
            onClick={() => call(b)}
          >
            <Icon icon="solar:phone-bold" width={24} />
          </Button>
          <Button
            size="xs"
            radius="xl"
            variant="gradient"
            gradient={MESSAGE_GRADIENT}
            aria-label={tr('route') + ' ' + b.name}
            onClick={() => route(b)}
          >
            <Icon icon="solar:map-point-bold" width={24} />
          </Button>
        </Group>
      </div>
    );
  }

  function directoryView() {
    const opened = all.filter(count).length;
    return (
      <>
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Box miw={0}>
            <Text className={css.title}>{title}</Text>
            <Group gap={u(6)} mt={u(4)}>
              <span className={css.dot} data-on={opened > 0 || undefined} />
              <Text size="sm" c="dimmed">
                {opened} {tr('open')}
              </Text>
            </Group>
          </Box>
          {/* Rendered in place so the menu stays inside the phone screen. */}
          <Menu withinPortal={false} position="bottom-end" width={u(200)}>
            <Menu.Target>
              <PillButton icon="solar:widget-bold">
                {category || tr('all')}
                <Icon icon="solar:alt-arrow-down-linear" aria-hidden />
              </PillButton>
            </Menu.Target>
            <Menu.Dropdown>
              {['', ...new Set(all.map((b) => b.category))].map((c) => (
                <Menu.Item
                  key={c || 'all'}
                  onClick={() => setCategory(c)}
                  rightSection={category === c ? <Icon icon="mdi:check" aria-hidden /> : undefined}
                >
                  {c || tr('all')}
                </Menu.Item>
              ))}
            </Menu.Dropdown>
          </Menu>
        </Group>
        <TextInput
          radius="xl"
          leftSection={<Icon icon="solar:magnifer-linear" />}
          value={query}
          aria-label={tr('search')}
          placeholder={tr('search')}
          onChange={(e) => setQuery(e.currentTarget.value)}
        />
        {staff && dutyCard(staff)}
        {[true, false].map((open) => {
          const rows = visible
            .filter((b) => !!count(b) === open)
            .sort((a, b) => a.name.localeCompare(b.name));
          return (
            rows.length > 0 && (
              <SettingsSection
                key={String(open)}
                label={tr(open ? 'open' : 'offline')}
                aside={rows.length}
              >
                <SimpleGrid cols={2} spacing={u(12)}>
                  {rows.map(card)}
                </SimpleGrid>
              </SettingsSection>
            )
          );
        })}
        {!visible.length && (
          <Text ta="center" c="dimmed" py={u(40)}>
            {tr('none')}
          </Text>
        )}
      </>
    );
  }

  function detailView(b: Business) {
    const open = !!count(b);
    const reviews = array(page.reviews);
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
          {mine && online && (
            <SettingsItem
              label={tr('staff')}
              icon={<SettingsGlyph icon="solar:inbox-bold" from="#ffd60a" to="#ff9f0a" />}
              onClick={() => push({ id: 'tickets', job, team: true })}
            />
          )}
          <SettingsItem
            label={tr('tickets')}
            icon={<SettingsGlyph icon="solar:ticket-bold" from="#da8fff" to="#af52de" />}
            onClick={() => push({ id: 'tickets', job })}
          />
          <SettingsItem
            label={tr('new')}
            hint={tr('help')}
            icon={<SettingsGlyph icon="solar:pen-new-square-bold" from="#5be37d" to="#28b04b" />}
            onClick={() => push({ id: 'new', job })}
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

  function content() {
    if (id === 'list') return directoryView();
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
    if (id === 'new')
      return (
        <>
          <div className={css.panel}>
            <Group wrap="nowrap" gap={u(12)} mb={u(14)}>
              <Logo item={business} size={40} />
              <Text fw={700} truncate>
                {business.name}
              </Text>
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
    if (id === 'tickets') {
      const tickets = array(page.tickets);
      return (
        <>
          <Text className={css.title}>{business.name}</Text>
          <Group gap={u(6)}>
            {(['waiting', 'progress', 'closed'] as const).map((s) => (
              <span key={s} className={css.state} data-status={s}>
                {tr(s)} · {tickets.filter((v) => v.status === s).length}
              </span>
            ))}
          </Group>
          {tickets.map((v) => (
            <UnstyledButton
              data-fade-up
              key={v.id}
              className={css.ticket}
              data-status={v.status}
              onClick={() => push({ id: 'thread', job, ticket: v.id, team })}
            >
              <Group justify="space-between" wrap="nowrap">
                {state(v.status)}
                <Text size="xs" c="dimmed">
                  #{v.id} · {date(v.created)}
                </Text>
              </Group>
              <Text my={u(8)} fw={500} lh={1.45} lineClamp={3}>
                {v.description}
              </Text>
              <Group gap={u(6)} wrap="nowrap">
                <Avatar name={team ? v.customer : v.handler} radius="xl" size={u(22)} />
                <Text size="xs" c="dimmed" truncate>
                  {team ? v.customer : v.handler || tr('unassigned')}
                </Text>
              </Group>
            </UnstyledButton>
          ))}
          {!tickets.length && (
            <Text c="dimmed" ta="center" py={u(40)}>
              {tr('emptyTickets')}
            </Text>
          )}
        </>
      );
    }
    if (!thread) return null;
    return (
      <>
        <div className={css.ticket} data-status={thread.status}>
          <Group justify="space-between" wrap="nowrap">
            {state(thread.status)}
            <Text size="xs" c="dimmed">
              {date(thread.created)}
            </Text>
          </Group>
          <Group gap={u(8)} wrap="nowrap" mt={u(10)}>
            <Avatar name={thread.customer} radius="xl" size={u(30)} />
            <Text fw={700} truncate>
              {thread.customer}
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
        disabled={body.trim().length < 5}
        onClick={() => write({ action: 'create', body, location })}
      >
        {tr('send')}
      </Button>
    ) : id === 'tickets' && !team ? (
      <Button
        fullWidth
        h={u(50)}
        radius="xl"
        leftSection={<Icon icon="solar:pen-new-square-bold" />}
        onClick={() => push({ id: 'new', job })}
      >
        {tr('new')}
      </Button>
    ) : null;
  return (
    <PhoneAppPage
      key={id}
      className={css.page}
      viewportRef={viewport}
      bottomInset={footer ? (review ? 112 : 84) : 36}
      header={
        id !== 'list' && (
          <Group py="xs" justify="space-between" wrap="nowrap">
            <BackButton
              label={id === 'thread' ? '#' + ticket : tr(id === 'tickets' && team ? 'staff' : id)}
              onClick={back}
            />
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
        )
      }
      footer={footer && <Box className={css.footer}>{footer}</Box>}
    >
      <Stack gap={u(14)}>
        {error && (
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
        )}
        {loading ? (
          <SimpleGrid cols={2} spacing={u(12)}>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} height={u(190)} radius={u(22)} />
            ))}
          </SimpleGrid>
        ) : (
          content()
        )}
      </Stack>
    </PhoneAppPage>
  );
}
