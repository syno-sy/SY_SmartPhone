import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Box, Group, Text, Textarea } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import { GalleryPicker } from '../../GalleryPicker/GalleryPicker';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PillButton } from '../../PillButton/PillButton';
import { EmojiPanel, GifPanel, loadGifEnabled } from '../Message/ComposerExtras';
import { chirp, type Person, type Post } from './api';
import { Media, NameLine, QuoteCard } from './PostCard';
import { Avatar, PersonRow, RichText, useChirp } from './ui';
import css from './Chirp.module.css';

type Attachment = { photoId?: string; gif?: string; src: string; mediaType?: 'image' | 'video' };

/** How full the post is: a ring that turns pink near the limit, with the count left at the end. */
function Ring({ used, limit }: { used: number; limit: number }) {
  const left = limit - used;
  const r = 12;
  const c = 2 * Math.PI * r;
  const share = Math.min(1, used / limit);
  const color = left < 0 ? '#f4212e' : left <= 20 ? '#ffd400' : 'var(--cp-blue)';
  return (
    <div className={css.ring} aria-label={String(left)} role="img">
      <svg viewBox="0 0 30 30" aria-hidden="true">
        <circle cx="15" cy="15" r={r} fill="none" stroke="var(--cp-line)" strokeWidth="2.5" />
        <circle
          cx="15"
          cy="15"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - share)}
          strokeLinecap="round"
        />
      </svg>
      {left <= 20 && (
        <span style={{ color: left < 0 ? '#f4212e' : 'var(--cp-muted)' }}>{left}</span>
      )}
    </div>
  );
}

/** A new post, a reply (`replyTo`) or a quote (`quote`). */
export function Compose({
  replyTo,
  quote,
  onPosted,
}: {
  replyTo?: Post;
  quote?: Post;
  onPosted: (p: Post) => void;
}) {
  const { t } = useLocales();
  const { me, limit, back } = useChirp();
  const [text, setText] = useState('');
  const [media, setMedia] = useState<Attachment>();
  const [panel, setPanel] = useState<'' | 'gallery' | 'gif' | 'emoji'>('');
  const [gifs, setGifs] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mentions, setMentions] = useState<Person[]>([]);
  useEffect(() => void loadGifEnabled().then(setGifs), []);

  // The @word being typed at the end, if any.
  const word = text.match(/@([A-Za-z0-9_]{1,15})$/)?.[1];
  useEffect(() => {
    if (!word) return setMentions([]);
    const timer = setTimeout(
      () =>
        void chirp<{ people: Person[] }>('search', { q: word }).then((r) =>
          setMentions((r.people ?? []).slice(0, 4))
        ),
      200
    );
    return () => clearTimeout(timer);
  }, [word]);

  const used = [...text].length;
  const ready = (text.trim() || media || quote) && used <= limit && !busy;
  async function post() {
    if (!ready) return;
    setBusy(true);
    const r = await chirp<{ post: Post }>('post', {
      body: text.trim(),
      photoId: media?.photoId,
      gif: media?.gif,
      src: media?.src,
      mediaType: media?.mediaType,
      replyTo: replyTo?.id,
      quoteOf: quote?.id,
    });
    setBusy(false);
    if (!r.ok || !r.post) return setError(t(r.error ?? 'chirp.errors.failed'));
    notifyAction(
      'chirp',
      t('apps.chirp'),
      t(replyTo ? 'chirp.compose.replied' : 'chirp.compose.posted')
    );
    onPosted(r.post);
  }
  const tool = (name: typeof panel, icon: string, label: string) => (
    <ActionIcon
      variant="transparent"
      size={u(36)}
      color="var(--cp-blue)"
      aria-label={label}
      aria-pressed={panel === name}
      disabled={!!media && name !== 'emoji'}
      onClick={() => setPanel(panel === name ? '' : name)}
    >
      <Icon icon={icon} fontSize={u(22)} />
    </ActionIcon>
  );
  return (
    <PhoneAppPage
      background="var(--cp-bg)"
      inlinePadding={0}
      header={
        <Group justify="space-between" px={u(18)} pb={u(8)}>
          <PillButton onClick={back}>{t('common.cancel')}</PillButton>
          <PillButton accent disabled={!ready} onClick={() => void post()}>
            {t(replyTo ? 'chirp.compose.reply' : 'chirp.compose.post')}
          </PillButton>
        </Group>
      }
      footer={
        <Box style={{ background: 'var(--cp-sheet)' }}>
          {panel === 'emoji' && <EmojiPanel onPick={(e) => setText(text + e)} />}
          {panel === 'gif' && (
            <GifPanel
              onPick={(src) => {
                setMedia({ gif: src, src });
                setPanel('');
              }}
            />
          )}
          <div className={css.tools}>
            {tool('gallery', 'solar:gallery-bold', t('chirp.compose.photo'))}
            {gifs && tool('gif', 'material-symbols:gif-box-rounded', t('chirp.compose.gif'))}
            {tool('emoji', 'solar:smile-circle-bold', t('chirp.compose.emoji'))}
            <Ring used={used} limit={limit} />
          </div>
        </Box>
      }
    >
      {replyTo && (
        <div className={css.compose}>
          <Avatar person={replyTo.author} />
          <div className={css.postMain}>
            <NameLine author={replyTo.author} created={replyTo.created} />
            {replyTo.body && <RichText text={replyTo.body} />}
            <Text fz={u(14)} mt={u(8)} className={css.muted}>
              {t('chirp.post.replyingTo')}{' '}
              <span className={css.blue}>@{replyTo.author.handle}</span>
            </Text>
          </div>
        </div>
      )}
      <div className={css.compose}>
        <Avatar person={me} />
        <div className={css.postMain}>
          <Textarea
            variant="unstyled"
            className={css.textarea}
            autosize
            minRows={3}
            autoFocus
            value={text}
            aria-label={t(replyTo ? 'chirp.compose.replyPlaceholder' : 'chirp.compose.placeholder')}
            placeholder={t(
              replyTo ? 'chirp.compose.replyPlaceholder' : 'chirp.compose.placeholder'
            )}
            onChange={(e) => {
              setText(e.currentTarget.value);
              setError('');
            }}
          />
          {media && (
            <div className={css.attach}>
              <Media post={{ media: media.src, kind: media.mediaType }} />
              <ActionIcon
                className={css.remove}
                radius="xl"
                color="dark"
                aria-label={t('chirp.compose.remove')}
                onClick={() => setMedia(undefined)}
              >
                <Icon icon="lucide:x" />
              </ActionIcon>
            </div>
          )}
          {quote && <QuoteCard post={quote} />}
          {error && (
            <Text c="red" role="alert" fz={u(14)} mt={u(8)}>
              {error}
            </Text>
          )}
        </div>
      </div>
      {mentions.length > 0 && (
        <div className={css.mentions}>
          {mentions.map((p) => (
            <PersonRow
              key={p.id}
              person={{ ...p, bio: undefined }}
              onClick={() => setText(text.replace(/@[A-Za-z0-9_]*$/, `@${p.handle} `))}
            />
          ))}
        </div>
      )}
      {panel === 'gallery' && (
        <GalleryPicker
          immediate
          libraryOnly
          onClose={() => setPanel('')}
          onAdd={([item]) => {
            setMedia({
              photoId: item.id,
              src: item.src,
              mediaType: item.type === 'video' ? 'video' : 'image',
            });
            setPanel('');
          }}
        />
      )}
    </PhoneAppPage>
  );
}
