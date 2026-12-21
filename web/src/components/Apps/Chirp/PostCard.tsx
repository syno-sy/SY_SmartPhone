import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Stack, Text, UnstyledButton } from '@mantine/core';
import { usePhoneClipboard } from '../../../hooks/usePhoneClipboard';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { phoneLength as u } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import { SettingsGlyph, SettingsGroup, SettingsItem } from '../Settings/SettingsList';
import { chirp, type Person, type Post, type Thread } from './api';
import {
  Avatar,
  BadgeIcon,
  Empty,
  PersonRow,
  RichText,
  useAgo,
  useChirp,
  useChirpDrawer,
} from './ui';
import css from './Chirp.module.css';

export type PostPatch = Partial<Pick<Post, 'liked' | 'likes' | 'reposted' | 'reposts'>>;

const count = (n: number) => (n > 0 ? (n >= 1000 ? `${(n / 1000).toFixed(1)}K` : n) : '');

export function Media({ post }: { post: Pick<Post, 'media' | 'kind'> }) {
  if (!post.media) return null;
  return post.kind === 'video' ? (
    <video
      className={css.media}
      src={post.media}
      controls
      playsInline
      onClick={(e) => e.stopPropagation()}
    />
  ) : (
    <img className={css.media} src={post.media} alt="" loading="lazy" />
  );
}

export function NameLine({
  author,
  created,
  children,
}: {
  author: Post['author'];
  created?: number;
  children?: ReactNode;
}) {
  const ago = useAgo();
  return (
    <div className={css.nameLine}>
      <b>{author.name}</b>
      <BadgeIcon badge={author.badge} />
      <span className={css.handle}>@{author.handle}</span>
      {created !== undefined && <span>· {ago(created)}</span>}
      {children}
    </div>
  );
}

/** A quoted post inside another; `false` when it was deleted or is hidden from you. */
export function QuoteCard({ post }: { post: Post | false }) {
  const { t } = useLocales();
  const { open } = useChirp();
  if (!post)
    return (
      <div className={css.quote}>
        <Text fz={u(14)} className={css.muted}>
          {t('chirp.post.unavailable')}
        </Text>
      </div>
    );
  return (
    <UnstyledButton
      className={css.quote}
      onClick={(e) => {
        e.stopPropagation();
        open({ kind: 'post', id: post.id });
      }}
    >
      <div className={css.nameLine}>
        <Avatar person={post.author} size={20} />
        <NameLine author={post.author} created={post.created} />
      </div>
      {post.body && <RichText text={post.body} />}
      <Media post={post} />
    </UnstyledButton>
  );
}

/** Likes, reposts and the menus every post shares, wherever it is shown. */
export type Removed = 'post' | 'author';

export function usePostActions(
  post: Post,
  onChange: (patch: PostPatch) => void,
  onDeleted?: (what: Removed) => void
) {
  const { t } = useLocales();
  const { open } = useChirp();
  const { openDrawer, closeDrawer } = useChirpDrawer();
  const { openConfirmModal } = usePhoneModal();
  const { copy } = usePhoneClipboard();
  const [pop, setPop] = useState('');

  async function like() {
    const on = !post.liked;
    onChange({ liked: on, likes: post.likes + (on ? 1 : -1) });
    setPop(on ? 'like' : '');
    const r = await chirp('like', { id: post.id, on });
    if (!r.ok) onChange({ liked: !on, likes: post.likes });
  }
  async function repost() {
    const on = !post.reposted;
    closeDrawer();
    onChange({ reposted: on, reposts: post.reposts + (on ? 1 : -1) });
    setPop(on ? 'repost' : '');
    const r = await chirp('repost', { id: post.id, on });
    if (!r.ok) onChange({ reposted: !on, reposts: post.reposts });
    else if (on) notifyAction('chirp', t('apps.chirp'), t('chirp.post.repostedToast'));
  }
  const repostMenu = () =>
    openDrawer({
      title: t('chirp.post.repost'),
      children: (
        <SettingsGroup>
          <SettingsItem
            icon={<SettingsGlyph icon="solar:repeat-bold" from="#34d399" to="#00ba7c" />}
            label={t(post.reposted ? 'chirp.post.undoRepost' : 'chirp.post.repost')}
            onClick={() => void repost()}
          />
          <SettingsItem
            icon={<SettingsGlyph icon="solar:pen-bold" from="#4fb4f5" to="#1d9bf0" />}
            label={t('chirp.post.quote')}
            onClick={() => {
              closeDrawer();
              open({ kind: 'compose', quote: post });
            }}
          />
        </SettingsGroup>
      ),
    });
  const share = () =>
    openDrawer({
      title: t('chirp.post.sendTo'),
      height: '70%',
      children: <SharePicker post={post} done={closeDrawer} />,
    });
  const likedBy = () =>
    openDrawer({
      title: t('chirp.post.likedBy'),
      height: '70%',
      children: <LikedBy id={post.id} />,
    });

  async function remove() {
    closeDrawer();
    const yes = await openConfirmModal({
      title: t('chirp.post.deleteTitle'),
      description: t('chirp.post.deleteNote'),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!yes) return;
    const r = await chirp('delete', { id: post.id });
    if (r.ok) {
      notifyAction(
        'chirp',
        t('apps.chirp'),
        t('notify.deletedName', { name: t('chirp.post.word') })
      );
      onDeleted?.('post');
    }
  }
  async function block() {
    closeDrawer();
    const yes = await openConfirmModal({
      title: t('chirp.block.title', { handle: post.author.handle }),
      description: t('chirp.block.note'),
      confirmLabel: t('chirp.block.block'),
      danger: true,
    });
    if (yes && (await chirp('block', { id: post.author.id })).ok) {
      notifyAction(
        'chirp',
        t('apps.chirp'),
        t('notify.blocked', { name: '@' + post.author.handle })
      );
      onDeleted?.('author');
    }
  }
  const menu = () =>
    openDrawer({
      title: t('chirp.post.options'),
      children: (
        <SettingsGroup>
          {post.body && (
            <SettingsItem
              icon={<SettingsGlyph icon="solar:copy-bold" from="#9ca3af" to="#6b7280" />}
              label={t('chirp.post.copy')}
              onClick={() => {
                closeDrawer();
                void copy(post.body);
              }}
            />
          )}
          <SettingsItem
            icon={<SettingsGlyph icon="solar:heart-bold" from="#ff5ca8" to="#f91880" />}
            label={t('chirp.post.likedBy')}
            onClick={() => {
              closeDrawer();
              likedBy();
            }}
          />
          {post.mine ? (
            <SettingsItem
              icon={<SettingsGlyph icon="solar:trash-bin-trash-bold" from="#ff6b6b" to="#e5383b" />}
              label={<span className={css.danger}>{t('chirp.post.delete')}</span>}
              onClick={() => void remove()}
            />
          ) : (
            <SettingsItem
              icon={<SettingsGlyph icon="solar:user-block-bold" from="#ff6b6b" to="#e5383b" />}
              label={
                <span className={css.danger}>
                  {t('chirp.block.block')} @{post.author.handle}
                </span>
              }
              onClick={() => void block()}
            />
          )}
        </SettingsGroup>
      ),
    });
  return { like, repostMenu, share, menu, likedBy, pop };
}

export function ActionBar({
  post,
  onChange,
  onDeleted,
}: {
  post: Post;
  onChange: (p: PostPatch) => void;
  onDeleted?: (what: Removed) => void;
}) {
  const { t } = useLocales();
  const { open } = useChirp();
  const { like, repostMenu, share, pop } = usePostActions(post, onChange, onDeleted);
  const act = (
    tone: string,
    icon: string,
    label: string,
    n: string | number,
    run: () => void,
    on?: boolean
  ) => (
    <UnstyledButton
      className={css.act}
      data-tone={tone}
      data-on={on || undefined}
      data-pop={(on && pop === tone) || undefined}
      aria-label={label}
      aria-pressed={on}
      onClick={(e) => {
        e.stopPropagation();
        run();
      }}
    >
      <Icon icon={icon} aria-hidden="true" />
      {n}
    </UnstyledButton>
  );
  return (
    <div className={css.actions}>
      {act(
        'reply',
        'solar:chat-round-line-linear',
        t('chirp.post.reply'),
        count(post.replies),
        () => open({ kind: 'compose', replyTo: post })
      )}
      {act(
        'repost',
        'solar:repeat-linear',
        t('chirp.post.repost'),
        count(post.reposts + post.quotes),
        repostMenu,
        post.reposted
      )}
      {act(
        'like',
        post.liked ? 'solar:heart-bold' : 'solar:heart-linear',
        t('chirp.post.like'),
        count(post.likes),
        () => void like(),
        post.liked
      )}
      {act('share', 'solar:plain-2-linear', t('chirp.post.share'), '', share)}
    </div>
  );
}

/** A post in a list; tapping it opens the thread. */
export function PostCard({
  post,
  onChange,
  onDeleted,
}: {
  post: Post;
  onChange: (patch: PostPatch) => void;
  onDeleted?: (what: Removed) => void;
}) {
  const { t } = useLocales();
  const { open } = useChirp();
  const { menu } = usePostActions(post, onChange, onDeleted);
  return (
    <article className={css.post} data-fade-up onClick={() => open({ kind: 'post', id: post.id })}>
      {post.repostedBy && (
        <div className={css.repostLine}>
          <Icon icon="solar:repeat-bold" aria-hidden="true" />
          {t('chirp.post.repostedBy', { name: post.repostedBy.name })}
        </div>
      )}
      <div className={css.postRow}>
        <UnstyledButton
          aria-label={post.author.name}
          style={{ alignSelf: 'flex-start' }}
          onClick={(e) => {
            e.stopPropagation();
            open({ kind: 'profile', id: post.author.id });
          }}
        >
          <Avatar person={post.author} />
        </UnstyledButton>
        <div className={css.postMain}>
          <NameLine author={post.author} created={post.created}>
            <ActionIcon
              className={css.more}
              variant="transparent"
              color="gray"
              size={u(22)}
              aria-label={t('chirp.post.options')}
              onClick={(e) => {
                e.stopPropagation();
                menu();
              }}
            >
              <Icon icon="solar:menu-dots-bold" />
            </ActionIcon>
          </NameLine>
          {post.replyTo && (
            <Text fz={u(14)} className={css.muted}>
              {t('chirp.post.replyingTo')}{' '}
              <span className={css.blue}>@{post.replyTo.handle ?? '…'}</span>
            </Text>
          )}
          {post.body && <RichText text={post.body} />}
          <Media post={post} />
          {post.quote !== undefined && post.quoteOf != null && <QuoteCard post={post.quote} />}
          <ActionBar post={post} onChange={onChange} onDeleted={onDeleted} />
        </div>
      </div>
    </article>
  );
}

/** A list of posts that keeps likes and reposts it changes, and drops deleted ones. */
export function PostList({
  posts,
  setPosts,
  empty,
}: {
  posts: Post[];
  setPosts: (p: Post[]) => void;
  empty?: ReactNode;
}) {
  if (!posts.length) return <>{empty}</>;
  const patch = (id: number, change: PostPatch) =>
    setPosts(posts.map((p) => (p.id === id ? { ...p, ...change } : p)));
  return (
    <div className={css.list}>
      {posts.map((p) => (
        <PostCard
          key={p.key ?? p.id}
          post={p}
          onChange={(c) => patch(p.id, c)}
          onDeleted={(what) =>
            setPosts(
              posts.filter((x) => (what === 'author' ? x.author.id !== p.author.id : x.id !== p.id))
            )
          }
        />
      ))}
    </div>
  );
}

function LikedBy({ id }: { id: number }) {
  const { t } = useLocales();
  const { closeDrawer } = useChirpDrawer();
  const { open } = useChirp();
  const [people, setPeople] = useState<Person[]>();
  useEffect(() => {
    void chirp<{ people: Person[] }>('likedBy', { id }).then((r) => setPeople(r.people ?? []));
  }, [id]);
  if (!people) return null;
  if (!people.length) return <Empty title={t('chirp.post.noLikes')} />;
  return (
    <Stack gap={0}>
      {people.map((p) => (
        <PersonRow
          key={p.id}
          person={p}
          onClick={() => {
            closeDrawer();
            open({ kind: 'profile', id: p.id });
          }}
        />
      ))}
    </Stack>
  );
}

/** Sends a post to someone you've talked to. */
function SharePicker({ post, done }: { post: Post; done: () => void }) {
  const { t } = useLocales();
  const [threads, setThreads] = useState<Thread[]>();
  useEffect(() => {
    void chirp<{ threads: Thread[] }>('inbox').then((r) => setThreads(r.threads ?? []));
  }, []);
  if (!threads) return null;
  if (!threads.length) return <Empty title={t('chirp.dm.noOne')} sub={t('chirp.dm.noOneSub')} />;
  return (
    <Stack gap={0}>
      {threads.map(({ peer }) => (
        <PersonRow
          key={peer.id}
          person={peer}
          onClick={async () => {
            const r = await chirp('send', { id: peer.id, post: post.id });
            if (!r.ok) return;
            done();
            notifyAction('chirp', t('apps.chirp'), t('notify.sentTo', { name: peer.name }));
          }}
        />
      ))}
    </Stack>
  );
}
