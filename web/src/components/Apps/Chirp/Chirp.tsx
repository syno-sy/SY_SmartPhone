import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Loader, Stack } from '@mantine/core';
import { useStackNav } from '../../../hooks/useStackNav';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { useAppActive } from '../appActive';
import AppTemplate from '../AppTemplate';
import { Activity } from './Activity';
import { chirp, type Post, type Session } from './api';
import { Auth } from './Auth';
import { Compose } from './Compose';
import { Feed } from './Feed';
import { ChatPage, Inbox } from './Messages';
import { PeoplePage } from './People';
import { ProfilePage } from './Profile';
import { Search, TagPage } from './Search';
import { EditProfile, SettingsView } from './Settings';
import { ThreadPage } from './Thread';
import { Chirp as Context, type ChirpContext, type View } from './ui';
import css from './Chirp.module.css';

export default function ChirpApp() {
  const { t } = useLocales();
  const active = useAppActive();
  const [session, setSession] = useState<Session>();
  const [posted, setPosted] = useState<Post>();
  const nav = useStackNav<View | null>(null);
  useEffect(() => {
    if (active && !session)
      void chirp<Session>('session').then((r) =>
        setSession(r.ok ? (r as Session) : { limit: 280 })
      );
  }, [active, session]);

  const context = useMemo<ChirpContext | null>(
    () =>
      session?.me
        ? {
            ...session,
            me: session.me,
            open: nav.push,
            back: nav.back,
            refresh: async () => {
              const r = await chirp<Session>('session');
              if (r.ok) setSession(r as Session);
            },
            setSession: (s) => {
              nav.reset();
              setSession(s);
            },
          }
        : null,
    // nav's functions are new each render but always act on the same stack.
    [session]
  );

  if (!session)
    return (
      <PhoneAppPage background="var(--cp-bg)" className={css.root}>
        <Stack align="center" mt={u(300)}>
          <Loader color="var(--cp-blue)" />
        </Stack>
      </PhoneAppPage>
    );
  if (!context) return <Auth onDone={setSession} />;

  const view = nav.current;
  let subpage: ReactNode;
  switch (view?.kind) {
    case 'post':
      subpage = <ThreadPage key={view.id} id={view.id} />;
      break;
    case 'profile':
      subpage = <ProfilePage key={`${view.id}:${view.handle}`} id={view.id} handle={view.handle} />;
      break;
    case 'tag':
      subpage = <TagPage key={view.tag} tag={view.tag} />;
      break;
    case 'compose':
      subpage = (
        <Compose
          replyTo={view.replyTo}
          quote={view.quote}
          onPosted={(p) => {
            if (!view.replyTo) setPosted(p);
            nav.back();
          }}
        />
      );
      break;
    case 'chat':
      subpage = <ChatPage key={view.peer.id} peer={view.peer} />;
      break;
    case 'people':
      subpage = <PeoplePage key={view.mode + view.id} mode={view.mode} id={view.id} />;
      break;
    case 'settings':
      subpage = <SettingsView />;
      break;
    case 'edit':
      subpage = <EditProfile />;
      break;
    case 'addAccount':
      subpage = <Auth onCancel={nav.back} onDone={context.setSession} />;
  }
  return (
    <Context.Provider value={context}>
      <AppTemplate
        key={session.me!.id}
        persistKey="chirp"
        defaultTab="home"
        subpage={subpage}
        onExitSubpage={nav.back}
        hideDock={!!view}
        dockAction={{
          icon: 'solar:pen-new-square-bold',
          label: t('chirp.compose.new'),
          onClick: () => nav.push({ kind: 'compose' }),
        }}
        pageProps={{
          className: view ? `${css.root} ${css.sub}` : css.root,
          background: 'var(--cp-bg)',
          inlinePadding: 0,
        }}
        tabs={[
          {
            value: 'home',
            label: t('chirp.tabs.home'),
            icon: 'solar:home-2-bold',
            fullHeight: true,
            panel: <Feed posted={posted} />,
          },
          {
            value: 'search',
            label: t('chirp.tabs.search'),
            icon: 'solar:magnifer-bold',
            fullHeight: true,
            panel: <Search />,
          },
          {
            value: 'activity',
            label: t('chirp.tabs.activity'),
            icon: 'solar:bell-bold',
            badge: session.me!.requests || undefined,
            fullHeight: true,
            panel: <Activity />,
          },
          {
            value: 'messages',
            label: t('chirp.tabs.messages'),
            icon: 'solar:letter-bold',
            fullHeight: true,
            panel: <Inbox />,
          },
        ]}
      />
    </Context.Provider>
  );
}
