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

const lockState = (h: Home) =>
  h.locked === undefined ? 'unknown' : h.locked ? 'locked' : 'unlocked';
const lockIcon = (h: Home) =>
  h.locked === false ? 'solar:lock-unlocked-bold-duotone' : 'solar:lock-keyhole-bold-duotone';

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
  const [choosing, setChoosing] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [target, setTarget] = useState<number | string>('');
  const version = useRef(0);
  const home = items?.find((h) => h.id === current);
  const chosen = items?.find((h) => h.id === choosing);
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
  // An unknown door state asks which way to go, unless the provider can only toggle.
  function toggle(h: Home) {
    if (h.locked === undefined && !h.toggleOnly) setChoosing(h.id);
    else void run({ action: 'lock', id: h.id, locked: !h.locked });
  }
  async function mark(h: Home) {
    if (!h.coords) return;
    const r = await fetchNui('message:markLocation', h.coords, { ok: true }).catch(() => null);
    notifyAction('homes', h.label, tr(r?.ok ? 'marked' : 'failed'));
  }
  const badge = (h: Home) => (
    <Text className={css.badge} data-owner={h.owner || undefined}>
      {tr(h.apartment ? 'apartment' : h.owner ? 'owner' : 'keyHolder')}
    </Text>
  );
  return (
    <PhoneAppPage className={css.root} inlinePadding={u(23)}>
      {/* The header scrolls with the page and fades under the status bar, like Job. */}
      <Group wrap="nowrap" className={css.header}>
        {current && (
          <BackButton
            onClick={() => {
              setError('');
              back();
            }}
          />
        )}
        <Text flex={1} fw={700} ta={current ? 'center' : 'left'} fz={u(current ? 24 : 34)} truncate>
          {current ? home?.code : tr('title')}
        </Text>
        <PillButton
          aria-label={tr('refresh')}
          icon="solar:refresh-linear"
          disabled={busy}
          onClick={() => run({ action: 'list' })}
        />
      </Group>
      <Stack gap={u(14)} key={current || 'list'}>
        {error && !adding && (
          <Text role="alert" className={css.card} ta="center">
            {tr(error)}
          </Text>
        )}
        {!items ? (
          [1, 2, 3].map((i) => <Skeleton key={i} h={u(112)} radius={u(32)} />)
        ) : home ? (
          <>
            <Box className={css.hero} data-state={lockState(home)}>
              <Group wrap="nowrap" gap={u(16)}>
                <Box className={css.glyph}>
                  <Icon
                    icon={
                      home.apartment
                        ? 'solar:buildings-2-bold-duotone'
                        : 'solar:home-2-bold-duotone'
                    }
                  />
                </Box>
                <Box flex={1} miw={0}>
                  <Text truncate fw={700} fz={u(24)}>
                    {home.label}
                  </Text>
                  <Text className={css.sub} truncate>
                    #{home.number}
                  </Text>
                </Box>
                {badge(home)}
              </Group>
              {!home.apartment && (
                <Stack align="center" gap={u(14)} mt={u(30)}>
                  <UnstyledButton
                    className={css.bigLock}
                    disabled={busy}
                    aria-label={tr('toggle')}
                    aria-pressed={home.locked}
                    onClick={() => toggle(home)}
                  >
                    <Icon icon={lockIcon(home)} />
                  </UnstyledButton>
                  <Text fw={700} fz={u(22)}>
                    {tr(lockState(home))}
                  </Text>
                  <Text className={css.sub}>
                    {home.locked === undefined ? tr('doors') : tr(home.locked ? 'unlock' : 'lock')}
                  </Text>
                </Stack>
              )}
            </Box>
            <SimpleGrid cols={home.apartment ? 1 : 2} spacing={u(14)}>
              <UnstyledButton
                className={css.tile}
                disabled={!home.coords}
                onClick={() => mark(home)}
              >
                <Icon className={css.icon} icon="solar:map-arrow-right-bold-duotone" />
                <Box>
                  <Text fw={600} fz={u(20)}>
                    {tr('location')}
                  </Text>
                  <Text className={css.sub}>{tr(home.coords ? 'waypoint' : 'noPoint')}</Text>
                </Box>
              </UnstyledButton>
              {!home.apartment && (
                <Box className={css.tile}>
                  <Icon className={css.icon} icon="solar:key-bold-duotone" />
                  <Box>
                    <Text fw={600} fz={u(20)}>
                      {home.residents.length}
                    </Text>
                    <Text className={css.sub}>{tr('residents')}</Text>
                  </Box>
                </Box>
              )}
            </SimpleGrid>
            {!home.apartment && (
              <Box className={css.card}>
                <Group wrap="nowrap" gap={u(14)}>
                  <Text flex={1} fw={700} fz={u(20)}>
                    {tr('keys')}
                  </Text>
                  {home.owner && home.canAdd !== false && (
                    <PillButton
                      icon="solar:user-plus-bold"
                      disabled={busy}
                      onClick={() => {
                        setError('');
                        setTarget('');
                        setAdding(true);
                      }}
                    >
                      {tr('add')}
                    </PillButton>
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
            <Group key={item.id} className={css.row} data-state={lockState(item)} wrap="nowrap">
              <UnstyledButton className={css.open} onClick={() => push(item.id)}>
                <Group wrap="nowrap" gap={u(16)}>
                  <Box className={css.glyph}>
                    <Icon
                      icon={
                        item.apartment
                          ? 'solar:buildings-2-bold-duotone'
                          : 'solar:home-2-bold-duotone'
                      }
                    />
                  </Box>
                  <Box flex={1} miw={0}>
                    <Text truncate fw={700} fz={u(21)}>
                      {item.label}
                    </Text>
                    <Text className={css.sub} truncate>
                      {item.code} · #{item.number}
                    </Text>
                    {badge(item)}
                  </Box>
                </Group>
              </UnstyledButton>
              {!item.apartment && (
                <UnstyledButton
                  className={css.lock}
                  disabled={busy}
                  aria-label={tr('toggle') + ': ' + item.label}
                  aria-pressed={item.locked}
                  onClick={() => toggle(item)}
                >
                  <Icon icon={lockIcon(item)} />
                </UnstyledButton>
              )}
            </Group>
          ))
        ) : (
          !error && (
            <Stack className={css.card} align="center" gap={u(10)}>
              <Icon className={css.icon} icon="solar:home-smile-angle-bold-duotone" />
              <Text ta="center">{tr('empty')}</Text>
            </Stack>
          )
        )}
      </Stack>
      <PhoneDrawer opened={!!chosen} onClose={() => setChoosing(undefined)} title={tr('doors')}>
        <Group grow>
          {[true, false].map((locked) => (
            <Button
              key={String(locked)}
              radius="xl"
              disabled={busy}
              onClick={() => {
                setChoosing(undefined);
                if (chosen) void run({ action: 'lock', id: chosen.id, locked });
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
