import { Fragment, useEffect, useRef, useState } from 'react';
import { Box, Stack, Text, UnstyledButton } from '@mantine/core';
import { useAppPoll } from '../../../hooks/useAppPoll';
import { usePhoneClipboard } from '../../../hooks/usePhoneClipboard';
import { useLocales } from '../../../providers/LocaleProvider';
import { settings as phoneSettings } from '../../../publicConfig';
import { phoneLength as u } from '../../../theme/theme';
import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';
import { notifyAction } from '../../../utils/notify';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { Composer } from '../Framez/Conversation';
import { LocationCard } from '../Message/AttachmentCards';
import { dayLabel } from '../Phone/phoneFormat';
import { shade, shareLocation, type Message, type RoomInfo } from './api';
import { Avatar } from './Avatar';
import { RoomSettings } from './RoomSettings';
import css from './Shade.module.css';

const dayOf = (unix: number) => new Date(unix * 1000).toDateString();

function Body({ m }: { m: Message }) {
  if (m.kind === 'location')
    return (
      <Box className={css.bubble} data-mine={m.mine || undefined} data-card>
        <LocationCard
          content={m.body}
          own={m.mine}
          onMark={(x, y) => void fetchNui('message:markLocation', { x, y }, { ok: true })}
        />
      </Box>
    );
  return (
    <Box
      className={css.bubble}
      data-mine={m.mine || undefined}
      data-media={m.kind !== 'text' || undefined}
    >
      {m.kind === 'video' ? (
        <video src={m.body} controls playsInline />
      ) : m.kind === 'image' ? (
        <img src={m.body} alt="" />
      ) : (
        m.body
      )}
    </Box>
  );
}

/** One room: its messages, newest at the bottom, and the composer. */
export function Room({ room, back }: { room: { id: number; name: string }; back: () => void }) {
  const { t } = useLocales();
  const { copy } = usePhoneClipboard();
  const [rows, setRows] = useState<Message[]>([]);
  const [info, setInfo] = useState<RoomInfo>();
  const [error, setError] = useState('');
  const [settings, setSettings] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const reload = useAppPoll(
    () => shade<{ messages: Message[]; room: RoomInfo }>('messages', { room: room.id }),
    String(room.id),
    3500,
    (r) => {
      if (!r.ok) {
        if (r.error === 'shade.errors.gone') back();
        return setError(t(r.error ?? 'shade.errors.failed'));
      }
      setError('');
      if (r.messages) setRows([...r.messages].reverse());
      if (r.room) setInfo(r.room);
    }
  );
  const latest = rows.at(-1)?.id;
  useEffect(() => {
    if (viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight;
  }, [latest, settings]);
  const name = info?.name ?? room.name;

  if (settings && info)
    return (
      <RoomSettings
        room={info}
        back={() => {
          setSettings(false);
          reload();
        }}
        gone={back}
      />
    );

  async function copyCode() {
    if (!info) return;
    await copy(info.code);
    notifyAction('shade', t('apps.shade'), t('shade.room.copied', { code: info.code }));
  }
  async function location() {
    const r = await shareLocation(room.id);
    if (r.ok) reload();
    else setError(t(r.error ?? 'shade.errors.failed'));
  }
  return (
    <div className={`${css.root} ${css.room}`}>
      <div className={css.roomHead}>
        <BackButton onClick={back} />
        <Avatar name={name} seed={room.id} size={34} />
        <UnstyledButton
          className={css.roomTitle}
          aria-label={t('shade.room.copyCode')}
          onClick={() => void copyCode()}
        >
          <Text fw={700} fz={u(15)} truncate>
            {name}
          </Text>
          <Text fz={u(12)} className={css.muted} truncate>
            {t('shade.room.tapForCode')}
          </Text>
        </UnstyledButton>
        {phoneSettings.maps.FriendLocationSharing && (
          <PillButton
            icon="solar:map-point-bold"
            aria-label={t('shade.room.location')}
            onClick={() => void location()}
          />
        )}
        <PillButton
          icon="solar:settings-bold"
          aria-label={t('shade.settings.title')}
          disabled={!info}
          onClick={() => setSettings(true)}
        />
      </div>
      <PhoneScrollArea flex={1} mih={0} viewportRef={viewport}>
        <Stack gap={u(4)} py={u(10)}>
          {!rows.length && (
            <Text ta="center" mt={u(120)} className={css.muted}>
              {t('shade.room.empty')}
            </Text>
          )}
          {rows.map((m, i) => {
            const prev = rows[i - 1];
            const newDay = !prev || dayOf(prev.created) !== dayOf(m.created);
            const label = !m.mine && (newDay || prev.handle !== m.handle || prev.mine);
            return (
              <Fragment key={m.id}>
                {newDay && <span className={css.day}>{dayLabel(m.created, t)}</span>}
                {label && <span className={css.sender}>@{m.handle}</span>}
                <Body m={m} />
              </Fragment>
            );
          })}
          {error && (
            <Text c="red" ta="center" role="alert">
              {error}
            </Text>
          )}
        </Stack>
      </PhoneScrollArea>
      <div className={css.composer}>
        <Composer
          submit={async (draft, preview) => {
            // The browser demo has no gallery upload, so it shows the picked photo itself.
            const r = await shade('send', {
              room: room.id,
              ...draft,
              ...(isEnvBrowser() && { preview }),
            });
            if (r.ok) reload();
            return r;
          }}
        />
      </div>
    </div>
  );
}
