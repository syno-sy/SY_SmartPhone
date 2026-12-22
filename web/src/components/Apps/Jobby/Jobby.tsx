import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Avatar,
  Box,
  Button,
  Group,
  Loader,
  NumberInput,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { useStaffCall } from '../../../hooks/useStaffCall';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';
import { phoneLength as u } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import { digitsOnly } from '../../../utils/phoneNumber';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PaymentDrawer } from '../../PaymentDrawer/PaymentDrawer';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PhoneDrawer } from '../../PhoneDrawer/PhoneDrawer';
import { useAppActive } from '../appActive';
import AppTemplate from '../AppTemplate';
import { formatMoney as money } from '../Message/attachments';
import { openMessageComposer } from '../Message/composeIntent';
import { request, type Portal, type Request, type Staff } from './api';
import css from './Jobby.module.css';

const amber = '#e8a444',
  muted = 'var(--job-muted, var(--mantine-color-dimmed))';
const date = (stamp: number) =>
  new Date(stamp * 1000).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
type Sheet = 'notices' | 'post' | 'hire' | 'employee' | 'deposit' | 'withdraw';
const status = (m: Staff) => (m.duty ? 'duty' : m.id ? 'online' : 'offline');

export default function Jobby() {
  const { t } = useLocales();
  const tr = (key: string) => t('jobby.' + key);
  const title = t('apps.jobby');
  const call = useStaffCall('jobby', title);
  const { openConfirmModal } = usePhoneModal();
  const { phoneAccount } = usePhoneUiConfigStore();
  const active = useAppActive();
  const [office, setOffice] = useState<Portal>();
  const [state, setState] = useState('loading');
  const [sheet, setSheet] = useState<Sheet>();
  const [selected, select] = useState<Staff>();
  const [filter, setFilter] = useState('all');
  const [limit, setLimit] = useState(25);
  const [headline, setHeadline] = useState('');
  const [body, setBody] = useState('');
  const [amount, setAmount] = useState(0);
  const [pay, setPay] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const version = useRef(0);
  const load = useCallback(async () => {
    const token = ++version.current;
    const r = await request({ action: 'view' }).catch(() => null);
    if (token !== version.current) return;
    if (r && 'job' in r) {
      setOffice({
        ...r,
        team: Array.isArray(r.team) ? r.team : [],
        notices: Array.isArray(r.notices) ? r.notices : [],
        activity: Array.isArray(r.activity) ? r.activity : [],
      });
      setState('ready');
    } else {
      setOffice(undefined);
      setState(r && 'unemployed' in r ? 'unemployed' : 'failed');
    }
  }, []);
  useNuiEvent('job:refresh', () => {
    if (active) {
      setSheet(undefined);
      select(undefined);
      void load();
    }
  });
  useEffect(() => {
    if (!active) return;
    void load();
    return () => {
      version.current++;
    };
  }, [active, load]);
  function open(next?: Sheet) {
    setSheet(next);
    setAmount(0);
    setError('');
    setPay(false);
    setHeadline('');
    setBody('');
  }
  if (!office)
    return (
      <PhoneAppPage className={css.root} background="var(--job-bg)" c="var(--job-text)">
        <Stack align="center" mt={u(140)}>
          {state === 'loading' ? (
            <Loader color={amber} />
          ) : (
            <>
              <Icon icon="solar:case-bold" style={{ fontSize: u(46), color: amber }} />
              <Text fw={700}>{title}</Text>
              <Text ta="center" c={muted}>
                {tr(state)}
              </Text>
              <Button variant="subtle" color={amber} onClick={() => void load()}>
                {tr('refresh')}
              </Button>
            </>
          )}
        </Stack>
      </PhoneAppPage>
    );
  const o = office;
  const team = [...o.team].sort(
    (a, b) =>
      Number(!!b.duty) - Number(!!a.duty) || Number(!!b.id) - Number(!!a.id) || b.grade - a.grade
  );
  const duty = team.filter((m) => m.duty);
  const online = team.filter((m) => m.id);
  const list = filter === 'all' ? team : filter === 'online' ? online : duty;
  const funds = sheet === 'withdraw' ? o.balance : o.bank;
  const transfer = sheet === 'deposit' || sheet === 'withdraw';
  async function run(data: Request) {
    if (busy) return tr('failed');
    setBusy(true);
    setError('');
    try {
      const result = await request({ ...data, job: o.job });
      if (!('ok' in result && result.ok)) throw Error();
      open(data.action === 'post' || data.action === 'delete' ? 'notices' : undefined);
      if (data.action === 'alert') notifyAction('jobby', title, tr('sent'));
      await load();
    } catch {
      const msg = tr('failed');
      if (sheet) setError(msg);
      else notifyAction('jobby', title, msg);
      return msg;
    } finally {
      setBusy(false);
    }
  }
  async function confirm(action: string, name: string, data: Partial<Request> = {}) {
    if (
      await openConfirmModal({
        title: tr(action),
        description: name + ' · ' + tr('confirm'),
        confirmLabel: tr(action),
        danger: true,
      })
    )
      void run({ ...data, action });
  }
  const initials = (o.label.match(/\b\w/g) ?? []).slice(0, 2).join('').toUpperCase();
  const head = (key: string, action?: ReactNode) => (
    <Group className={css.band} wrap="nowrap">
      <Box className={css.badge}>{initials}</Box>
      <Box flex={1} miw={0}>
        <Text className={css.kicker}>{tr(key)}</Text>
        <Text fw={700} fz={u(21)} truncate>
          {o.label}
        </Text>
      </Box>
      {action}
    </Group>
  );
  const page = (content: ReactNode) => (
    <PhoneScrollArea h="100%" className={css.scroll}>
      <Stack className={css.page} gap={u(20)}>
        {content}
      </Stack>
    </PhoneScrollArea>
  );
  const name = (m: Staff) => (
    <Box flex={1} miw={0}>
      <Text fw={600} truncate fz={u(16)}>
        {m.name}
      </Text>
      <Text truncate fz={u(13)} c={muted}>
        {m.role}
      </Text>
    </Box>
  );
  const latest = o.notices[0];
  const home = (go: (value: string) => void) =>
    page(
      <>
        <Box className={css.band}>
          <Group justify="space-between" wrap="nowrap">
            <Box className={css.badge}>{initials}</Box>
            <Group gap={u(2)} wrap="nowrap">
              <Text fz={u(13)} c={muted} truncate>
                {new Date().toLocaleDateString(undefined, {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                })}
              </Text>
              <ActionIcon
                aria-label={tr('refresh')}
                variant="transparent"
                color={amber}
                disabled={busy}
                onClick={() => void load()}
              >
                <Icon icon="solar:refresh-linear" />
              </ActionIcon>
            </Group>
          </Group>
          <Text className={css.kicker} mt={u(22)}>
            {tr('portal')}
          </Text>
          <Text fz={u(30)} fw={750} lh={1.15} mt={u(4)}>
            {o.label}
          </Text>
          <Group gap={u(8)} mt={u(8)} wrap="nowrap">
            <Text fz={u(15)} c={muted} truncate>
              {o.role}
            </Text>
            <span className={css.grade}>
              {tr('grade')} {o.grade}/{o.maxGrade}
            </span>
          </Group>
        </Box>
        <Group wrap="nowrap">
          <Avatar
            size={u(64)}
            radius="lg"
            src={phoneAccount.avatar}
            color={amber}
            className={css.face}
          >
            {o.name[0]}
          </Avatar>
          <Box flex={1} miw={0}>
            <Text truncate fw={700} fz={u(18)}>
              {o.name}
            </Text>
            <Text fz={u(13)} fw={600} c={o.duty ? 'var(--job-green)' : muted} className={css.state}>
              {tr(o.duty ? 'duty' : 'off')}
            </Text>
          </Box>
          <Box ta="right">
            <Text fw={700} fz={u(18)}>
              {money(o.salary)}
            </Text>
            <Text fz={u(12)} c={muted}>
              {tr('paycheck')}
            </Text>
          </Box>
        </Group>
        <SimpleGrid cols={o.boss ? 3 : 2} spacing={u(8)}>
          {[
            ...(o.boss
              ? [
                  {
                    key: 'alert',
                    icon: 'solar:bell-bold',
                    press: () => void run({ action: 'alert' }),
                  },
                ]
              : []),
            { key: 'notices', icon: 'solar:document-text-bold', press: () => open('notices') },
            { key: 'staff', icon: 'solar:users-group-rounded-bold', press: () => go('team') },
          ].map((a) => (
            <UnstyledButton key={a.key} disabled={busy} className={css.action} onClick={a.press}>
              <span className={css.actionIcon}>
                <Icon icon={a.icon} width="1.35em" aria-hidden="true" />
              </span>
              {tr(a.key)}
            </UnstyledButton>
          ))}
        </SimpleGrid>
        <Box>
          <Group justify="space-between" mb={u(12)}>
            <Text fw={700}>
              {tr('shift')} · {duty.length}
            </Text>
            <UnstyledButton onClick={() => go('team')} c="var(--app-accent)">
              {tr('all')}
            </UnstyledButton>
          </Group>
          <Group gap={u(8)}>
            {duty.slice(0, 4).map((m) => (
              <Stack align="center" key={m.id} w="22%" gap={u(3)}>
                <Avatar src={m.self ? phoneAccount.avatar : undefined} color={amber} size={u(50)}>
                  {m.name[0]}
                </Avatar>
                <Text truncate w="100%" ta="center" fz={u(14)}>
                  {m.name.split(' ')[0]}
                </Text>
                <Text truncate w="100%" ta="center" fz={u(12)} c={muted}>
                  {m.role}
                </Text>
              </Stack>
            ))}
            {!duty.length && <Text c={muted}>{tr('empty')}</Text>}
          </Group>
        </Box>
        <Box>
          <Group justify="space-between" mb={u(10)}>
            <Text fw={700}>{tr('latest')}</Text>
            <UnstyledButton c="var(--app-accent)" onClick={() => open('notices')}>
              {tr('view')}
            </UnstyledButton>
          </Group>
          <UnstyledButton className={css.memo} onClick={() => open('notices')}>
            {latest ? (
              <>
                <Text fz={u(12)} c="var(--app-accent)">
                  {date(latest.created)}
                </Text>
                <Text fw={700}>{latest.title}</Text>
                <Text lineClamp={3} c={muted}>
                  {latest.body}
                </Text>
              </>
            ) : (
              tr('noNotices')
            )}
          </UnstyledButton>
        </Box>
        {o.quit && (
          <UnstyledButton className={css.quit} onClick={() => confirm('quit', o.label)}>
            <span className={css.quitIcon}>
              <Icon icon="solar:logout-2-bold" width="1.25em" aria-hidden="true" />
            </span>
            <Box flex={1} miw={0}>
              <Text fw={600}>{tr('quit')}</Text>
              <Text fz={u(13)} c={muted} truncate>
                {o.label}
              </Text>
            </Box>
            <Icon icon="solar:alt-arrow-right-linear" aria-hidden="true" />
          </UnstyledButton>
        )}
      </>
    );
  const teamPage = page(
    <>
      {head(
        'team',
        o.recruit && (
          <Button
            color="var(--app-accent)"
            variant="outline"
            radius="xl"
            onClick={() => open('hire')}
          >
            {tr('hire')}
          </Button>
        )
      )}
      <OffsetSegmentedControl
        value={filter}
        onChange={(v) => {
          setFilter(v);
          setLimit(25);
        }}
        data={['all', 'duty', 'online'].map((value, i) => ({
          value,
          label: tr(value) + ' ' + [team, duty, online][i].length,
        }))}
      />
      <Box>
        <Group c={muted} fz={u(13)}>
          <Box flex={1}>{tr('employee')}</Box>
          {tr('grade')}
          <Box w={u(74)} ta="right">
            {tr('status')}
          </Box>
        </Group>
        {list.slice(0, limit).map((m, i) => (
          <UnstyledButton
            key={m.id ?? 'offline' + i}
            className={css.row}
            disabled={!o.boss || m.self || (!m.id && !m.offline)}
            onClick={() => {
              select(m);
              open('employee');
            }}
          >
            <Avatar size={u(42)} color={amber} src={m.self ? phoneAccount.avatar : undefined}>
              {m.name[0]}
            </Avatar>
            {name(m)}
            <Text>{m.grade}</Text>
            <Text
              ta="right"
              w={u(78)}
              fz={u(13)}
              c={m.duty ? 'var(--job-green)' : m.id ? 'var(--job-blue)' : muted}
            >
              {tr(status(m))}
            </Text>
          </UnstyledButton>
        ))}
        {!list.length && <Text c={muted}>{tr('empty')}</Text>}
      </Box>
      {list.length > limit && (
        <Button variant="subtle" color={amber} onClick={() => setLimit(limit + 25)}>
          {tr('more')}
        </Button>
      )}
    </>
  );
  const vault = page(
    <>
      {head('vault')}
      <Box>
        <Text className={css.kicker}>{tr('available')}</Text>
        <Text fz={u(42)} fw={700}>
          {money(o.balance ?? 0)}
        </Text>
        <Text c={muted}>
          {tr('holder')} · {o.label}
        </Text>
      </Box>
      <SimpleGrid cols={2}>
        {(['deposit', 'withdraw'] as const).map((k) => (
          <Button
            key={k}
            color={amber}
            variant={k === 'deposit' ? 'filled' : 'outline'}
            c={k === 'deposit' ? 'black' : 'var(--app-accent)'}
            radius="xl"
            onClick={() => open(k)}
          >
            {tr(k)}
          </Button>
        ))}
      </SimpleGrid>
      <Box>
        <Text fw={700}>{tr('statement')}</Text>
        {!o.activity?.length && <Text c={muted}>{tr('empty')}</Text>}
        {o.activity?.map((m, i) => (
          <Group key={i} className={css.row} justify="space-between">
            <Box>
              <Text fw={600}>{tr(m.kind)}</Text>
              <Text fz={u(13)} c={muted}>
                {date(m.created)} · {m.actor}
              </Text>
            </Box>
            <Text c={m.amount > 0 ? 'var(--job-green)' : 'var(--job-red)'}>
              {m.amount > 0 ? '+' : '−'}
              {money(Math.abs(m.amount))}
            </Text>
          </Group>
        ))}
      </Box>
    </>
  );
  const member = {
    target: selected?.id,
    offline: selected?.offline,
    name: selected?.name,
    grade: selected?.grade,
  };
  return (
    <AppTemplate
      key={o.job + String(o.boss)}
      defaultTab="home"
      pageProps={{
        className: css.root,
        background: 'var(--job-bg)',
        inlinePadding: 0,
        c: 'var(--job-text)',
      }}
      tabs={[
        {
          value: 'home',
          label: tr('home'),
          icon: 'solar:home-2-bold',
          panel: home,
          fullHeight: true,
        },
        {
          value: 'team',
          label: tr('team'),
          icon: 'solar:users-group-rounded-bold',
          panel: teamPage,
          fullHeight: true,
        },
        ...(o.boss && o.balance !== undefined
          ? [
              {
                value: 'vault',
                label: tr('vault'),
                icon: 'solar:safe-square-bold',
                panel: vault,
                fullHeight: true,
              },
            ]
          : []),
      ]}
    >
      <PhoneDrawer
        opened={!!sheet && !pay}
        onClose={() => {
          if (!busy) open();
        }}
        title={sheet && tr(sheet)}
      >
        <Stack gap="sm">
          {sheet === 'notices' && (
            <>
              {o.boss && (
                <Button color={amber} c="black" onClick={() => open('post')}>
                  {tr('post')}
                </Button>
              )}
              <PhoneScrollArea h={u(405)}>
                <Stack>
                  {!o.notices.length && <Text>{tr('noNotices')}</Text>}
                  {o.notices.map((n) => (
                    <Box key={n.id} style={{ overflowWrap: 'anywhere' }}>
                      <Group justify="space-between">
                        <Text fz={u(13)} c="dimmed">
                          {n.author} · {date(n.created)}
                        </Text>
                        {o.boss && (
                          <ActionIcon
                            aria-label={tr('delete')}
                            color="red"
                            variant="subtle"
                            onClick={() => confirm('delete', n.title, { id: n.id })}
                          >
                            <Icon icon="solar:trash-bin-trash-bold" />
                          </ActionIcon>
                        )}
                      </Group>
                      <Text fw={700}>{n.title}</Text>
                      <Text style={{ whiteSpace: 'pre-wrap' }}>{n.body}</Text>
                    </Box>
                  ))}
                </Stack>
              </PhoneScrollArea>
            </>
          )}
          {sheet === 'post' && (
            <>
              <TextInput
                label={tr('title')}
                maxLength={100}
                value={headline}
                onChange={(e) => setHeadline(e.currentTarget.value)}
              />
              <Textarea
                label={tr('body')}
                maxLength={1500}
                minRows={5}
                value={body}
                onChange={(e) => setBody(e.currentTarget.value)}
              />
              <Button
                color={amber}
                c="black"
                loading={busy}
                disabled={!headline.trim() || !body.trim()}
                onClick={() => run({ action: 'post', title: headline, body })}
              >
                {tr('post')}
              </Button>
            </>
          )}
          {sheet === 'hire' && (
            <>
              <NumberInput
                label={tr('server')}
                description={tr('eligible')}
                min={1}
                allowDecimal={false}
                value={amount || ''}
                onChange={(n) => setAmount(Number(n))}
              />
              <Button
                color={amber}
                c="black"
                loading={busy}
                disabled={!amount}
                onClick={() => run({ action: 'hire', target: amount })}
              >
                {tr('hire')}
              </Button>
            </>
          )}
          {sheet === 'employee' && selected && (
            <>
              <Group>
                <Avatar color={amber}>{selected.name[0]}</Avatar>
                {name(selected)}
                <Text>
                  {tr('grade')} {selected.grade}
                </Text>
              </Group>
              <SimpleGrid cols={2}>
                <Button
                  variant="light"
                  disabled={!selected.phone}
                  onClick={() => {
                    open();
                    openMessageComposer({ targetPhone: digitsOnly(selected.phone!) });
                  }}
                >
                  {tr('message')}
                </Button>
                <Button
                  color="green"
                  variant="light"
                  disabled={!selected.phone}
                  onClick={() => {
                    open();
                    void call(selected);
                  }}
                >
                  {tr('call')}
                </Button>
              </SimpleGrid>
              {o.manage && !selected.boss && selected.grade < o.grade && (
                <>
                  <SimpleGrid cols={2}>
                    {['promote', 'demote'].map((action) => (
                      <Button
                        key={action}
                        color={amber}
                        variant="light"
                        disabled={
                          busy ||
                          (action === 'promote' ? selected.grade + 1 >= o.grade : !selected.grade)
                        }
                        onClick={() => run({ action, ...member })}
                      >
                        {tr(action)}
                      </Button>
                    ))}
                  </SimpleGrid>
                  <Button
                    color="red"
                    variant="light"
                    disabled={busy}
                    onClick={() => confirm('fire', selected.name, member)}
                  >
                    {tr('fire')}
                  </Button>
                </>
              )}
            </>
          )}
          {transfer && (
            <>
              <Text ta="center" fz={u(38)} fw={700}>
                {money(amount)}
              </Text>
              <Text ta="center" c={amount > (funds ?? 0) ? 'red' : 'dimmed'}>
                {tr('available')} · {money(funds ?? 0)}
              </Text>
              <SimpleGrid cols={4}>
                {[100, 500, 1000, 0].map((n) => (
                  <Button
                    key={n}
                    px={0}
                    variant="light"
                    color={amber}
                    onClick={() => setAmount(n || Math.floor(funds ?? 0))}
                  >
                    {n ? money(n) : tr('max')}
                  </Button>
                ))}
              </SimpleGrid>
              <SimpleGrid cols={3} spacing={u(6)}>
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'erase'].map((n) => (
                  <Button
                    key={n}
                    color="gray"
                    variant="light"
                    onClick={() =>
                      setAmount(
                        n === 'clear'
                          ? 0
                          : n === 'erase'
                            ? Math.floor(amount / 10)
                            : Math.min(2000000000, amount * 10 + Number(n))
                      )
                    }
                  >
                    {n.length > 1 ? tr(n) : n}
                  </Button>
                ))}
              </SimpleGrid>
              <Button
                color={amber}
                c="black"
                disabled={!amount || amount > (funds ?? 0) || amount > 2000000000}
                onClick={() => setPay(true)}
              >
                {tr(sheet)} · {money(amount)}
              </Button>
            </>
          )}
          {error && <Text c="red">{error}</Text>}
        </Stack>
      </PhoneDrawer>
      {transfer && (
        <PaymentDrawer
          opened={pay}
          onClose={() => setPay(false)}
          accountName={sheet === 'deposit' ? o.name : o.label}
          source={{ label: tr(sheet === 'deposit' ? 'bank' : 'vault'), balance: funds ?? 0 }}
          items={[{ label: tr(sheet), amount }]}
          onConfirm={() => run({ action: sheet, amount })}
        />
      )}
    </AppTemplate>
  );
}
