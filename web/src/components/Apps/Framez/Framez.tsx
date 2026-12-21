import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Button, Group, Stack, Text, Title } from '@mantine/core';
import { useStackNav } from '../../../hooks/useStackNav';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { BackButton } from '../../PillButton/PillButton';
import { useAppStatusBar } from '../appActive';
import AppTemplate, { createAppTabs } from '../AppTemplate';
import MessageAvatar from '../Message/MessageAvatar';
import { Portrait } from './Account';
import { usePosts, type Person, type Post, type Profile } from './api';
import Auth, { auth } from './Auth';
import { Chat, Inbox } from './Conversation';
import { Live } from './Live';
import NewPost from './NewPost';
import { Connections, Directory, type Mode } from './People';
import PostCard from './PostCard';
import ProfileView, { PostGrid } from './ProfileView';
import { Stories, storyRing, type Story } from './Stories';
import { Viewer } from './Viewer';
import classes from './Framez.module.css';

type Screen =
  | { kind: 'tabs' }
  | { kind: 'profile'; id: number }
  | { kind: 'post'; post: Post }
  | { kind: 'chat'; peer: Person }
  | { kind: 'connections'; profile: Profile; mode: Mode }
  | { kind: 'story'; items: Story[]; start: number }
  | { kind: 'live'; id?: number };
const root = {
  background: 'var(--fz-bg)',
  color: 'var(--fz-ink)',
  '--app-accent': 'var(--fz-ink)',
  '--pill-accent': 'var(--fz-ink)',
};
function Tab({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Stack h="100%" gap={0}>
      <Group px={u(18)} h={u(60)} justify="space-between" style={{ flexShrink: 0 }}>
        <Title order={1} fz={u(action ? 34 : 28)} className={action ? classes.logo : undefined}>
          {title}
        </Title>
        {action}
      </Group>
      <PhoneScrollArea flex={1} mih={0}>
        {children}
      </PhoneScrollArea>
    </Stack>
  );
}

export default function Framez() {
  const [session, setSession] = useState(0);
  const [authenticated, setAuthenticated] = useState(false);
  const enter = useCallback(() => setAuthenticated(true), []);
  const exit = useCallback(() => setAuthenticated(false), []);
  useAppStatusBar();
  if (!authenticated)
    return (
      <PhoneAppPage inlinePadding={0} styles={{ root }}>
        <Auth enter={enter} />
      </PhoneAppPage>
    );
  return (
    <Session
      key={session}
      refresh={() => setSession((n) => n + 1)}
      logout={async () => {
        if ((await auth('logout')).ok) exit();
      }}
      signedOut={exit}
    />
  );
}
function Session({
  refresh,
  logout,
  signedOut,
}: {
  signedOut: () => void;
  refresh: () => void;
  logout: () => void;
}) {
  const { t } = useLocales();
  const { current, push, back, reset } = useStackNav<Screen>({ kind: 'tabs' });

  const [stories, setStories] = useState<Story[]>([]);
  const storyOffset = useRef(0);
  const feed = usePosts('getFeed');
  const own = usePosts('getProfile');
  const me = own.profile;
  useEffect(() => {
    if (own.error === 'framez.login') signedOut();
  }, [own.error, signedOut]);

  const [liked, setLiked] = useState(false);
  const [section, setSection] = useState<string | null>(null);
  const profile = (id: number) => push({ kind: 'profile', id });
  const post = (post: Post) => push({ kind: 'post', post });
  const chat = (peer: Person) => push({ kind: 'chat', peer });
  const connections = (profile: Profile, mode: Mode) =>
    push({ kind: 'connections', profile, mode });
  const [photo, preview] = useState('');
  const profileProps = {
    ring: me ? storyRing(stories, me.id, current.kind === 'profile' ? current.id : me.id) : 'none',
    preview,
    onOpenPost: post,
    connections,
    chat,
    refresh,
    logout,
    onFollow: () => {
      own.reload();
      feed.reload();
    },
  };
  const visible = feed.posts.filter((p) => !liked || p.liked);
  const more = feed.more && (
    <Button fullWidth variant="subtle" color="gray" onClick={feed.loadMore}>
      {t('framez.loadMore')}
    </Button>
  );
  let subpage: ReactNode;
  switch (current.kind) {
    case 'connections':
      subpage = (
        <Connections
          key={current.profile.id}
          initial={current.mode}
          profile={current.profile}
          open={profile}
          back={back}
          refresh={() => {
            own.reload();
            feed.reload();
          }}
        />
      );
      break;
    case 'profile':
      subpage = <ProfileView key={current.id} id={current.id} back={back} {...profileProps} />;
      break;
    case 'chat':
      subpage = <Chat peer={current.peer} back={back} open={() => profile(current.peer.id)} />;
      break;
    case 'story':
      subpage = (
        <Viewer
          openProfile={(id) => {
            back();
            profile(id);
          }}
          items={current.items}
          start={current.start}
          back={back}
          me={me?.id}
        />
      );
      break;
    case 'live':
      subpage = <Live back={back} id={current.id} />;
      break;
    case 'post':
      subpage = (
        <Stack h="100%">
          <Group px={u(16)}>
            <BackButton onClick={back} />
          </Group>
          <PhoneScrollArea flex={1} mih={0}>
            <PostCard
              me={me}
              post={feed.posts.find((p) => p.id === current.post.id) ?? current.post}
              onOpenProfile={profile}
              onUpdate={feed.updatePost}
              onDeleted={(id) => {
                feed.remove(id);
                own.reload();
                back();
              }}
            />
          </PhoneScrollArea>
        </Stack>
      );
      break;
  }
  const tabs = createAppTabs([
    {
      label: t('framez.feed'),
      icon: 'solar:home-2-bold',
      fullHeight: true,
      panel: (
        <Tab
          title={liked ? t('framez.liked') : t('apps.framez')}
          action={
            <ActionIcon
              radius="xl"
              variant="light"
              color={liked ? '#ff3040' : 'gray'}
              size={u(44)}
              aria-pressed={liked}
              aria-label={t('framez.liked')}
              onClick={() => setLiked(!liked)}
            >
              <Icon icon="solar:heart-bold" fontSize={u(22)} />
            </ActionIcon>
          }
        >
          {me && !liked && (
            <Stories
              stories={stories}
              setStories={setStories}
              offset={storyOffset}
              me={me}
              show={(items, start) => push({ kind: 'story', items, start })}
              live={(id) => push({ kind: 'live', id })}
            />
          )}
          {feed.loaded && !visible.length && (
            <Text c="dimmed" ta="center" py={u(40)}>
              {t(feed.failed ? 'framez.errors.failed' : 'framez.noPosts')}
            </Text>
          )}
          {visible.map((p) => (
            <PostCard
              controlled
              key={p.id}
              post={p}
              me={me}
              onOpenProfile={profile}
              onDeleted={(id) => {
                feed.remove(id);
                own.reload();
              }}
              onUpdate={feed.updatePost}
            />
          ))}
          {more}
        </Tab>
      ),
    },
    {
      label: t('framez.search'),
      icon: 'solar:magnifer-linear',
      fullHeight: true,
      panel: (
        <PhoneScrollArea h="100%">
          <Directory onPick={(p) => profile(p.id)}>
            <PostGrid posts={feed.posts} open={post} explore />
            {more}
          </Directory>
        </PhoneScrollArea>
      ),
    },
    {
      label: t('framez.newPost'),
      icon: 'lucide:plus',
      fullHeight: true,
      panel: (selectTab) => (
        <PhoneScrollArea h="100%">
          <NewPost
            me={me}
            onShared={() => {
              setLiked(false);
              feed.reload();
              own.reload();
              selectTab('1');
            }}
          />
        </PhoneScrollArea>
      ),
    },
    {
      label: t('framez.messages'),
      icon: 'solar:plain-bold',
      fullHeight: true,
      panel: <Tab title={t('framez.messages')}>{section === '4' && <Inbox pick={chat} />}</Tab>,
    },
    {
      label: t('framez.profile'),
      icon: me ? <MessageAvatar size={26} name={me.username} src={me.avatar} /> : 'solar:user-bold',
      fullHeight: true,
      panel: <ProfileView {...profileProps} own={own} />,
    },
  ]);
  const profilePage = current.kind === 'profile' || (current.kind === 'tabs' && section === '5');
  // The profile banner and live video reach behind the status bar.
  const fullBleed = profilePage || current.kind === 'live';
  return (
    <AppTemplate
      tabs={tabs}
      persistKey="framez"
      statusBar={current.kind === 'live' || photo ? 'light' : undefined}
      subpage={subpage}
      onExitSubpage={reset}
      onTabChange={setSection}
      hideDock={
        !!photo || current.kind === 'story' || current.kind === 'chat' || current.kind === 'live'
      }
      pageProps={{
        className: classes.page,
        inlinePadding: 0,
        bottomInset: 0,
        styles: {
          root: profilePage
            ? {
                ...root,
                background: 'linear-gradient(var(--fz-banner),var(--fz-bg) ' + u(370) + ')',
              }
            : root,
          content: { padding: 0, paddingTop: fullBleed ? 0 : 'var(--page-safe-top)' },
        },
      }}
    >
      <Portrait src={photo} close={() => preview('')} />
    </AppTemplate>
  );
}
