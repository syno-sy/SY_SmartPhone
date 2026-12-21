import { useState } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Box, Group, Image, Stack, Text, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { phoneLength as u } from '../../../theme/theme';
import { ensureSecureUrl } from '../../../utils/cdn';
import { notifyAction } from '../../../utils/notify';
import { Glass } from '../../Glass';
import MessageAvatar from '../Message/MessageAvatar';
import { dayLabel } from '../Phone/phoneFormat';
import { framez, type Post, type PostUpdate } from './api';
import type { Person } from './api';
import Comments from './Comments';
import { Inbox, sendDm } from './Conversation';
import { Name } from './People';
import classes from './Framez.module.css';

export default function PostCard({
  post,
  me,
  controlled,
  onOpenProfile,
  onDeleted,
  onUpdate,
}: {
  controlled?: boolean;
  me?: Person;
  post: Post;
  onOpenProfile: (id: number) => void;
  onUpdate: (id: number, patch: PostUpdate) => void;
  onDeleted: (id: number) => void;
}) {
  const { t } = useLocales();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const { openConfirmModal } = usePhoneModal();

  const [busy, setBusy] = useState(false);
  const [changes, setChanges] = useState<PostUpdate>({});
  const { liked, likes, comments } = { ...post, ...changes };
  const update = (patch: PostUpdate) => {
    if (!controlled) setChanges((old) => ({ ...old, ...patch }));
    onUpdate(post.id, patch);
  };
  const like = async () => {
    setBusy(true);
    const result = await framez('like', { postId: post.id, liked: !liked }, { ok: true });
    setBusy(false);
    if (result.ok) update({ liked: !liked, likes: likes + (liked ? -1 : 1) });
  };
  const share = () =>
    openDrawer({
      title: t('framez.share'),
      height: '70%',
      children: (
        <Inbox
          pick={async (person) => {
            const result = await sendDm(person.id, { body: '' }, undefined, post);
            if (result.ok) closeDrawer();
            notifyAction(
              'framez',
              t('apps.framez'),
              result.ok
                ? t('notify.sentTo', { name: person.username })
                : t(result.error ?? 'framez.errors.failed')
            );
          }}
        />
      ),
    });
  const openComments = () =>
    openDrawer({
      title: t('framez.comments'),
      height: '80%',
      withCloseButton: false,
      styles: {
        content: { background: 'var(--fz-sheet)', color: 'var(--fz-ink)' },
        title: { flex: 1, textAlign: 'center', width: '100%' },
      },
      children: (
        <Comments me={me} postId={post.id} onCount={(count) => update({ comments: count })} />
      ),
    });

  const remove = async () => {
    const sure = await openConfirmModal({
      title: t('framez.deletePost'),
      description: t('framez.deletePostText'),
      confirmLabel: t('framez.delete'),
      danger: true,
    });
    if (!sure) return;
    const result = await framez('delete', { kind: 'post', id: post.id }, { ok: true });
    if (!result.ok) return;
    onDeleted(post.id);
    notifyAction('framez', t('apps.framez'), t('framez.deleted'));
  };

  return (
    <Stack component="article" gap={u(8)} pb={u(20)}>
      <Group justify="space-between" px={u(16)}>
        <UnstyledButton onClick={() => onOpenProfile(post.profileId)}>
          <Group gap={u(10)}>
            <MessageAvatar src={post.avatar} name={post.username} size={38} />
            <Stack gap={0}>
              <Name person={post} />
              {post.street && (
                <Text fz={u(12)} c="var(--fz-muted)" truncate maw={u(165)}>
                  {post.street}
                </Text>
              )}
            </Stack>
            <Text fz={u(12)} c="var(--fz-muted)">
              {dayLabel(post.date, t)}
            </Text>
          </Group>
        </UnstyledButton>
        {post.mine && (
          <ActionIcon
            variant="subtle"
            color="gray"
            size={u(36)}
            aria-label={t('framez.delete')}
            onClick={() => void remove()}
          >
            <Icon icon="solar:trash-bin-trash-linear" fontSize={u(19)} />
          </ActionIcon>
        )}
      </Group>

      <Box pos="relative" mx={u(10)}>
        {post.kind === 'video' ? (
          <video className={classes.photo} src={ensureSecureUrl(post.image)} playsInline controls />
        ) : (
          <Image
            className={classes.photo}
            src={ensureSecureUrl(post.image)}
            alt={post.caption}
            loading="lazy"
          />
        )}
        <Glass
          className={classes.actions}
          style={post.kind === 'video' ? { bottom: u(64) } : undefined}
        >
          <Group gap={u(2)} wrap="nowrap">
            <ActionIcon
              variant="subtle"
              disabled={busy}
              color={liked ? '#ff3040' : 'white'}
              size={u(38)}
              aria-label={t(liked ? 'framez.unlike' : 'framez.like')}
              aria-pressed={liked}
              onClick={() => void like()}
            >
              <Icon icon={liked ? 'solar:heart-bold' : 'solar:heart-linear'} fontSize={u(24)} />
            </ActionIcon>
            <Text fz={u(14)} fw={500}>
              {likes}
            </Text>
            <ActionIcon
              variant="subtle"
              color="white"
              size={u(38)}
              ml={u(8)}
              aria-label={t('framez.comments')}
              onClick={openComments}
            >
              <Icon icon="solar:chat-round-linear" fontSize={u(23)} />
            </ActionIcon>
            <Text fz={u(14)} fw={500}>
              {comments}
            </Text>
            <ActionIcon
              variant="transparent"
              color="white"
              size={u(38)}
              ml={u(6)}
              aria-label={t('framez.share')}
              onClick={share}
            >
              <Icon icon="solar:plain-linear" fontSize={u(23)} />
            </ActionIcon>
          </Group>
        </Glass>
      </Box>

      {post.caption && (
        <Text fz={u(14)} px={u(20)} style={{ overflowWrap: 'anywhere' }}>
          <Text component="span" inherit fw={600}>
            {post.username}
          </Text>{' '}
          {post.caption}
        </Text>
      )}
    </Stack>
  );
}
