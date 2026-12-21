import { useState } from 'react';
import { Loader, Stack, Text, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { Glass } from '../../Glass';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { BackButton } from '../../PillButton/PillButton';
import { type Post } from './api';
import {
  ActionBar,
  Media,
  PostCard,
  PostList,
  QuoteCard,
  usePostActions,
  type PostPatch,
} from './PostCard';
import { Avatar, BadgeIcon, Empty, RichText, useChirp, usePoll } from './ui';
import css from './Chirp.module.css';

/** One post in full, the post it answers, and its replies. */
export function ThreadPage({ id }: { id: number }) {
  const { t } = useLocales();
  const { back, open } = useChirp();
  const [post, setPost] = useState<Post>();
  const [parent, setParent] = useState<Post | false>(false);
  const [replies, setReplies] = useState<Post[]>([]);
  const [gone, setGone] = useState(false);
  usePoll<{ post: Post; parent: Post | false; replies: Post[] }>('thread', { id }, 10000, (r) => {
    if (!r.ok || !r.post) return setGone(true);
    setPost(r.post);
    setParent(r.parent ?? false);
    setReplies(r.replies ?? []);
  });
  const patch = (change: PostPatch) => post && setPost({ ...post, ...change });
  return (
    <PhoneAppPage
      background="var(--cp-bg)"
      inlinePadding={0}
      header={
        <div className={css.subHead}>
          <BackButton onClick={back} />
          <span className={css.subTitle}>{t('chirp.post.title')}</span>
        </div>
      }
      footer={
        post && (
          <Glass className={css.composer} p={0}>
            <UnstyledButton
              w="100%"
              p={u(14)}
              onClick={() => open({ kind: 'compose', replyTo: post })}
            >
              <Text className={css.muted}>{t('chirp.compose.replyPlaceholder')}</Text>
            </UnstyledButton>
          </Glass>
        )
      }
    >
      {gone ? (
        <Empty title={t('chirp.post.unavailable')} />
      ) : !post ? (
        <Stack align="center" mt={u(80)}>
          <Loader color="var(--cp-blue)" />
        </Stack>
      ) : (
        <>
          {parent && (
            <PostCard
              post={parent}
              onChange={(c) => setParent({ ...parent, ...c })}
              onDeleted={() => setParent(false)}
            />
          )}
          <Main post={post} onChange={patch} onDeleted={back} />
          <PostList
            posts={replies}
            setPosts={setReplies}
            empty={<Empty title={t('chirp.post.noReplies')} />}
          />
        </>
      )}
    </PhoneAppPage>
  );
}

function Main({
  post,
  onChange,
  onDeleted,
}: {
  post: Post;
  onChange: (p: PostPatch) => void;
  onDeleted: () => void;
}) {
  const { t } = useLocales();
  const { open } = useChirp();
  const { likedBy } = usePostActions(post, onChange, onDeleted);
  const when = new Date(post.created * 1000);
  return (
    <div
      className={`${css.post} ${css.big}`}
      style={{ cursor: 'default', borderBottom: '1px solid var(--cp-line)' }}
    >
      <UnstyledButton
        className={css.postRow}
        style={{ alignItems: 'center' }}
        onClick={() => open({ kind: 'profile', id: post.author.id })}
      >
        <Avatar person={post.author} size={46} />
        <div className={css.postMain}>
          <div className={css.nameLine}>
            <b>{post.author.name}</b>
            <BadgeIcon badge={post.author.badge} />
          </div>
          <div className={`${css.nameLine} ${css.muted}`}>@{post.author.handle}</div>
        </div>
      </UnstyledButton>
      {post.replyTo && (
        <Text fz={u(14)} mt={u(8)} className={css.muted}>
          {t('chirp.post.replyingTo')}{' '}
          <span className={css.blue}>@{post.replyTo.handle ?? '…'}</span>
        </Text>
      )}
      {post.body && <RichText text={post.body} />}
      <Media post={post} />
      {post.quoteOf != null && post.quote !== undefined && <QuoteCard post={post.quote} />}
      <Text fz={u(14)} mt={u(12)} className={css.muted}>
        {when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })} ·{' '}
        {when.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
      </Text>
      {(post.reposts > 0 || post.quotes > 0 || post.likes > 0) && (
        <div className={css.stats}>
          <span>
            <b>{post.reposts}</b> {t('chirp.post.reposts')}
          </span>
          <span>
            <b>{post.quotes}</b> {t('chirp.post.quotes')}
          </span>
          <UnstyledButton c="inherit" fz="inherit" onClick={likedBy}>
            <b>{post.likes}</b> {t('chirp.post.likes')}
          </UnstyledButton>
        </div>
      )}
      <ActionBar post={post} onChange={onChange} onDeleted={onDeleted} />
    </div>
  );
}
