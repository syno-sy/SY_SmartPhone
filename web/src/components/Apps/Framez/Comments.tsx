import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Box, Center, Group, Image, Stack, Text } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { phoneLength as u } from '../../../theme/theme';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import MessageAvatar from '../Message/MessageAvatar';
import { dayLabel } from '../Phone/phoneFormat';
import { framez, mockProfile, type Comment, type Person } from './api';
import { Composer } from './Conversation';

const mock: Comment[] = [
  { id: 1, profileId: 3, username: 'riya', text: 'Clean shot!', date: 0, canDelete: false },
  { id: 2, profileId: 1, username: 'syno', text: 'Where is this?', date: 0, canDelete: true },
];

/** The comments sheet of one post. */
export default function Comments({
  postId,
  onCount,
  me,
}: {
  me?: Person;
  postId: number;
  onCount: (count: number) => void;
}) {
  const { t } = useLocales();
  const { openConfirmModal } = usePhoneModal();
  const [comments, setComments] = useState<Comment[] | null>(null);
  const load = useCallback(async () => {
    const result = await framez<{ comments: Comment[] }>(
      'getComments',
      { postId },
      { ok: true, comments: postId === 3 ? mock : [] }
    );
    setComments(result.comments ?? []);
    if (result.comments) onCount(result.comments.length);
  }, [postId, onCount]);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = async (id: number) => {
    const sure = await openConfirmModal({
      title: t('framez.deleteComment'),
      confirmLabel: t('framez.delete'),
      danger: true,
    });
    if (!sure) return;
    const result = await framez('delete', { kind: 'comment', id }, { ok: true });
    if (result.ok) void load();
  };

  return (
    <Stack h={u(610)} gap={u(10)}>
      <PhoneScrollArea flex={1} mih={0}>
        <Stack gap={u(14)}>
          {comments?.length === 0 && (
            <Center h={u(480)}>
              <Stack align="center" gap={u(12)}>
                <Center
                  w={u(72)}
                  h={u(72)}
                  bg="var(--fz-ink)"
                  c="var(--fz-bg)"
                  style={{ borderRadius: u(24) }}
                >
                  <Icon icon="solar:chat-round-dots-bold" fontSize={u(30)} />
                </Center>
                <Text fw={650}>{t('framez.noComments')}</Text>
                <Text ta="center" c="dimmed" fz={u(14)}>
                  {t('framez.startComments')}
                </Text>
              </Stack>
            </Center>
          )}
          {comments?.map((comment) => (
            <Group data-fade-up key={comment.id} wrap="nowrap" align="flex-start" gap={u(10)}>
              <MessageAvatar src={comment.avatar} name={comment.username} size={34} />
              <Box flex={1} miw={0}>
                <Text fz={u(13)} c="dimmed">
                  {comment.username}
                  {comment.date > 0 && ` · ${dayLabel(comment.date, t)}`}
                </Text>
                {comment.image && <Image src={comment.image} alt="" w={u(150)} />}
                <Text fz={u(14)} style={{ overflowWrap: 'anywhere' }}>
                  {comment.text}
                </Text>
              </Box>
              {comment.canDelete && (
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  aria-label={t('framez.delete')}
                  onClick={() => void remove(comment.id)}
                >
                  <Icon icon="solar:trash-bin-trash-linear" />
                </ActionIcon>
              )}
            </Group>
          ))}
        </Stack>
      </PhoneScrollArea>
      <Composer
        avatar={me ?? mockProfile()}
        submit={async (data, src) => {
          const result = await framez(
            'addComment',
            { postId, ...data, text: data.body },
            { ok: true }
          );
          if (result.ok) {
            if (import.meta.env.DEV) {
              const next = [
                ...(comments ?? []),
                {
                  id: Date.now(),
                  profileId: 1,
                  username: me?.username ?? mockProfile().username,
                  date: 0,
                  text: data.body,
                  image: src,
                  canDelete: true,
                },
              ];
              setComments(next);
              onCount(next.length);
            } else void load();
          }
          return result;
        }}
      />
    </Stack>
  );
}
