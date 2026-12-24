import { useEffect, useState } from 'react';
import { Button, Loader, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { phoneLength as u } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import { GalleryPicker } from '../../GalleryPicker/GalleryPicker';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { useAppActive, useAppStatusBar } from '../appActive';
import { useCaptures } from '../Framez/NewPost';
import MessageAvatar from '../Message/MessageAvatar';
import { ACCENT, huddle, type Channel as ChannelRow, type Me, type ServerInfo } from './api';
import { Auth } from './Auth';
import { Channel } from './Channel';
import { Home } from './Home';
import { Members } from './Members';
import { ServerSettings } from './ServerSettings';
import css from './Huddle.module.css';

type View =
  | { name: 'home' }
  | { name: 'channel'; server: ServerInfo; channel: ChannelRow }
  | { name: 'settings'; server: ServerInfo }
  | { name: 'members'; server: ServerInfo; from: View };

/** Display name, picture and sign out. */
function ProfileSheet({
  me,
  done,
  logout,
}: {
  me: Me;
  done: (me: Me) => void;
  logout: () => void;
}) {
  const { t } = useLocales();
  const images = useCaptures();
  const [name, setName] = useState(me.name);
  const [photo, setPhoto] = useState<{ id: string; src: string }>();
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    const r = await huddle<{ me: Me }>('profile', { name: name.trim(), photoId: photo?.id });
    if (!r.ok || !r.me) return setError(t(r.error ?? 'huddle.errors.failed'));
    done(photo ? { ...r.me, avatar: r.me.avatar ?? photo.src } : r.me);
  }
  return (
    <Stack gap={u(14)} pb={u(10)}>
      <UnstyledButton
        pos="relative"
        mx="auto"
        aria-label={t('huddle.profile.photo')}
        onClick={() => setPicker(true)}
      >
        <MessageAvatar
          size={84}
          name={name || me.name}
          src={photo?.src ?? me.avatar ?? undefined}
        />
      </UnstyledButton>
      <Text ta="center" c="dimmed" fz={u(14)}>
        @{me.username}
      </Text>
      {picker && (
        <GalleryPicker
          imagesOnly
          immediate
          library={images}
          onClose={() => setPicker(false)}
          onAdd={([item]) => {
            setPicker(false);
            if (item) setPhoto(item);
          }}
        />
      )}
      <TextInput
        label={t('huddle.auth.displayName')}
        maxLength={30}
        value={name}
        error={error || undefined}
        onChange={(e) => {
          setName(e.currentTarget.value);
          setError('');
        }}
      />
      <Button
        size="lg"
        radius="xl"
        color={ACCENT}
        disabled={!name.trim()}
        onClick={() => void save()}
      >
        {t('huddle.profile.save')}
      </Button>
      <Button size="lg" radius="xl" color="red" variant="light" onClick={logout}>
        {t('huddle.profile.logout')}
      </Button>
    </Stack>
  );
}

export default function Huddle() {
  useAppStatusBar();
  const { t } = useLocales();
  const active = useAppActive();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const { openConfirmModal } = usePhoneModal();
  const [me, setMe] = useState<Me | false>();
  const [server, setServer] = useState<number>();
  const [view, setView] = useState<View>({ name: 'home' });
  useEffect(() => {
    if (active && me === undefined)
      void huddle<{ me: Me | false }>('session').then((r) => setMe(r.me ?? false));
  }, [active, me]);

  if (me === undefined)
    return (
      <PhoneAppPage className={css.root} background="var(--hv-chat)">
        <Stack align="center" mt={u(300)}>
          <Loader color={ACCENT} />
        </Stack>
      </PhoneAppPage>
    );
  if (!me) return <Auth onDone={setMe} />;

  const home = () => setView({ name: 'home' });
  async function logout() {
    closeDrawer();
    const ok = await openConfirmModal({
      title: t('huddle.profile.logoutTitle'),
      description: t('huddle.profile.logoutNote'),
      confirmLabel: t('huddle.profile.logout'),
      danger: true,
    });
    if (ok && (await huddle('logout')).ok) {
      setMe(false);
      setServer(undefined);
      home();
    }
  }
  function profile(self: Me) {
    openDrawer({
      title: t('huddle.profile.title'),
      children: (
        <ProfileSheet
          me={self}
          logout={() => void logout()}
          done={(next) => {
            closeDrawer();
            setMe(next);
            notifyAction('huddle', t('apps.huddle'), t('huddle.profile.saved'));
          }}
        />
      ),
    });
  }

  if (view.name === 'channel')
    return (
      <Channel
        key={view.channel.id}
        me={me}
        server={view.server}
        channel={view.channel}
        back={home}
        openMembers={() => setView({ name: 'members', server: view.server, from: view })}
      />
    );
  if (view.name === 'settings')
    return (
      <ServerSettings
        server={view.server}
        back={home}
        gone={() => {
          setServer(undefined);
          home();
        }}
        openMembers={() => setView({ name: 'members', server: view.server, from: view })}
      />
    );
  if (view.name === 'members')
    return <Members server={view.server} back={() => setView(view.from)} />;
  return (
    <Home
      me={me}
      server={server}
      setServer={setServer}
      openChannel={(channel, info) => setView({ name: 'channel', server: info, channel })}
      openSettings={(info) => setView({ name: 'settings', server: info })}
      openProfile={() => profile(me)}
    />
  );
}
