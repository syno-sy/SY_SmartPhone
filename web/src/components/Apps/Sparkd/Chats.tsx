import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { Box, Button, Group, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { useAppPoll } from '../../../hooks/useAppPoll';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { settings as phoneSettings } from '../../../publicConfig';
import { phoneLength as u } from '../../../theme/theme';
import { fetchNui } from '../../../utils/fetchNui';
import { notifyAction } from '../../../utils/notify';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { Composer } from '../Framez/Conversation';
import { LocationCard } from '../Message/AttachmentCards';
import MessageAvatar from '../Message/MessageAvatar';
import { dayLabel } from '../Phone/phoneFormat';
import { shareLocation, sparkd, type Match, type Message } from './api';
import css from './Sparkd.module.css';

/** Re-reads `action` every `ms` while the app is open. */
function usePoll<T>(
  action: string,
  data: Record<string, unknown>,
  ms: number,
  pick: (r: Partial<T>) => void
) {
  return useAppPoll(() => sparkd<T>(action, data), action + JSON.stringify(data), ms, pick);
}

const preview = (m: Match, t: (k: string) => string) =>
  m.kind === 'location'
    ? t('sparkd.matches.previewLocation')
    : m.kind === 'image' || m.kind === 'video'
      ? t('sparkd.matches.previewPhoto')
      : (m.body ?? '');

/** New matches across the top, then every conversation. */
export function Chats({ open, go }: { open: (m: Match) => void; go: (tab: string) => void }) {
  const { t } = useLocales();
  const [matches, setMatches] = useState<Match[]>();
  const [query, setQuery] = useState('');
  usePoll<{ matches: Match[] }>('matches', {}, 8000, (r) => r.matches && setMatches(r.matches));
  if (!matches) return null;
  const q = query.trim().toLowerCase();
  const found = q
    ? matches.filter(
        (m) => m.peer.name.toLowerCase().includes(q) || m.body?.toLowerCase().includes(q)
      )
    : matches;
  const fresh = found.filter((m) => !m.kind);
  const talks = found.filter((m) => m.kind);
  return (
    <PhoneScrollArea h="100%">
      <Stack className={css.page} gap={u(18)}>
        <Text className={css.brand}>{t('sparkd.tabs.chats')}</Text>
        {!matches.length ? (
          <Stack align="center" gap={u(8)} mt={u(80)} ta="center">
            <Icon
              icon="solar:chat-round-dots-bold"
              width={u(48)}
              style={{ color: 'var(--sp-pink)' }}
              aria-hidden="true"
            />
            <Text fw={700}>{t('sparkd.matches.emptyTitle')}</Text>
            <Text className={css.muted}>{t('sparkd.matches.emptySub')}</Text>
            <Button
              variant="light"
              color="var(--sp-pink)"
              radius="xl"
              onClick={() => go('discover')}
            >
              {t('sparkd.matches.startSwiping')}
            </Button>
          </Stack>
        ) : (
          <>
            <TextInput
              className={css.field}
              styles={{ input: { height: u(44), fontSize: u(15) } }}
              leftSection={<Icon icon="solar:magnifer-linear" aria-hidden="true" />}
              placeholder={t('sparkd.matches.search')}
              aria-label={t('sparkd.matches.search')}
              value={query}
              onChange={(e) => setQuery(e.currentTarget.value)}
            />
            {!found.length && <Text className={css.muted}>{t('sparkd.matches.noResults')}</Text>}
            {!!fresh.length && (
              <Box>
                <Text fw={700} mb={u(10)}>
                  {t('sparkd.matches.newMatches')}
                </Text>
                <PhoneScrollArea scrollbars="x" className={css.railScroll}>
                  <div className={css.rail}>
                    {fresh.map((m) => (
                      <UnstyledButton key={m.id} ta="center" w={u(76)} onClick={() => open(m)}>
                        <span className={css.ring} style={{ display: 'inline-flex' }}>
                          <MessageAvatar size={66} src={m.peer.photos[0]} name={m.peer.name} />
                        </span>
                        <Text truncate fz={u(13)} mt={u(4)}>
                          {m.peer.name}
                        </Text>
                      </UnstyledButton>
                    ))}
                  </div>
                </PhoneScrollArea>
              </Box>
            )}
            {!!talks.length && (
              <Box>
                <Text fw={700}>{t('sparkd.matches.messages')}</Text>
                {talks.map((m) => (
                  <UnstyledButton key={m.id} className={css.row} onClick={() => open(m)}>
                    <MessageAvatar size={52} src={m.peer.photos[0]} name={m.peer.name} />
                    <Box flex={1} miw={0}>
                      <Text fw={600}>{m.peer.name}</Text>
                      <Text truncate fz={u(14)} className={css.muted}>
                        {m.mine ? t('sparkd.matches.you') + ' ' : ''}
                        {preview(m, t)}
                      </Text>
                    </Box>
                    {m.last && (
                      <Text fz={u(12)} className={css.muted}>
                        {dayLabel(m.last, t)}
                      </Text>
                    )}
                  </UnstyledButton>
                ))}
              </Box>
            )}
          </>
        )}
      </Stack>
    </PhoneScrollArea>
  );
}

/** One conversation with a match. */
export function Chat({ match, back }: { match: Match; back: () => void }) {
  const { t } = useLocales();
  const { openConfirmModal } = usePhoneModal();
  const [rows, setRows] = useState<Message[]>([]);
  const [error, setError] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const reload = usePoll<{ messages: Message[] }>('chat', { match: match.id }, 3500, (r) => {
    setError(!r.messages);
    if (r.messages) setRows([...r.messages].reverse());
  });
  const latest = rows.at(-1)?.id;
  useEffect(() => {
    if (viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight;
  }, [latest]);
  const name = match.peer.name;
  async function unmatch() {
    if (
      !(await openConfirmModal({
        title: t('sparkd.chat.unmatch'),
        description: t('sparkd.chat.unmatchNote', { name }),
        confirmLabel: t('sparkd.chat.unmatch'),
        danger: true,
      }))
    )
      return;
    const r = await sparkd('unmatch', { match: match.id });
    if (!r.ok) return setError(true);
    notifyAction('sparkd', t('apps.sparkd'), t('sparkd.chat.unmatched', { name }));
    back();
  }
  async function location() {
    const r = await shareLocation(match.id);
    if (r.ok) reload();
    else setError(true);
  }
  return (
    <div className={css.thread}>
      <Group wrap="nowrap" gap={u(8)}>
        <BackButton onClick={back} />
        <MessageAvatar size={40} src={match.peer.photos[0]} name={name} />
        <Box flex={1} miw={0}>
          <Text fw={700} truncate>
            {name}, {match.peer.age}
          </Text>
          <Text fz={u(12)} className={css.muted} truncate>
            {match.peer.job}
          </Text>
        </Box>
        {phoneSettings.maps.FriendLocationSharing && (
          <PillButton
            icon="solar:map-point-bold"
            aria-label={t('sparkd.chat.attachLocation')}
            onClick={() => void location()}
          />
        )}
        <PillButton
          icon="solar:heart-broken-bold"
          aria-label={t('sparkd.chat.unmatch')}
          onClick={() => void unmatch()}
        />
      </Group>
      <PhoneScrollArea flex={1} mih={0} viewportRef={viewport}>
        <Stack gap={u(8)} py={u(12)}>
          <div className={css.intro}>
            <span className={css.ring} style={{ display: 'inline-flex' }}>
              <MessageAvatar size={84} src={match.peer.photos[0]} name={name} />
            </span>
            <Text fw={700} mt={u(10)}>
              {t('sparkd.chat.introTitle', { name })}
            </Text>
            <Text fz={u(13)} className={css.muted}>
              {dayLabel(match.created, t)} · {t('sparkd.chat.introEmpty')}
            </Text>
          </div>
          {error && <Text c="red">{t('sparkd.errors.failed')}</Text>}
          {rows.map((m) =>
            m.kind === 'location' ? (
              <Box
                key={m.id}
                className={css.bubble}
                data-mine={m.mine || undefined}
                data-card
                style={m.mine ? undefined : { alignSelf: 'flex-start' }}
              >
                <LocationCard
                  content={m.body}
                  own={m.mine}
                  onMark={(x, y) => void fetchNui('message:markLocation', { x, y }, { ok: true })}
                />
              </Box>
            ) : (
              <Box
                key={m.id}
                className={css.bubble}
                data-mine={m.mine || undefined}
                data-media={m.kind !== 'text' || undefined}
                style={m.mine ? undefined : { alignSelf: 'flex-start' }}
              >
                {m.kind === 'video' ? (
                  <video src={m.body} controls playsInline />
                ) : m.kind === 'image' ? (
                  <img src={m.body} alt="" />
                ) : (
                  m.body
                )}
              </Box>
            )
          )}
        </Stack>
      </PhoneScrollArea>
      <Composer
        submit={async (draft) => {
          const r = await sparkd('send', { match: match.id, ...draft });
          if (r.ok) reload();
          return r;
        }}
      />
    </div>
  );
}
