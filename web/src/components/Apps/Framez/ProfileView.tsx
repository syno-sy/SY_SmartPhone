import { Icon } from '@iconify/react';
import { ActionIcon, Box, Button, Group, Stack, Text, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { settings as phoneSettings } from '../../../publicConfig';
import { phoneLength as u } from '../../../theme/theme';
import { MediaGrid } from '../../MediaGrid/MediaGrid';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { BackButton } from '../../PillButton/PillButton';
import MessageAvatar from '../Message/MessageAvatar';
import { AccountSheet, accountSheet } from './Account';
import { usePosts, type Person, type Post, type Profile } from './api';
import { Follow, Name, type Mode } from './People';
import type { StoryRing } from './Stories';
import classes from './Framez.module.css';

type Props = {
  ring: StoryRing;
  id?: number;
  own?: ReturnType<typeof usePosts>;
  preview: (src: string) => void;
  onOpenPost: (p: Post) => void;
  connections: (profile: Profile, mode: Mode) => void;
  chat: (p: Person) => void;
  refresh: () => void;
  logout: () => void;
  onFollow: () => void;
  back?: () => void;
};
export default function ProfileView(props: Props) {
  return props.own ? <ProfileBody {...props} page={props.own} /> : <Other {...props} />;
}
function Other(props: Props) {
  const page = usePosts('getProfile', props.id);
  return <ProfileBody {...props} page={page} />;
}
function ProfileBody({
  page,
  ring,
  preview,
  onOpenPost,
  connections,
  chat,
  refresh,
  logout,
  onFollow,
  back,
}: Props & { page: ReturnType<typeof usePosts> }) {
  const { t } = useLocales();
  const { openDrawer } = usePhoneDrawer();
  const { loaded, profile, posts, more, loadMore, reload } = page;
  if (!profile)
    return (
      <Stack>
        {back && <BackButton onClick={back} />}
        {loaded && <Text ta="center">{t('framez.errors.failed')}</Text>}
      </Stack>
    );
  const account = (initial: 'menu' | 'edit') =>
    openDrawer({
      title: '',
      withCloseButton: false,
      styles: accountSheet,
      children: (
        <AccountSheet
          initial={initial}
          profile={profile}
          refresh={refresh}
          logout={logout}
          requests={() => connections(profile, 'requests')}
        />
      ),
    });
  const locked = profile.locked && !profile.mine && !profile.followed;
  return (
    <PhoneScrollArea h="100%">
      <Stack gap={u(22)} className={classes.profile}>
        {/* Config.DefaultBannerPhoto, faded in behind the profile header. */}
        <Box
          aria-hidden
          className={classes.banner}
          style={{ backgroundImage: `url("${phoneSettings.defaultBannerPhoto}")` }}
        />
        <Stack gap={u(12)} px={u(20)} className={classes.profileHead}>
          <Group justify="space-between" h={u(44)}>
            {back && <BackButton onClick={back} />}
            {profile.mine && (
              <ActionIcon
                ml="auto"
                radius="xl"
                size={u(44)}
                variant="light"
                color="gray"
                aria-label={t('framez.menu')}
                onClick={() => account('menu')}
              >
                <Icon icon="lucide:menu" fontSize={u(20)} />
              </ActionIcon>
            )}
          </Group>
          <UnstyledButton
            disabled={!profile.avatar}
            aria-label={t('framez.photo')}
            onClick={() => profile.avatar && preview(profile.avatar)}
            className={classes.portrait}
            data-story={ring}
          >
            <MessageAvatar name={profile.username} src={profile.avatar} size={104} />
          </UnstyledButton>
          <Stack gap={u(4)}>
            <Text fz={u(30)} fw={700} lh={1.2}>
              {profile.displayName || profile.username}
            </Text>
            <Box c="var(--fz-muted)">
              <Name person={{ ...profile, username: '@' + profile.username }} />
            </Box>
          </Stack>
          {profile.bio && (
            <Text fz={u(15)} style={{ overflowWrap: 'anywhere' }}>
              {profile.bio}
            </Text>
          )}
          <Group grow gap={0} my={u(10)}>
            {(['posts', 'followers', 'following'] as const).map((key) => (
              <UnstyledButton
                className={classes.stat}
                key={key}
                disabled={key === 'posts'}
                onClick={() => key !== 'posts' && connections(profile, key)}
              >
                <Text fw={650} lh={1.1} fz={u(26)}>
                  {profile[key]}
                </Text>
                <Text c="var(--fz-muted)" fz={u(13)}>
                  {t('framez.' + key)}
                </Text>
              </UnstyledButton>
            ))}
          </Group>
          {profile.mine ? (
            <Button
              fullWidth
              h={u(45)}
              radius="xl"
              bg="var(--fz-ink)"
              c="var(--fz-bg)"
              onClick={() => account('edit')}
            >
              {t('framez.editProfile')}
            </Button>
          ) : (
            <Group grow>
              <Follow
                person={profile}
                refresh={() => {
                  reload();
                  onFollow();
                }}
              />
              <Button
                radius="xl"
                h={u(37)}
                miw={u(100)}
                fz={u(14)}
                color="gray"
                variant="light"
                onClick={() => chat(profile)}
                leftSection={<Icon icon="lucide:message-circle" fontSize={u(16)} />}
              >
                {t('framez.sendDm')}
              </Button>
            </Group>
          )}
        </Stack>
        <Box px={u(10)}>
          {posts.length ? (
            <PostGrid posts={posts} open={onOpenPost} />
          ) : (
            <Stack h={u(190)} align="center" justify="center" className={classes.card}>
              <Icon icon={locked ? 'solar:lock-bold' : 'solar:camera-bold'} fontSize={u(32)} />
              <Text c="dimmed">{t(locked ? 'framez.private' : 'framez.noPosts')}</Text>
            </Stack>
          )}
        </Box>
        {more && (
          <Button variant="subtle" color="gray" onClick={loadMore}>
            {t('framez.loadMore')}
          </Button>
        )}
      </Stack>
    </PhoneScrollArea>
  );
}
export function PostGrid({
  posts,
  open,
  explore = false,
}: {
  posts: Post[];
  open: (post: Post) => void;
  explore?: boolean;
}) {
  return (
    <MediaGrid
      className={explore ? classes.explore : classes.grid}
      items={posts.map((post) => ({
        id: String(post.id),
        src: post.image,
        type: post.kind ?? 'image',
        post,
      }))}
      onPick={(item) => open(item.post)}
    />
  );
}
