import { useState } from 'react';
import { Button, Group, Loader, Stack } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { BackButton } from '../../PillButton/PillButton';
import { chirp, type Person } from './api';
import { Empty, PersonRow, useChirp, usePoll } from './ui';
import css from './Chirp.module.css';

type Mode = 'followers' | 'following' | 'requests' | 'blocked';
const ACTION: Record<Mode, string> = {
  followers: 'connections',
  following: 'connections',
  requests: 'requests',
  blocked: 'blocked',
};

/** Followers, following, follow requests (accept / decline) or blocked accounts (unblock). */
export function PeoplePage({ mode, id }: { mode: Mode; id?: number }) {
  const { t } = useLocales();
  const { back, refresh } = useChirp();
  const [people, setPeople] = useState<Person[]>();
  usePoll<{ people: Person[] }>(ACTION[mode], { id, mode }, 0, (r) => setPeople(r.people ?? []));
  const drop = (p: Person) => setPeople(people?.filter((x) => x.id !== p.id));
  async function answer(p: Person, accept: boolean) {
    if (!(await chirp('answer', { id: p.id, accept })).ok) return;
    drop(p);
    void refresh();
  }
  async function unblock(p: Person) {
    if (!(await chirp('block', { id: p.id, on: false })).ok) return;
    drop(p);
    notifyAction('chirp', t('apps.chirp'), t('notify.unblocked', { name: '@' + p.handle }));
  }
  return (
    <PhoneAppPage
      background="var(--cp-bg)"
      inlinePadding={0}
      header={
        <div className={css.subHead}>
          <BackButton onClick={back} />
          <span className={css.subTitle}>{t('chirp.people.' + mode)}</span>
        </div>
      }
    >
      {!people ? (
        <Stack align="center" mt={u(80)}>
          <Loader color="var(--cp-blue)" />
        </Stack>
      ) : !people.length ? (
        <Empty title={t('chirp.people.empty.' + mode)} sub={t('chirp.people.emptySub.' + mode)} />
      ) : (
        people.map((p) => (
          <PersonRow key={p.id} person={p}>
            {mode === 'requests' && (
              <Group gap={u(6)} wrap="nowrap">
                <Button
                  radius="xl"
                  size="compact-sm"
                  className={css.primary}
                  onClick={() => void answer(p, true)}
                >
                  {t('chirp.people.accept')}
                </Button>
                <Button
                  radius="xl"
                  size="compact-sm"
                  className={css.outline}
                  onClick={() => void answer(p, false)}
                >
                  {t('chirp.people.decline')}
                </Button>
              </Group>
            )}
            {mode === 'blocked' && (
              <Button
                radius="xl"
                size="compact-sm"
                className={css.outline}
                onClick={() => void unblock(p)}
              >
                {t('chirp.block.unblock')}
              </Button>
            )}
          </PersonRow>
        ))
      )}
    </PhoneAppPage>
  );
}
