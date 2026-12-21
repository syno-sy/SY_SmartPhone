import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Box, Loader, Stack, Text, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import type { ActivityKind, Activity as Item } from './api';
import { Avatar, Empty, useAgo, useChirp, usePoll } from './ui';
import css from './Chirp.module.css';

const FILTERS = ['all', 'likes', 'reposts', 'replies', 'follows'] as const;
const ICONS: Record<ActivityKind, string> = {
  like: 'solar:heart-bold',
  repost: 'solar:repeat-bold',
  quote: 'solar:repeat-bold',
  reply: 'solar:chat-round-bold',
  mention: 'solar:mention-circle-bold',
  follow: 'solar:user-plus-bold',
  request: 'solar:user-plus-bold',
};

/** Who liked, reposted, quoted, replied, mentioned or followed you, and your follow requests. */
export function Activity() {
  const { t } = useLocales();
  const { open } = useChirp();
  const ago = useAgo();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [items, setItems] = useState<Item[]>();
  const [requests, setRequests] = useState(0);
  usePoll<{ items: Item[]; requests: number }>('activity', { filter }, 12000, (r) => {
    setItems(r.items ?? []);
    setRequests(r.requests ?? 0);
  });
  const day = 86400;
  const now = Date.now() / 1000;
  const groups = [
    { label: t('chirp.activity.today'), list: items?.filter((i) => now - i.created < day) },
    {
      label: t('chirp.activity.week'),
      list: items?.filter((i) => now - i.created >= day && now - i.created < 7 * day),
    },
    { label: t('chirp.activity.earlier'), list: items?.filter((i) => now - i.created >= 7 * day) },
  ];
  return (
    <PhoneScrollArea h="100%">
      <div className={css.page}>
        <div className={`${css.inset} ${css.title}`}>{t('chirp.tabs.activity')}</div>
        <Box px={u(18)} py={u(10)}>
          <OffsetSegmentedControl
            fullWidth
            value={filter}
            onChange={(v) => {
              setFilter(v as typeof filter);
              setItems(undefined);
            }}
            data={FILTERS.map((v) => ({ value: v, label: t('chirp.activity.' + v) }))}
          />
        </Box>
        {requests > 0 && (
          <UnstyledButton
            className={css.requests}
            onClick={() => open({ kind: 'people', mode: 'requests' })}
          >
            <Icon
              icon="solar:user-plus-bold"
              className={`${css.kind} ${css.blue}`}
              aria-hidden="true"
            />
            <Box flex={1}>
              <Text fw={700}>{t('chirp.activity.requests')}</Text>
              <Text fz={u(13)} className={css.muted}>
                {t('chirp.activity.requestsSub')}
              </Text>
            </Box>
            <span className={css.count}>{requests}</span>
          </UnstyledButton>
        )}
        {!items ? (
          <Stack align="center" mt={u(60)}>
            <Loader color="var(--cp-blue)" />
          </Stack>
        ) : !items.length ? (
          <Empty title={t('chirp.activity.empty')} sub={t('chirp.activity.emptySub')} />
        ) : (
          groups.map(
            (g) =>
              !!g.list?.length && (
                <div key={g.label}>
                  <div className={css.section}>{g.label}</div>
                  {g.list.map((item) => (
                    <UnstyledButton
                      key={item.id}
                      className={css.activity}
                      data-fade-up
                      onClick={() =>
                        open(
                          item.post
                            ? { kind: 'post', id: item.post }
                            : { kind: 'profile', id: item.actor.id }
                        )
                      }
                    >
                      <Icon
                        icon={ICONS[item.kind]}
                        className={css.kind}
                        data-kind={item.kind}
                        aria-hidden="true"
                      />
                      <Box flex={1} miw={0}>
                        <Avatar person={item.actor} size={32} />
                        <Text fz={u(15)} mt={u(6)}>
                          <b>{item.actor.name}</b> {t('chirp.activity.kind.' + item.kind)}{' '}
                          <span className={css.muted}>· {ago(item.created)}</span>
                        </Text>
                        {item.snippet && (
                          <Text fz={u(14)} className={css.muted} lineClamp={2}>
                            {item.snippet}
                          </Text>
                        )}
                      </Box>
                      {item.thumb && <img className={css.thumb} src={item.thumb} alt="" />}
                    </UnstyledButton>
                  ))}
                </div>
              )
          )
        )}
      </div>
    </PhoneScrollArea>
  );
}
