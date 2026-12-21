import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Button, Group, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { BackButton } from '../../PillButton/PillButton';
import MessageAvatar from '../Message/MessageAvatar';
import { framez, previewId, samplePeople, type Identity, type Person, type Profile } from './api';
import classes from './Framez.module.css';

export const colors = { public: '#0085ff', company: '#efbc27', government: '#98c4e6' };
export function Name({ person }: { person: Identity }) {
  return (
    <Group gap={u(4)} wrap="nowrap">
      <Text fw={650} fz={u(16)} truncate>
        {person.username}
      </Text>
      {person.badge && (
        <Icon icon="solar:verified-check-bold" color={colors[person.badge]} fontSize={u(16)} />
      )}
    </Group>
  );
}
export function Row({
  person,
  onClick,
  detail,
  children,
}: {
  person: Person;
  onClick: () => void;
  detail?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Group data-fade-up wrap="nowrap" gap={u(10)}>
      <UnstyledButton flex={1} miw={0} onClick={onClick}>
        <Group gap={u(13)} wrap="nowrap">
          <MessageAvatar name={person.username} src={person.avatar} size={54} />
          <Stack gap={0} miw={0}>
            <Name person={person} />
            <Text truncate fz={u(14)} c="var(--fz-muted)">
              {detail ?? person.displayName ?? person.bio}
            </Text>
          </Stack>
        </Group>
      </UnstyledButton>
      {children}
    </Group>
  );
}

export function Directory({
  onPick,
  children,
}: {
  onPick: (p: Person) => void;
  children?: ReactNode;
}) {
  const { t } = useLocales();
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<Person[]>([]);
  useEffect(() => {
    let active = true;
    const value = query.trim().toLowerCase();
    if (!value) return;
    const timer = setTimeout(async () => {
      const result = await framez<{ people: Person[] }>(
        'search',
        { query: value },
        {
          ok: true,
          people: samplePeople.filter((p) => p.id !== previewId && p.username.startsWith(value)),
        }
      );
      if (active) setPeople(result.people ?? []);
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);
  return (
    <Stack gap={u(16)} px={u(14)} pt={u(6)}>
      <TextInput
        value={query}
        maxLength={20}
        radius="xl"
        leftSection={<Icon icon="solar:magnifer-linear" />}
        placeholder={t('framez.search')}
        aria-label={t('framez.searchPeople')}
        onChange={(e) => setQuery(e.currentTarget.value)}
      />
      {!query.trim() ? (
        children
      ) : people.length ? (
        people.map((p) => <Row key={p.id} person={p} onClick={() => onPick(p)} />)
      ) : (
        <Text ta="center" c="dimmed">
          {t('framez.noResults')}
        </Text>
      )}
    </Stack>
  );
}
export function Follow({ person, refresh }: { person: Person; refresh: () => void }) {
  const { t } = useLocales();
  const [busy, setBusy] = useState(false);
  const following = person.followed || person.requested;
  async function toggle() {
    setBusy(true);
    const result = await framez('follow', { id: person.id, follow: !following }, { ok: true });
    setBusy(false);
    if (!result.ok) return;
    if (import.meta.env.DEV) {
      const p = samplePeople.find((p) => p.id === person.id);
      if (p) p.followed = !following;
    }
    refresh();
  }
  return (
    <Button
      radius="xl"
      h={u(37)}
      miw={u(100)}
      fz={u(14)}
      bg={following ? 'var(--fz-follow)' : 'var(--fz-ink)'}
      c={following ? 'var(--fz-ink)' : 'var(--fz-bg)'}
      loading={busy}
      onClick={toggle}
    >
      {t(
        person.requested ? 'framez.requested' : following ? 'framez.followingBtn' : 'framez.follow'
      )}
    </Button>
  );
}
export type Mode = 'followers' | 'following' | 'requests';
export function Connections({
  profile,
  initial,
  back,
  open,
  refresh,
}: {
  profile: Profile;
  initial: Mode;
  back: () => void;
  open: (id: number) => void;
  refresh: () => void;
}) {
  const { t } = useLocales();
  const [mode, setMode] = useState(initial);
  const [rows, setRows] = useState<Person[]>([]);
  const [more, setMore] = useState(false);
  const [revision, reload] = useState(0);
  const [error, setError] = useState(false);
  const [after, setAfter] = useState(0);
  function reset() {
    setAfter(0);
    reload((n) => n + 1);
    refresh();
  }
  useEffect(() => {
    let active = true;
    const mock = samplePeople.filter(
      (p) =>
        p.id !== profile.id &&
        (mode === 'followers' || (mode === 'following' ? p.followed : p.requested))
    );
    void framez<{ people: Person[]; more: boolean }>(
      'connections',
      { id: profile.id, mode, after },
      { ok: true, people: mock }
    ).then((r) => {
      if (!active) return;
      setError(!r.ok);
      setMore(!!r.more);
      setRows((old) => [...(after ? old : []), ...(r.people ?? [])]);
    });
    return () => {
      active = false;
    };
  }, [mode, revision, after, profile.id]);
  async function decide(id: number, accept: boolean) {
    if ((await framez('approve', { id, accept }, { ok: true })).ok) reset();
  }
  return (
    <Stack h="100%" px={u(18)} gap={u(16)}>
      <Group h={u(46)} justify="space-between">
        <BackButton onClick={back} />
        <Text fw={650} fz={u(18)} truncate>
          {profile.displayName || profile.username}
        </Text>
        <Stack w={u(44)} />
      </Group>
      {initial === 'requests' ? (
        <Text fw={600}>{t('framez.requests')}</Text>
      ) : (
        <OffsetSegmentedControl
          className={classes.segments}
          value={mode}
          onChange={(v) => {
            setRows([]);
            setAfter(0);
            setMode(v as Mode);
          }}
          data={['followers', 'following'].map((value) => ({ value, label: t('framez.' + value) }))}
        />
      )}
      <PhoneScrollArea flex={1} mih={0}>
        <Stack gap={u(16)} px={u(4)} pt={u(12)} className={classes.people}>
          {rows.map((p) => (
            <Row key={p.id} person={p} onClick={() => open(p.id)}>
              {mode === 'requests'
                ? [true, false].map((accept) => (
                    <ActionIcon
                      key={String(accept)}
                      aria-label={t(accept ? 'framez.accept' : 'framez.decline')}
                      variant="subtle"
                      color="gray"
                      onClick={() => decide(p.id, accept)}
                    >
                      <Icon icon={accept ? 'lucide:check' : 'lucide:x'} />
                    </ActionIcon>
                  ))
                : !p.mine && <Follow person={p} refresh={reset} />}
            </Row>
          ))}
          {!rows.length && (
            <Text ta="center" c="dimmed">
              {t(error ? 'framez.errors.failed' : 'framez.noResults')}
            </Text>
          )}
          {more && (
            <Button variant="subtle" onClick={() => setAfter(rows[rows.length - 1].id)}>
              {t('framez.loadMore')}
            </Button>
          )}
        </Stack>
      </PhoneScrollArea>
    </Stack>
  );
}
