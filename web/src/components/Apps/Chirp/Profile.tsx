import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Box, Button, Group, Loader, Stack, Text, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { phoneLength as u } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { SettingsGlyph, SettingsGroup, SettingsItem } from '../Settings/SettingsList';
import { chirp, type Post, type Profile } from './api';
import { PostList } from './PostCard';
import {
  Avatar,
  BadgeIcon,
  Empty,
  FollowButton,
  RichText,
  useChirp,
  useChirpDrawer,
  usePoll,
} from './ui';
import css from './Chirp.module.css';

type Tab = 'posts' | 'replies' | 'media' | 'likes';

export function ProfilePage({ id, handle }: { id?: number; handle?: string }) {
  const { t } = useLocales();
  const { back, open } = useChirp();
  const { openDrawer, closeDrawer } = useChirpDrawer();
  const { openConfirmModal } = usePhoneModal();
  const [profile, setProfile] = useState<Profile>();
  const [missing, setMissing] = useState(false);
  const reload = usePoll<{ profile: Profile }>('profile', { id, handle }, 0, (r) => {
    if (!r.ok || !r.profile) return setMissing(true);
    setProfile(r.profile);
  });

  async function block(on: boolean) {
    if (!profile) return;
    closeDrawer();
    if (
      on &&
      !(await openConfirmModal({
        title: t('chirp.block.title', { handle: profile.handle }),
        description: t('chirp.block.note'),
        confirmLabel: t('chirp.block.block'),
        danger: true,
      }))
    )
      return;
    if (!(await chirp('block', { id: profile.id, on })).ok) return;
    notifyAction(
      'chirp',
      t('apps.chirp'),
      t(on ? 'notify.blocked' : 'notify.unblocked', { name: '@' + profile.handle })
    );
    reload();
  }
  const menu = () =>
    profile &&
    openDrawer({
      title: '@' + profile.handle,
      children: (
        <SettingsGroup>
          <SettingsItem
            icon={<SettingsGlyph icon="solar:user-block-bold" from="#ff6b6b" to="#e5383b" />}
            label={
              <span className={profile.blocked ? undefined : css.danger}>
                {t(profile.blocked ? 'chirp.block.unblock' : 'chirp.block.block')} @{profile.handle}
              </span>
            }
            onClick={() => void block(!profile.blocked)}
          />
        </SettingsGroup>
      ),
    });

  const header = (
    <div className={css.subHead}>
      <BackButton onClick={back} />
    </div>
  );
  if (missing)
    return (
      <PhoneAppPage background="var(--cp-bg)" inlinePadding={0} header={header}>
        <Empty title={t('chirp.profile.missing')} sub={t('chirp.profile.missingSub')} />
      </PhoneAppPage>
    );
  if (!profile)
    return (
      <PhoneAppPage background="var(--cp-bg)" inlinePadding={0} header={header}>
        <Stack align="center" mt={u(80)}>
          <Loader color="var(--cp-blue)" />
        </Stack>
      </PhoneAppPage>
    );
  const joined = new Date(profile.created * 1000).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
  const hidden = profile.locked || profile.blockedMe || profile.blocked;
  return (
    <PhoneAppPage background="var(--cp-bg)" inlinePadding={0} className={css.full}>
      <div className={css.banner}>
        {profile.banner && <img src={profile.banner} alt="" />}
        <div className={css.bannerBack}>
          <BackButton onClick={back} />
          <Group gap={u(8)} wrap="nowrap">
            {profile.mine ? (
              <>
                <PillButton
                  icon="solar:settings-bold"
                  aria-label={t('chirp.settings.title')}
                  onClick={() => open({ kind: 'settings' })}
                />
                <PillButton onClick={() => open({ kind: 'edit' })}>
                  {t('chirp.profile.edit')}
                </PillButton>
              </>
            ) : (
              <>
                <PillButton
                  icon="solar:menu-dots-bold"
                  aria-label={t('chirp.post.options')}
                  onClick={menu}
                />
                {!profile.blocked && !profile.blockedMe && (
                  <>
                    <PillButton
                      icon="solar:letter-bold"
                      aria-label={t('chirp.dm.message')}
                      onClick={() => open({ kind: 'chat', peer: profile })}
                    />
                    <FollowButton profile={profile} onChange={() => reload()} />
                  </>
                )}
              </>
            )}
          </Group>
        </div>
      </div>
      <div className={css.profileTop}>
        <div className={css.bigAvatar}>
          <Avatar person={profile} size={80} />
        </div>
      </div>
      <Stack gap={u(8)} px={u(18)} pt={u(10)}>
        <div>
          <Group gap={u(4)} wrap="nowrap">
            <Text fz={u(21)} fw={800} truncate>
              {profile.name}
            </Text>
            <BadgeIcon badge={profile.badge} />
            {profile.private && (
              <Icon
                icon="solar:lock-keyhole-minimalistic-bold"
                aria-label={t('chirp.profile.private')}
              />
            )}
          </Group>
          <Group gap={u(6)}>
            <Text className={css.muted} fz={u(15)}>
              @{profile.handle}
            </Text>
            {profile.followsYou && (
              <span className={css.chip}>{t('chirp.profile.followsYou')}</span>
            )}
          </Group>
        </div>
        {profile.bio && <RichText text={profile.bio} />}
        <Text fz={u(14)} className={css.muted}>
          <Icon icon="solar:calendar-linear" aria-hidden="true" />{' '}
          {t('chirp.profile.joined', { date: joined })}
        </Text>
        <div className={css.counts}>
          <UnstyledButton
            disabled={hidden}
            onClick={() => open({ kind: 'people', mode: 'following', id: profile.id })}
          >
            <b>{profile.following}</b> {t('chirp.profile.following')}
          </UnstyledButton>
          <UnstyledButton
            disabled={hidden}
            onClick={() => open({ kind: 'people', mode: 'followers', id: profile.id })}
          >
            <b>{profile.followers}</b> {t('chirp.profile.followers')}
          </UnstyledButton>
        </div>
      </Stack>
      {profile.blockedMe ? (
        <State
          icon="solar:user-block-bold"
          title={t('chirp.profile.blockedMe', { handle: profile.handle })}
        />
      ) : profile.blocked ? (
        <State
          icon="solar:user-block-bold"
          title={t('chirp.profile.blocked', { handle: profile.handle })}
        >
          <Button mt={u(14)} radius="xl" className={css.inverse} onClick={() => void block(false)}>
            {t('chirp.block.unblock')}
          </Button>
        </State>
      ) : profile.locked ? (
        <State
          icon="solar:lock-keyhole-bold"
          title={t('chirp.profile.privateTitle')}
          sub={t('chirp.profile.privateSub')}
        />
      ) : (
        <ProfilePosts key={String(profile.followed)} profile={profile} />
      )}
      <Box h={u(40)} />
    </PhoneAppPage>
  );
}

function State({
  icon,
  title,
  sub,
  children,
}: {
  icon: string;
  title: string;
  sub?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={css.state}>
      <Icon icon={icon} aria-hidden="true" />
      <Text fw={800} fz={u(19)} mt={u(10)}>
        {title}
      </Text>
      {sub && (
        <Text className={css.muted} fz={u(14)} mt={u(4)}>
          {sub}
        </Text>
      )}
      {children}
    </div>
  );
}

function ProfilePosts({ profile }: { profile: Profile }) {
  const { t } = useLocales();
  const [tab, setTab] = useState<Tab>('posts');
  const [posts, setPosts] = useState<Post[]>();
  usePoll<{ posts: Post[] }>('posts', { id: profile.id, tab }, 0, (r) => setPosts(r.posts ?? []));
  const mineEmpty = profile.mine && tab === 'posts';
  return (
    <>
      <Box px={u(18)} pt={u(14)} pb={u(4)}>
        <OffsetSegmentedControl
          fullWidth
          value={tab}
          onChange={(v) => {
            setTab(v as Tab);
            setPosts(undefined);
          }}
          data={(['posts', 'replies', 'media', 'likes'] as const).map((v) => ({
            value: v,
            label: t('chirp.profile.' + v),
          }))}
        />
      </Box>
      {posts ? (
        <PostList
          posts={posts}
          setPosts={setPosts}
          empty={
            <Empty
              title={t(mineEmpty ? 'chirp.profile.noPostsMine' : 'chirp.profile.noPosts')}
              sub={mineEmpty ? t('chirp.profile.noPostsMineSub') : undefined}
            />
          }
        />
      ) : (
        <Stack align="center" mt={u(40)}>
          <Loader color="var(--cp-blue)" />
        </Stack>
      )}
    </>
  );
}
