import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Avatar,
  Box,
  Button,
  Group,
  NumberInput,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  UnstyledButton,
} from '@mantine/core';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { useStackNav } from '../../../hooks/useStackNav';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { phoneLength as u } from '../../../theme/theme';
import { fetchNui } from '../../../utils/fetchNui';
import { notifyAction } from '../../../utils/notify';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PhoneDrawer } from '../../PhoneDrawer/PhoneDrawer';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { useAppActive, useAppStatusBar } from '../appActive';
import { request, type Home, type Request } from './api';
import css from './Homes.module.css';

function Property({ home }: { home: Home }) {
  return (
    <Group wrap="nowrap" gap={u(18)} w="100%">
      <Icon
        className={css.icon}
        icon={home.apartment ? 'solar:buildings-2-bold-duotone' : 'solar:home-2-bold-duotone'}
      />
      <Box flex={1} miw={0}>
        <Text truncate fw={600} fz={u(20)}>
          {home.label}
        </Text>
        <Text className={css.sub} truncate>
          ({home.code})
        </Text>
      </Box>
      <Text className={css.sub} maw="28%" truncate>
        #{home.number}
      </Text>
    </Group>
  );
}

export default function Homes() {
  useAppStatusBar();
  const active = useAppActive();
  const { t } = useLocales();
  const tr = (key: string) => t('homes.' + key);
  const { openConfirmModal } = usePhoneModal();
  const { current, push, back } = useStackNav<string | null>(null);
  const [items, setItems] = useState<Home[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [choosingLock, setChoosingLock] = useState(false);
  const [adding, setAdding] = useState(false);
  const [target, setTarget] = useState<number | string>('');
  const version = useRef(0);
  const home = items?.find((h) => h.id === current);
  const run = useCallback(
    async (data: Request) => {
      const id = ++version.current;
      setBusy(true);
      setError('');
      const result = await request(data);
      if (version.current !== id) return;
      setBusy(false);
      if (result.error || !result.homes) {
        if (data.action === 'list' || result.error === 'denied') setItems([]);
        setError(result.error || 'failed');
        if (result.error === 'denied') setAdding(false);
        return;
      }
      setItems(Array.isArray(result.homes) ? result.homes : []);
      setAdding(false);
      if (result.pending) notifyAction('homes', t('apps.homes'), t('homes.pending'));
    },
    [t]
  );
  useEffect(() => {
    if (!active) return;
    void run({ action: 'list' });
    return () => {
      version.current++;
    };
  }, [active, run]);
  useNuiEvent('homes:refresh', () => {
    if (active && !busy && !adding) void run({ action: 'list' });
  });
  async function mark() {
    if (!home?.coords) return;
    const r = await fetchNui('message:markLocation', home.coords, { ok: true }).catch(() => null);
    notifyAction('homes', home.label, tr(r?.ok ? 'marked' : 'failed'));
  }
  const status = home?.locked === undefined ? 'unknown' : home.locked ? 'locked' : 'unlocked';
  const refresh = (
    <PillButton
      aria-label={tr('refresh')}
      icon="solar:refresh-linear"
      disabled={busy}
      onClick={() => run({ action: 'list' })}
    />
  );
  return (
    <PhoneAppPage
      className={css.root}
      style={{ '--home-image': 'url(./img/backgrounds/sy_monsoon.webp)' }}
      inlinePadding={u(23)}
      header={
        <Group wrap="nowrap" className={css.header}>
          {current && (
            <BackButton
              onClick={() => {
                setError('');
                back();
              }}
            />
          )}
          <Text
            flex={1}
            fw={600}
            ta={current ? 'center' : 'left'}
            fz={u(current ? 24 : 32)}
            truncate
          >
            {home?.label || tr('title')}
          </Text>
          {refresh}
        </Group>
      }
    >
      <Stack gap={u(12)} key={current || 'list'}>
        {error && !adding && (
          <Text role="alert" className={css.card} ta="center">
            {tr(error)}
          </Text>
        )}
        {!items ? (
          [1, 2, 3].map((i) => <Skeleton key={i} h={u(96)} radius={u(32)} />)
        ) : home ? (
          <>
            <Box className={css.card}>
              <Property home={home} />
            </Box>
            <SimpleGrid cols={home.apartment ? 1 : 2} spacing={u(12)}>
              {!home.apartment && (
                <UnstyledButton
                  className={css.tile}
                  disabled={busy}
                  aria-label={tr('toggle')}
                  aria-pressed={home.locked}
                  onClick={() => {
                    if (home.locked === undefined && !home.toggleOnly) setChoosingLock(true);
                    else void run({ action: 'lock', id: home.id, locked: !home.locked });
                  }}
                >
                  <Icon
                    className={css.icon}
                    icon={
                      home.locked === false
                        ? 'solar:lock-unlocked-bold-duotone'
                        : 'solar:lock-keyhole-bold-duotone'
                    }
                  />
                  <Box>
                    <Text fw={600} fz={u(20)}>
                      {tr('doors')}
                    </Text>
                    <Text className={css.sub}>{tr(status)}</Text>
                  </Box>
                </UnstyledButton>
              )}
              <UnstyledButton className={css.tile} disabled={!home.coords} onClick={mark}>
                <Icon className={css.icon} icon="solar:map-point-bold-duotone" />
                <Box>
                  <Text fw={600} fz={u(20)}>
                    {tr('location')}
                  </Text>
                  <Text className={css.sub}>{tr(home.coords ? 'mark' : 'noPoint')}</Text>
                </Box>
              </UnstyledButton>
            </SimpleGrid>
            {!home.apartment && (
              <Box className={css.card}>
                <Group wrap="nowrap" gap={u(14)}>
                  <Icon className={css.icon} icon="solar:users-group-rounded-bold-duotone" />
                  <Box flex={1}>
                    <Text fw={600} fz={u(20)}>
                      {tr('residents')}
                    </Text>
                    <Text className={css.sub}>{home.residents.length}</Text>
                  </Box>
                  {home.owner && home.canAdd !== false && (
                    <Button
                      className={css.add}
                      disabled={busy}
                      radius={u(18)}
                      onClick={() => {
                        setError('');
                        setTarget('');
                        setAdding(true);
                      }}
                    >
                      {tr('add')}
                    </Button>
                  )}
                </Group>
                <Stack className={css.people} gap={u(18)}>
                  {home.residents.map((r) => {
                    const role = tr(r.owner ? 'owner' : 'resident');
                    return (
                      <Group key={r.key} wrap="nowrap" gap={u(14)}>
                        <Avatar
                          src={r.avatar}
                          size={u(46)}
                          color="indigo"
                          radius="xl"
                          name={r.name || role}
                        />
                        <Box miw={0} flex={1}>
                          <Text truncate fw={600}>
                            {r.name || role}
                          </Text>
                          <Text className={css.sub}>{role}</Text>
                        </Box>
                        {home.owner && !r.owner && r.removable !== false && (
                          <ActionIcon
                            radius="xl"
                            color="gray"
                            variant="light"
                            size={u(34)}
                            aria-label={tr('remove') + ' ' + (r.name || role)}
                            disabled={busy}
                            onClick={async () => {
                              if (
                                await openConfirmModal({
                                  title: tr('remove'),
                                  description: t('homes.confirm', { name: r.name || role }),
                                  confirmLabel: tr('remove'),
                                  danger: true,
                                })
                              )
                                void run({ action: 'remove', id: home.id, key: r.key });
                            }}
                          >
                            <Icon icon="solar:close-circle-bold" />
                          </ActionIcon>
                        )}
                      </Group>
                    );
                  })}
                </Stack>
              </Box>
            )}
          </>
        ) : items.length ? (
          items.map((item) => (
            <UnstyledButton
              className={css.card}
              key={item.id}
              onClick={() => {
                if (current) back();
                push(item.id);
              }}
            >
              <Property home={item} />
            </UnstyledButton>
          ))
        ) : (
          !error && (
            <Text className={css.card} ta="center">
              {tr('empty')}
            </Text>
          )
        )}
      </Stack>
      <PhoneDrawer
        opened={choosingLock && !!home}
        onClose={() => setChoosingLock(false)}
        title={tr('doors')}
      >
        <Group grow>
          {[true, false].map((locked) => (
            <Button
              key={String(locked)}
              radius="xl"
              disabled={busy}
              onClick={() => {
                setChoosingLock(false);
                if (home) void run({ action: 'lock', id: home.id, locked });
              }}
            >
              {tr(locked ? 'lock' : 'unlock')}
            </Button>
          ))}
        </Group>
      </PhoneDrawer>
      <PhoneDrawer
        opened={adding && !!home?.owner}
        onClose={() => {
          if (!busy) {
            setAdding(false);
            setError('');
          }
        }}
        title={tr('addTitle')}
        description={tr('hint')}
      >
        <Stack>
          <NumberInput
            value={target}
            label={tr('player')}
            min={1}
            allowDecimal={false}
            onChange={setTarget}
          />
          {error && (
            <Text c="red" role="alert">
              {tr(error)}
            </Text>
          )}
          <Button
            radius="xl"
            loading={busy}
            disabled={!Number.isSafeInteger(target) || Number(target) < 1}
            onClick={() => home && run({ action: 'add', id: home.id, target: Number(target) })}
          >
            {tr('add')}
          </Button>
        </Stack>
      </PhoneDrawer>
    </PhoneAppPage>
  );
}
