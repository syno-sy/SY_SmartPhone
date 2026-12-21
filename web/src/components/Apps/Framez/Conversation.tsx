import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Box,
  Group,
  Image,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { phoneLength as u } from '../../../theme/theme';
import { isEnvBrowser } from '../../../utils/misc';
import { GalleryPicker } from '../../GalleryPicker/GalleryPicker';
import { Glass } from '../../Glass';
import { MediaPreview } from '../../MediaGrid/MediaGrid';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { useAppActive } from '../appActive';
import { EmojiPanel, GifPanel, loadGifEnabled } from '../Message/ComposerExtras';
import MessageAvatar from '../Message/MessageAvatar';
import { dayLabel } from '../Phone/phoneFormat';
import {
  framez,
  mockPosts,
  previewId,
  samplePeople,
  type Person,
  type Post,
  type Reply,
} from './api';
import { Directory, Name, Row } from './People';
import classes from './Framez.module.css';

type Draft = { body: string; photoId?: string; gif?: string; mediaType?: 'image' | 'video' };
type Message = {
  id: number;
  body: string;
  date: number;
  sender: number;
  avatar?: string;
  badge?: Person['badge'];
  image?: string;
  mediaType?: Draft['mediaType'];
  postId?: number;
  cover?: string;
  caption?: string;
  username?: string;
  kind?: string;
};
type Thread = Person & Pick<Message, 'body' | 'date' | 'image' | 'mediaType' | 'postId'>;
const demo: Message[] = [
  {
    id: 1,
    body: '',
    date: mockPosts[0].date,
    sender: 2,
    postId: 3,
    cover: mockPosts[0].image,
    caption: mockPosts[0].caption,
    username: mockPosts[0].username,
    badge: mockPosts[0].badge,
    avatar: mockPosts[0].avatar,
  },
];
const initialThreads = new Map<number, Message[]>([
  [2, demo],
  [
    3,
    [{ ...demo[0], sender: 3, body: 'See you at the pier', postId: undefined, cover: undefined }],
  ],
  [4, [{ id: 4, body: '', date: demo[0].date, sender: 4, image: samplePeople[3].avatar }]],
]);

export function Composer({
  submit,
  avatar,
}: {
  submit: (data: Draft, preview?: string) => Promise<Reply>;
  avatar?: Person;
}) {
  const { t } = useLocales();
  const [panel, setPanel] = useState('');
  const [text, setText] = useState('');
  const [media, setMedia] = useState<Omit<Draft, 'body'> & { src: string }>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [gif, setGif] = useState(false);
  useEffect(() => {
    void loadGifEnabled().then(setGif);
  }, []);
  async function send() {
    if (busy || (!text.trim() && !media)) return;
    setBusy(true);
    const result = await submit(
      { body: text.trim(), photoId: media?.photoId, gif: media?.gif, mediaType: media?.mediaType },
      media?.src
    );
    setBusy(false);
    if (!result.ok) return setError(t(result.error ?? 'framez.errors.failed'));
    setText('');
    setMedia(undefined);
    setPanel('');
    setError('');
  }
  const toggle = (name: string, icon: string) => (
    <ActionIcon
      size={u(28)}
      variant="transparent"
      color="gray"
      aria-label={t('framez.' + name)}
      onClick={() => setPanel(panel === name ? '' : name)}
    >
      <Icon icon={icon} fontSize={u(20)} />
    </ActionIcon>
  );
  return (
    <Stack gap={u(6)}>
      {error && (
        <Text c="red" role="alert">
          {error}
        </Text>
      )}
      {media && (
        <UnstyledButton aria-label={t('framez.remove')} onClick={() => setMedia(undefined)}>
          <Box w={u(60)} h={u(60)}>
            <MediaPreview item={{ src: media.src, type: media.mediaType ?? 'image' }} />
          </Box>
        </UnstyledButton>
      )}
      <Group wrap="nowrap" gap={u(7)}>
        {avatar ? (
          <MessageAvatar size={40} src={avatar.avatar} name={avatar.username} />
        ) : (
          <PillButton
            aria-label={t('framez.chooseMedia')}
            icon="solar:gallery-bold"
            onClick={() => setPanel(panel === 'choosePhoto' ? '' : 'choosePhoto')}
          />
        )}
        <Glass flex={1} miw={0} pl={u(16)} pr={u(9)}>
          <Group wrap="nowrap" gap={0}>
            <TextInput
              variant="unstyled"
              flex={1}
              miw={0}
              value={text}
              disabled={busy}
              maxLength={avatar ? 300 : 500}
              placeholder={t(avatar ? 'framez.addComment' : 'framez.message')}
              aria-label={t(avatar ? 'framez.addComment' : 'framez.message')}
              onChange={(e) => setText(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) void send();
              }}
            />
            {avatar && toggle('choosePhoto', 'solar:gallery-bold')}
            {toggle('emoji', 'solar:smile-circle-bold')}
            {gif && toggle('gif', 'material-symbols:gif-box-rounded')}
          </Group>
        </Glass>
        <ActionIcon
          radius="xl"
          color="gray"
          size={u(44)}
          className={classes.send}
          loading={busy}
          disabled={!text.trim() && !media}
          onClick={send}
          aria-label={t(avatar ? 'framez.send' : 'framez.sendDm')}
        >
          <Icon icon="lucide:arrow-up" />
        </ActionIcon>
      </Group>
      {panel === 'emoji' && (
        <EmojiPanel onPick={(emoji) => setText((text + emoji).slice(0, avatar ? 300 : 500))} />
      )}
      {panel === 'gif' && (
        <GifPanel
          onPick={(src) => {
            setMedia({ gif: src, src });
            setPanel('');
          }}
        />
      )}
      {panel === 'choosePhoto' && (
        <GalleryPicker
          // immediate
          libraryOnly
          imagesOnly={!!avatar}
          onClose={() => setPanel('')}
          onAdd={([{ id: photoId, src, type: mediaType }]) => {
            setMedia({ photoId, src, mediaType });
            setPanel('');
          }}
        />
      )}
    </Stack>
  );
}

const inboxes = new Map<number, Map<number, Message[]>>([[1, initialThreads]]);
function previews(owner = previewId) {
  if (!inboxes.has(owner)) inboxes.set(owner, new Map());
  return inboxes.get(owner)!;
}
export async function sendDm(id: number, data: Draft, src?: string, post?: Post) {
  const result = await framez('send', { ...data, id, postId: post?.id }, { ok: true });
  if (result.ok && isEnvBrowser()) {
    const message: Message = {
      id: Date.now(),
      sender: previewId,
      date: Math.floor(Date.now() / 1000),
      body: data.body,
      image: src,
      mediaType: data.mediaType,
      cover: post?.image,
      postId: post?.id,
      caption: post?.caption,
      username: post?.username,
    };
    previews().set(id, [message, ...(previews().get(id) ?? [])]);
    previews(id).set(previewId, [message, ...(previews(id).get(previewId) ?? [])]);
  }
  return result;
}

export function Inbox({ pick, children }: { pick: (p: Person) => void; children?: ReactNode }) {
  const { t } = useLocales();
  const active = useAppActive();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!active) return;
    let mounted = true;
    async function load() {
      const mock = samplePeople
        .filter((p) => p.id !== previewId && previews().has(p.id))
        .map((p) => ({ ...previews().get(p.id)![0], ...p }));
      const r = await framez<{ people: Thread[] }>('inbox', {}, { ok: true, people: mock });
      if (mounted) {
        setThreads(r.people ?? []);
        setFailed(!r.ok);
      }
    }
    void load();
    const timer = setInterval(load, 8000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [active]);
  return (
    <Directory onPick={pick}>
      {children}
      {!threads.length && (
        <Text c="dimmed" ta="center">
          {t(failed ? 'framez.errors.failed' : 'framez.emptyInbox')}
        </Text>
      )}
      {threads.map((p) => (
        <Row
          key={p.id}
          person={p}
          onClick={() => pick(p)}
          detail={
            (p.postId
              ? t('framez.sharedPost')
              : p.image
                ? t(p.mediaType === 'video' ? 'framez.sentVideo' : 'framez.sentPhoto')
                : p.body) +
            ' · ' +
            dayLabel(p.date, t)
          }
        />
      ))}
    </Directory>
  );
}

export function Chat({ peer, back, open }: { peer: Person; back: () => void; open: () => void }) {
  const { t } = useLocales();
  const { openConfirmModal } = usePhoneModal();
  const active = useAppActive();
  const [rows, setRows] = useState<Message[]>([]);
  const [version, refresh] = useState(0);
  const [error, setError] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!active) return;
    let mounted = true;
    async function load() {
      const r = await framez<{ messages: Message[] }>(
        'chat',
        { id: peer.id },
        { ok: true, messages: previews().get(peer.id) ?? [] }
      );
      if (!mounted) return;
      setError(!r.ok);
      if (r.messages) setRows([...r.messages].reverse());
    }
    void load();
    const timer = setInterval(load, 3500);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [peer.id, version, active]);
  const latest = rows.at(-1)?.id;
  useEffect(() => {
    if (viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight;
  }, [latest]);
  async function clear() {
    if (
      !(await openConfirmModal({
        title: t('framez.clear'),
        confirmLabel: t('framez.delete'),
        danger: true,
      }))
    )
      return;
    const r = await framez('clearChat', { id: peer.id }, { ok: true });
    if (r.ok) {
      previews().delete(peer.id);
      back();
    } else setError(true);
  }
  return (
    <Stack className={classes.chat} h="100%" px={u(14)} pb={u(28)} gap={u(10)}>
      <Group wrap="nowrap" gap={u(8)}>
        <BackButton onClick={back} />
        <Glass component="button" type="button" flex={1} miw={0} ta="left" p={u(5)} onClick={open}>
          <Group gap={u(10)} wrap="nowrap">
            <MessageAvatar name={peer.username} src={peer.avatar} size={40} />
            <Stack gap={0} miw={0}>
              <Name person={peer} />
              <Text truncate fz={u(12)} c="var(--fz-muted)">
                {peer.displayName || peer.username}
              </Text>
            </Stack>
          </Group>
        </Glass>
        <PillButton
          icon="solar:trash-bin-trash-bold"
          className={classes.trash}
          aria-label={t('framez.delete')}
          onClick={clear}
        />
      </Group>
      <PhoneScrollArea flex={1} mih={0} viewportRef={viewport}>
        <Stack gap={u(9)} py={u(16)}>
          {error && <Text c="red">{t('framez.errors.failed')}</Text>}
          {rows.map((m, i) => (
            <Box key={m.id}>
              {(!i || m.date - rows[i - 1].date > 900) && (
                <Text ta="center" fz={u(12)} c="dimmed" mb={u(14)}>
                  {dayLabel(m.date, t)}{' '}
                  {new Date(m.date * 1000).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    hourCycle: 'h23',
                  })}
                </Text>
              )}
              <Group
                gap={u(7)}
                align="flex-end"
                wrap="nowrap"
                justify={m.sender === peer.id ? 'flex-start' : 'flex-end'}
              >
                {m.sender === peer.id && (
                  <MessageAvatar name={peer.username} src={peer.avatar} size={28} />
                )}
                <Stack
                  gap={u(5)}
                  className={classes.bubble}
                  data-media={!!(m.cover || m.image)}
                  w={m.cover || m.image ? u(234) : 'fit-content'}
                >
                  {m.cover && m.username && (
                    <>
                      <Box pos="relative">
                        {m.kind === 'video' ? (
                          <video
                            className={classes.attachment}
                            src={m.cover}
                            controls
                            playsInline
                          />
                        ) : (
                          <Image className={classes.attachment} src={m.cover} alt="" />
                        )}
                        <Group wrap="nowrap" gap={u(6)} className={classes.author}>
                          <MessageAvatar name={m.username} src={m.avatar} size={24} />
                          <Name person={{ username: m.username, badge: m.badge }} />
                        </Group>
                      </Box>
                      <Text fz={u(14)} c="var(--fz-muted)" px={u(10)} pb={u(7)}>
                        <Text component="span" inherit c="var(--fz-ink)" fw={650}>
                          {m.username}
                        </Text>{' '}
                        {m.caption}
                      </Text>
                    </>
                  )}
                  {m.postId && !m.cover && <Text>{t('framez.unavailable')}</Text>}
                  {m.image &&
                    (m.mediaType === 'video' ? (
                      <video controls playsInline className={classes.attachment} src={m.image} />
                    ) : (
                      <Image className={classes.attachment} src={m.image} alt="" />
                    ))}
                  {m.body && (
                    <Text fz={u(15)} px={m.image ? u(9) : 0} pb={m.image ? u(6) : 0}>
                      {m.body}
                    </Text>
                  )}
                </Stack>
              </Group>
            </Box>
          ))}
        </Stack>
      </PhoneScrollArea>
      <Composer
        submit={async (data, src) => {
          const r = await sendDm(peer.id, data, src);
          if (r.ok) refresh((n) => n + 1);
          return r;
        }}
      />
    </Stack>
  );
}
