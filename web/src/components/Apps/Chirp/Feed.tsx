import { useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { Box, Loader, Stack, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { appIcon } from '../registry';
import { chirp, type Post } from './api';
import { PostList } from './PostCard';
import { Avatar, Empty, useChirp, usePoll } from './ui';
import css from './Chirp.module.css';

/** For you / Following, with a "new posts" pill when something newer arrives. */
export function Feed({ posted }: { posted?: Post }) {
  const { t } = useLocales();
  const { me, open } = useChirp();
  const [tab, setTab] = useState<'all' | 'following'>('all');
  const [posts, setPosts] = useState<Post[]>();
  const [fresh, setFresh] = useState(0);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const keyOf = (p: Post) => p.key ?? String(p.id);
  const known = useRef(new Set<string>());

  // The first load fills the list; later polls only count what is new.
  const reload = usePoll<{ posts: Post[]; more: boolean }>('feed', { tab }, 15000, (r) => {
    if (!r.posts) return;
    if (!posts || !known.current.size) {
      known.current = new Set(r.posts.map(keyOf));
      setPosts(r.posts);
      setMore(!!r.more);
      return;
    }
    setFresh(r.posts.filter((p) => !known.current.has(keyOf(p))).length);
  });
  function show(next: 'all' | 'following') {
    setTab(next);
    setPosts(undefined);
    known.current = new Set();
    setFresh(0);
  }
  function top() {
    known.current = new Set();
    setFresh(0);
    viewport.current?.scrollTo({ top: 0, behavior: 'smooth' });
    reload();
  }
  async function loadMore() {
    if (!posts || loading) return;
    setLoading(true);
    const r = await chirp<{ posts: Post[]; more: boolean }>('feed', { tab, offset: posts.length });
    setLoading(false);
    const add = (r.posts ?? []).filter((p) => !known.current.has(keyOf(p)));
    add.forEach((p) => known.current.add(keyOf(p)));
    setPosts([...posts, ...add]);
    setMore(!!r.more);
  }
  // A post you just made goes on top straight away.
  const list =
    posted && posts && !posts.some((p) => p.id === posted.id) ? [posted, ...posts] : posts;
  return (
    <Box pos="relative" h="100%">
      {fresh > 0 && (
        <UnstyledButton className={css.pill} onClick={top}>
          <Icon icon="solar:arrow-up-linear" aria-hidden="true" />
          {t(fresh === 1 ? 'chirp.feed.newOne' : 'chirp.feed.new', { count: fresh })}
        </UnstyledButton>
      )}
      <PhoneScrollArea
        h="100%"
        viewportRef={viewport}
        onBottomReached={() => more && void loadMore()}
      >
        <div className={css.page}>
          <div className={css.head}>
            <UnstyledButton
              aria-label={t('chirp.profile.title')}
              onClick={() => open({ kind: 'profile', id: me.id })}
            >
              <Avatar person={me} size={36} />
            </UnstyledButton>
            <img className={css.logo} src={appIcon('chirp')} alt={t('apps.chirp')} />
          </div>
          <Box px={u(18)} pb={u(6)}>
            <OffsetSegmentedControl
              fullWidth
              value={tab}
              onChange={(v) => show(v as 'all' | 'following')}
              data={[
                { value: 'all', label: t('chirp.feed.forYou') },
                { value: 'following', label: t('chirp.feed.following') },
              ]}
            />
          </Box>
          {!list ? (
            <Stack align="center" mt={u(80)}>
              <Loader color="var(--cp-blue)" />
            </Stack>
          ) : (
            <PostList
              posts={list}
              setPosts={setPosts}
              empty={
                <Empty
                  title={t(tab === 'following' ? 'chirp.feed.emptyFollowing' : 'chirp.feed.empty')}
                  sub={t('chirp.feed.emptySub')}
                />
              }
            />
          )}
          {loading && (
            <Stack align="center" py={u(16)}>
              <Loader size="sm" color="var(--cp-blue)" />
            </Stack>
          )}
        </div>
      </PhoneScrollArea>
    </Box>
  );
}
