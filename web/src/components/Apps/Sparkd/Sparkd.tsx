import { useEffect, useState, type ReactNode } from 'react';
import { Loader, Stack } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { useAppActive } from '../appActive';
import AppTemplate from '../AppTemplate';
import { sparkd, type Match, type Me } from './api';
import { Chat, Chats } from './Chats';
import { Deck } from './Deck';
import { MatchPage } from './MatchPage';
import { Profile } from './Profile';
import { Signup } from './Signup';
import css from './Sparkd.module.css';

type View =
  | { kind: 'tabs' }
  | { kind: 'match'; match: Pick<Match, 'id' | 'peer'> }
  | { kind: 'chat'; match: Match };

export default function Sparkd() {
  const { t } = useLocales();
  const active = useAppActive();
  const [me, setMe] = useState<Me | false>();
  const [view, setView] = useState<View>({ kind: 'tabs' });
  useEffect(() => {
    if (active && me === undefined)
      void sparkd<{ profile: Me | false }>('me').then((r) => setMe(r.profile ?? false));
  }, [active, me]);

  if (me === undefined)
    return (
      <PhoneAppPage background="var(--sp-bg)">
        <Stack align="center" mt={u(300)}>
          <Loader color="var(--sp-pink)" />
        </Stack>
      </PhoneAppPage>
    );
  if (!me) return <Signup onDone={setMe} />;

  const tabs = () => setView({ kind: 'tabs' });
  let subpage: ReactNode;
  if (view.kind === 'match')
    subpage = (
      <MatchPage
        me={me}
        match={view.match}
        onClose={tabs}
        onChat={() =>
          setView({ kind: 'chat', match: { ...view.match, created: Date.now() / 1000 } })
        }
      />
    );
  if (view.kind === 'chat') subpage = <Chat match={view.match} back={tabs} />;
  return (
    <AppTemplate
      persistKey="sparkd"
      defaultTab="discover"
      subpage={subpage}
      onExitSubpage={tabs}
      hideDock={view.kind !== 'tabs'}
      pageProps={{
        className: css.root,
        background: 'var(--sp-bg)',
        inlinePadding: 0,
      }}
      tabs={[
        {
          value: 'discover',
          label: t('sparkd.tabs.discover'),
          icon: 'solar:hearts-bold-duotone',
          fullHeight: true,
          panel: <Deck me={me} onMatch={(match) => setView({ kind: 'match', match })} />,
        },
        {
          value: 'chats',
          label: t('sparkd.tabs.chats'),
          icon: 'solar:chat-round-dots-bold',
          fullHeight: true,
          panel: (go) => <Chats go={go} open={(match) => setView({ kind: 'chat', match })} />,
        },
        {
          value: 'profile',
          label: t('sparkd.tabs.profile'),
          icon: 'solar:user-bold',
          fullHeight: true,
          panel: <Profile me={me} onChange={setMe} />,
        },
      ]}
    />
  );
}
