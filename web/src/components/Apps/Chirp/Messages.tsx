import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { Box, Button, Group, Loader, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { phoneLength as u } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { Composer } from '../Framez/Conversation';
import { chirp, type Message, type Person, type Post, type Thread } from './api';
import { QuoteCard } from './PostCard';
import {
  Avatar,
  BadgeIcon,
  Empty,
  PersonRow,
  useAgo,
  useChirp,
  useChirpDrawer,
  usePoll,
} from './ui';
import css from './Chirp.module.css';

/** Finds someone to message. */
function NewMessage({ pick }: { pick: (p: Person) => void }) {
  const { t } = useLocales();
  const [q, setQ] = useState('');
  const [people, setPeople] = useState<Person[]>([]);
  const [following, setFollowing] = useState<Person[]>();
  const field = useRef<HTMLInputElement>(null);
  // autoFocus would scroll the phone to the field while the drawer is still sliding in;
  // wait for the drawer to open (and its focus trap to run) first.
  useEffect(() => {
    const timer = setTimeout(() => field.current?.focus({ preventScroll: true }), 300);
    return () => clearTimeout(timer);
  }, []);
  // Until you type, the sheet offers the people you follow.
  useEffect(() => {
    void chirp<{ people: Person[] }>('connections', { mode: 'following' }).then((r) =>
      setFollowing(r.people ?? [])
    );
  }, []);
  useEffect(() => {
    if (!q.trim()) return setPeople([]);
    const timer = setTimeout(
      () =>
        void chirp<{ people: Person[] }>('search', { q: q.trim() }).then((r) =>
          setPeople(r.people ?? [])
        ),
      250
    );
    return () => clearTimeout(timer);
  }, [q]);
  return (
    <Stack gap={u(6)}>
      <TextInput
        radius="xl"
        ref={field}
        value={q}
        onChange={(e) => setQ(e.currentTarget.value)}
        placeholder={t('chirp.search.peoplePlaceholder')}
        aria-label={t('chirp.search.peoplePlaceholder')}
        leftSection={<Icon icon="solar:magnifer-linear" />}
      />
      {!q.trim() && !!following?.length && (
        <Text fw={700} fz={u(14)} mt={u(6)} className={css.muted}>
          {t('chirp.profile.following')}
        </Text>
      )}
      {(q.trim() ? people : (following ?? [])).map((p) => (
        <PersonRow key={p.id} person={{ ...p, bio: undefined }} onClick={() => pick(p)} />
      ))}
      {!q.trim() && following?.length === 0 && (
        <Text ta="center" fz={u(14)} py={u(18)} className={css.muted}>
          {t('chirp.dm.searchHint')}
        </Text>
      )}
    </Stack>
  );
}

const preview = (th: Thread, t: (k: string) => string) =>
  th.kind === 'text'
    ? th.body
    : t(th.kind === 'post' ? 'chirp.dm.sharedPost' : 'chirp.dm.sentPhoto');

export function Inbox() {
  const { t } = useLocales();
  const { open } = useChirp();
  const ago = useAgo();
  const { openDrawer, closeDrawer } = useChirpDrawer();
  const [threads, setThreads] = useState<Thread[]>();
  const [q, setQ] = useState('');
  usePoll<{ threads: Thread[] }>('inbox', {}, 8000, (r) => r.threads && setThreads(r.threads));
  const start = () =>
    openDrawer({
      title: t('chirp.dm.new'),
      children: (
        <NewMessage
          pick={(peer) => {
            closeDrawer();
            open({ kind: 'chat', peer });
          }}
        />
      ),
    });
  const query = q.trim().toLowerCase();
  const shown = threads?.filter(
    (th) => !query || th.peer.name.toLowerCase().includes(query) || th.peer.handle.includes(query)
  );
  return (
    <PhoneScrollArea h="100%">
      <div className={css.page}>
        <Group justify="space-between" className={css.inset}>
          <span className={css.title}>{t('chirp.tabs.messages')}</span>
          <PillButton
            icon="solar:pen-new-square-bold"
            aria-label={t('chirp.dm.new')}
            onClick={start}
          />
        </Group>
        {!!threads?.length && (
          <TextInput
            className={css.field}
            mt={u(10)}
            radius="xl"
            value={q}
            onChange={(e) => setQ(e.currentTarget.value)}
            placeholder={t('chirp.dm.search')}
            aria-label={t('chirp.dm.search')}
            leftSection={<Icon icon="solar:magnifer-linear" />}
          />
        )}
        {!threads ? (
          <Stack align="center" mt={u(60)}>
            <Loader color="var(--cp-blue)" />
          </Stack>
        ) : !threads.length ? (
          <Empty title={t('chirp.dm.empty')} sub={t('chirp.dm.emptySub')}>
            <Button mt={u(18)} radius="xl" className={css.primary} onClick={start}>
              {t('chirp.dm.new')}
            </Button>
          </Empty>
        ) : (
          shown!.map((th) => (
            <UnstyledButton
              key={th.peer.id}
              className={css.person}
              data-fade-up
              onClick={() => open({ kind: 'chat', peer: th.peer })}
            >
              <Avatar person={th.peer} size={48} />
              <div className={css.personText}>
                <div className={css.nameLine}>
                  <b>{th.peer.name}</b>
                  <BadgeIcon badge={th.peer.badge} />
                  <span className={css.handle}>@{th.peer.handle}</span>
                  <span>· {ago(th.created)}</span>
                </div>
                <Text fz={u(14)} truncate className={css.muted}>
                  {th.mine ? t('chirp.dm.you') + ' ' : ''}
                  {preview(th, t)}
                </Text>
              </div>
            </UnstyledButton>
          ))
        )}
      </div>
    </PhoneScrollArea>
  );
}

/** A post shared in a chat, read with your own visibility. */
function SharedPost({ id }: { id: string }) {
  const [post, setPost] = useState<Post | false>();
  useEffect(() => {
    void chirp<{ post: Post | false }>('shared', { id: Number(id) }).then((r) =>
      setPost(r.post ?? false)
    );
  }, [id]);
  return post === undefined ? null : <QuoteCard post={post} />;
}

export function ChatPage({ peer }: { peer: Person }) {
  const { t } = useLocales();
  const { back, open } = useChirp();
  const { openConfirmModal } = usePhoneModal();
  const [rows, setRows] = useState<Message[]>();
  const [blocked, setBlocked] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const reload = usePoll<{ messages: Message[]; blocked: boolean }>(
    'chat',
    { id: peer.id },
    3500,
    (r) => {
      if (r.messages) setRows([...r.messages].reverse());
      setBlocked(!!r.blocked);
    }
  );
  const latest = rows?.at(-1)?.id;
  useEffect(() => {
    if (viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight;
  }, [latest]);
  async function clear() {
    const yes = await openConfirmModal({
      title: t('chirp.dm.deleteTitle'),
      description: t('chirp.dm.deleteNote'),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!yes || !(await chirp('clearChat', { id: peer.id })).ok) return;
    notifyAction(
      'chirp',
      t('apps.chirp'),
      t('notify.deletedName', { name: t('chirp.dm.conversation') })
    );
    back();
  }
  return (
    <div className={css.chat}>
      <Group wrap="nowrap" gap={u(8)} px={u(14)}>
        <BackButton onClick={back} />
        <UnstyledButton flex={1} miw={0} onClick={() => open({ kind: 'profile', id: peer.id })}>
          <Group wrap="nowrap" gap={u(8)}>
            <Avatar person={peer} size={38} />
            <Box miw={0}>
              <div className={css.nameLine}>
                <b>{peer.name}</b>
                <BadgeIcon badge={peer.badge} />
              </div>
              <Text fz={u(13)} className={css.muted}>
                @{peer.handle}
              </Text>
            </Box>
          </Group>
        </UnstyledButton>
        {!!rows?.length && (
          <PillButton
            icon="solar:trash-bin-trash-bold"
            aria-label={t('chirp.dm.deleteTitle')}
            onClick={() => void clear()}
          />
        )}
      </Group>
      <PhoneScrollArea flex={1} mih={0} viewportRef={viewport}>
        <div className={css.messages}>
          {rows?.length === 0 && (
            <Stack align="center" py={u(30)} gap={u(4)}>
              <Avatar person={peer} size={72} />
              <Text fw={800} fz={u(18)} mt={u(8)}>
                {peer.name}
              </Text>
              <Text fz={u(14)} className={css.muted}>
                @{peer.handle}
              </Text>
            </Stack>
          )}
          {rows?.map((m) => (
            <Box
              key={m.id}
              className={css.bubble}
              data-mine={m.mine || undefined}
              data-media={m.kind === 'image' || m.kind === 'video' || undefined}
              data-card={m.kind === 'post' || undefined}
            >
              {m.kind === 'video' ? (
                <video src={m.body} controls playsInline />
              ) : m.kind === 'image' ? (
                <img src={m.body} alt="" />
              ) : m.kind === 'post' ? (
                <SharedPost id={m.body} />
              ) : (
                m.body
              )}
            </Box>
          ))}
        </div>
      </PhoneScrollArea>
      {blocked ? (
        <div className={css.banned}>{t('chirp.dm.blocked')}</div>
      ) : (
        <Box px={u(12)}>
          <Composer
            submit={async (draft, src) => {
              const r = await chirp('send', { id: peer.id, ...draft, src });
              if (r.ok) reload();
              return r;
            }}
          />
        </Box>
      )}
    </div>
  );
}
