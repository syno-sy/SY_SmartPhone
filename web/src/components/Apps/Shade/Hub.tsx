import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { Button, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { useAppPoll } from '../../../hooks/useAppPoll';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { phoneLength as u } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import { GlassDock } from '../../Glass/GlassDock';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PillButton } from '../../PillButton/PillButton';
import { clock, dayLabel } from '../Phone/phoneFormat';
import { ACCENT, shade, type Room } from './api';
import { Avatar } from './Avatar';
import css from './Shade.module.css';

type Mode = 'join' | 'create';

/** The join / create sheet: one field, a code or a room name. */
function JoinSheet({ start, done }: { start: Mode; done: (room: Room) => void }) {
  const { t } = useLocales();
  const [mode, setMode] = useState<Mode>(start);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // After the sheet has slid in, so the phone does not scroll to the field.
    const timer = setTimeout(() => field.current?.focus({ preventScroll: true }), 300);
    return () => clearTimeout(timer);
  }, [mode]);
  async function submit() {
    if (busy || !value.trim()) return;
    setBusy(true);
    const r = await shade<{ room: Room }>(
      mode,
      mode === 'join' ? { code: value } : { name: value }
    );
    setBusy(false);
    if (r.ok && r.room) done(r.room);
    else setError(t(r.error ?? 'shade.errors.failed'));
  }
  return (
    <Stack gap={u(16)} pb={u(10)}>
      <OffsetSegmentedControl
        fullWidth
        value={mode}
        onChange={(v) => {
          setMode(v as Mode);
          setValue('');
          setError('');
        }}
        data={[
          { value: 'join', label: t('shade.hub.join') },
          { value: 'create', label: t('shade.hub.create') },
        ]}
      />
      <div className={css.sheetHero}>
        <span className={css.mark}>
          <Icon icon={mode === 'join' ? 'solar:key-bold' : 'solar:users-group-rounded-bold'} />
        </span>
        <Text fw={700} fz={u(19)} mt={u(6)}>
          {t(mode === 'join' ? 'shade.hub.joinTitle' : 'shade.hub.createTitle')}
        </Text>
        <Text fz={u(14)} className={css.muted}>
          {t(mode === 'join' ? 'shade.hub.joinSub' : 'shade.hub.createSub')}
        </Text>
      </div>
      <TextInput
        ref={field}
        size="lg"
        radius="xl"
        className={mode === 'join' ? css.code : undefined}
        value={value}
        maxLength={mode === 'join' ? 6 : 30}
        autoComplete="off"
        placeholder={t(mode === 'join' ? 'shade.hub.codePlaceholder' : 'shade.hub.namePlaceholder')}
        aria-label={t(mode === 'join' ? 'shade.hub.codePlaceholder' : 'shade.hub.namePlaceholder')}
        error={error || undefined}
        onChange={(e) => {
          setValue(e.currentTarget.value);
          setError('');
        }}
        onKeyDown={(e) => e.key === 'Enter' && void submit()}
      />
      <Button
        size="lg"
        radius="xl"
        color={ACCENT}
        loading={busy}
        disabled={!value.trim()}
        onClick={() => void submit()}
      >
        {t(mode === 'join' ? 'shade.hub.joinButton' : 'shade.hub.createButton')}
      </Button>
    </Stack>
  );
}

function Preview({ room }: { room: Room }) {
  const { t } = useLocales();
  if (!room.kind) return <span className={css.preview}>{t('shade.hub.noMessages')}</span>;
  const who = room.handle ? `@${room.handle}: ` : '';
  if (room.kind === 'text')
    return (
      <span className={css.preview}>
        {who}
        {room.body}
      </span>
    );
  const location = room.kind === 'location';
  return (
    <span className={css.preview}>
      {who}
      <Icon icon={location ? 'solar:map-point-bold' : 'solar:gallery-bold'} aria-hidden />
      {t(location ? 'shade.hub.location' : 'shade.hub.photo')}
    </span>
  );
}

export function Hub({
  handle,
  open,
  signedOut,
}: {
  handle: string;
  open: (room: Room) => void;
  signedOut: () => void;
}) {
  const { t } = useLocales();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const { openConfirmModal } = usePhoneModal();
  const [rooms, setRooms] = useState<Room[]>();
  const [query, setQuery] = useState('');
  useAppPoll(
    () => shade<{ rooms: Room[] }>('rooms'),
    'rooms',
    6000,
    (r) => r.rooms && setRooms(r.rooms)
  );
  const today = new Date().toDateString();
  const when = (unix: number) =>
    new Date(unix * 1000).toDateString() === today ? clock(unix) : dayLabel(unix, t);

  function sheet(start: Mode) {
    openDrawer({
      title: t('apps.shade'),
      children: (
        <JoinSheet
          start={start}
          done={(room) => {
            closeDrawer();
            notifyAction(
              'shade',
              t('apps.shade'),
              t(start === 'join' ? 'shade.hub.joined' : 'shade.hub.created', { name: room.name })
            );
            open(room);
          }}
        />
      ),
    });
  }
  async function logout() {
    const ok = await openConfirmModal({
      title: t('shade.hub.logoutTitle'),
      description: t('shade.hub.logoutNote', { handle }),
      confirmLabel: t('shade.hub.logout'),
      danger: true,
    });
    if (ok && (await shade('logout')).ok) signedOut();
  }

  const q = query.trim().toLowerCase();
  const shown = (rooms ?? []).filter(
    (r) => !q || r.name.toLowerCase().includes(q) || r.body?.toLowerCase().includes(q)
  );
  return (
    <PhoneAppPage
      className={css.root}
      background="var(--sh-bg)"
      inlinePadding={0}
      bottomInset={110}
      footer={
        <div className={css.dock}>
          <GlassDock
            tools={[
              {
                icon: 'solar:key-bold',
                label: t('shade.hub.joinCode'),
                onClick: () => sheet('join'),
              },
              {
                icon: 'solar:add-circle-bold',
                label: t('shade.hub.create'),
                onClick: () => sheet('create'),
              },
            ]}
            search={{ value: query, onChange: setQuery, placeholder: t('shade.hub.search') }}
          />
        </div>
      }
    >
      <header className={css.head}>
        <span className={css.mark}>
          <Icon icon="solar:incognito-bold" aria-hidden />
        </span>
        <div className={css.titles}>
          <div className={css.title}>{t('apps.shade')}</div>
          <Text fz={u(13)} className={css.muted} truncate>
            {t('shade.hub.as', { handle })}
          </Text>
        </div>
        <PillButton
          icon="solar:logout-2-bold"
          aria-label={t('shade.hub.logout')}
          onClick={() => void logout()}
        />
      </header>
      {rooms && !shown.length ? (
        <div className={css.empty}>
          <span className={css.emptyIcon}>
            <Icon icon={q ? 'solar:magnifer-linear' : 'solar:users-group-rounded-bold'} />
          </span>
          <Text fw={700} fz={u(17)}>
            {t(q ? 'shade.hub.noResults' : 'shade.hub.emptyTitle')}
          </Text>
          {!q && <Text className={css.muted}>{t('shade.hub.emptySub')}</Text>}
        </div>
      ) : (
        <div className={css.list}>
          {shown.map((room) => (
            <UnstyledButton
              key={room.id}
              className={css.row}
              data-unread={room.unread > 0 || undefined}
              onClick={() => open(room)}
            >
              <Avatar name={room.name} seed={room.id} size={42} />
              <span className={css.rowMain}>
                <span className={css.rowTop}>
                  <span className={css.name}>
                    <span>{room.name}</span>
                    {room.owner && (
                      <Icon
                        icon="solar:crown-bold"
                        className={css.crown}
                        aria-label={t('shade.settings.admin')}
                      />
                    )}
                  </span>
                  <span className={css.time}>{when(room.time)}</span>
                </span>
                <span className={css.rowBottom}>
                  <Preview room={room} />
                  {room.unread > 0 && (
                    <span className={css.count}>{room.unread > 99 ? '99+' : room.unread}</span>
                  )}
                </span>
              </span>
            </UnstyledButton>
          ))}
        </div>
      )}
    </PhoneAppPage>
  );
}
