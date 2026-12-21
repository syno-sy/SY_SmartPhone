import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { Loader, Stack, TextInput, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { BackButton } from '../../PillButton/PillButton';
import { chirp, type Person, type Post, type Tag } from './api';
import { PostList } from './PostCard';
import { Empty, PersonRow, useChirp, usePoll } from './ui';
import css from './Chirp.module.css';

export function TagRows({ tags, onPick }: { tags: Tag[]; onPick: (tag: string) => void }) {
  const { t } = useLocales();
  return (
    <>
      {tags.map((tag) => (
        <UnstyledButton
          key={tag.tag}
          className={css.trend}
          onClick={() => onPick(tag.tag)}
          data-fade-up
        >
          <b>#{tag.tag}</b>
          <small>
            {t(tag.posts === 1 ? 'chirp.search.postsOne' : 'chirp.search.posts', {
              count: tag.posts,
            })}
          </small>
        </UnstyledButton>
      ))}
    </>
  );
}

/** People and hashtags; trending hashtags while the field is empty. */
export function Search() {
  const { t } = useLocales();
  const { open } = useChirp();
  const [q, setQ] = useState('');
  const [trending, setTrending] = useState<Tag[]>();
  const [found, setFound] = useState<{ people: Person[]; tags: Tag[] }>();
  usePoll<{ tags: Tag[] }>('trending', {}, 60000, (r) => setTrending(r.tags ?? []));
  useEffect(() => {
    const query = q.trim();
    if (!query) return setFound(undefined);
    const timer = setTimeout(
      () =>
        void chirp<{ people: Person[]; tags: Tag[] }>('search', { q: query }).then((r) =>
          setFound({ people: r.people ?? [], tags: r.tags ?? [] })
        ),
      250
    );
    return () => clearTimeout(timer);
  }, [q]);
  const tag = (name: string) => open({ kind: 'tag', tag: name });
  return (
    <PhoneScrollArea h="100%">
      <div className={css.page}>
        <div className={`${css.inset} ${css.title}`}>{t('chirp.tabs.search')}</div>
        <TextInput
          className={css.field}
          mt={u(10)}
          radius="xl"
          value={q}
          onChange={(e) => setQ(e.currentTarget.value)}
          placeholder={t('chirp.search.placeholder')}
          aria-label={t('chirp.search.placeholder')}
          leftSection={<Icon icon="solar:magnifer-linear" />}
        />
        {found ? (
          found.people.length + found.tags.length === 0 ? (
            <Empty
              title={t('chirp.search.none', { q: q.trim() })}
              sub={t('chirp.search.noneSub')}
            />
          ) : (
            <>
              {found.people.length > 0 && (
                <div className={css.section}>{t('chirp.search.people')}</div>
              )}
              {found.people.map((p) => (
                <PersonRow key={p.id} person={p} />
              ))}
              {found.tags.length > 0 && <div className={css.section}>{t('chirp.search.tags')}</div>}
              <TagRows tags={found.tags} onPick={tag} />
            </>
          )
        ) : (
          <>
            <div className={css.section}>{t('chirp.search.trending')}</div>
            {trending?.length === 0 && (
              <Empty title={t('chirp.search.noTrends')} sub={t('chirp.search.noTrendsSub')} />
            )}
            <TagRows tags={trending ?? []} onPick={tag} />
          </>
        )}
      </div>
    </PhoneScrollArea>
  );
}

export function TagPage({ tag }: { tag: string }) {
  const { t } = useLocales();
  const { back } = useChirp();
  const [posts, setPosts] = useState<Post[]>();
  usePoll<{ posts: Post[] }>('tag', { tag }, 0, (r) => setPosts(r.posts ?? []));
  return (
    <PhoneAppPage
      background="var(--cp-bg)"
      inlinePadding={0}
      header={
        <div className={css.subHead}>
          <BackButton onClick={back} />
          <span className={css.subTitle}>#{tag}</span>
        </div>
      }
    >
      {posts ? (
        <PostList
          posts={posts}
          setPosts={setPosts}
          empty={<Empty title={t('chirp.search.tagEmpty', { tag })} />}
        />
      ) : (
        <Stack align="center" mt={u(80)}>
          <Loader color="var(--cp-blue)" />
        </Stack>
      )}
    </PhoneAppPage>
  );
}
