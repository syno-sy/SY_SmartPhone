import { useEffect, useRef, useState } from 'react';
import { Center, Loader, Text, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { getNearbyPlayers, type NearbyPlayer } from '../../../stores/photosStore';
import { phoneLength } from '../../../theme/theme';
import { demoUsers } from '../../../utils/demoUser';
import { fetchNui } from '../../../utils/fetchNui';
import { notifyAction } from '../../../utils/notify';
import classes from './ShareContactDrawer.module.css';

const PREVIEW_PLAYERS: NearbyPlayer[] = [
  { serverId: 1, name: demoUsers.alex.name },
  { serverId: 2, name: demoUsers.taylor.name },
];

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/** Nearby players to SDrop to. Shares your contact unless onShare sends something else. */
export function ShareContactDrawer({
  onShare = (targetServerId) =>
    fetchNui<{ ok: boolean }>('message:shareContact', { targetServerId }, { ok: true }),
  appId = 'settings',
}: {
  onShare?: (targetServerId: number) => Promise<{ ok?: boolean } | null>;
  /** The app the "Shared with" banner is from. */
  appId?: string;
}) {
  const { t } = useLocales();
  const { closeDrawer } = usePhoneDrawer();
  const [players, setPlayers] = useState<NearbyPlayer[] | null>(null);
  const [lookupFailed, setLookupFailed] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);
  const active = useRef(false);

  useEffect(() => {
    active.current = true;
    let cancelled = false;
    void getNearbyPlayers(PREVIEW_PLAYERS)
      .then((result) => {
        if (!cancelled) setPlayers(result);
      })
      .catch(() => {
        if (!cancelled) setLookupFailed(true);
      });

    return () => {
      cancelled = true;
      active.current = false;
    };
  }, []);

  async function shareContact(targetServerId: number) {
    setSharing(true);
    setShareFailed(false);
    const response = await onShare(targetServerId).catch(() => null);

    if (!active.current) return;
    if (response?.ok) {
      const name = players?.find((player) => player.serverId === targetServerId)?.name;
      notifyAction(appId, t(`apps.${appId}`), t('notify.sharedWith', { name: name ?? '' }));
      closeDrawer();
      return;
    }
    setShareFailed(true);
    setSharing(false);
  }

  return (
    <div className={classes.root}>
      <div className={classes.label}>{t('settings.nearbyPlayers')}</div>

      {lookupFailed ? (
        <Text role="alert" className={classes.empty} c="dimmed">
          {t('errors.nearbyPlayersFailed')}
        </Text>
      ) : players === null ? (
        <Center p="sm" role="status">
          <Loader size="sm" aria-label={t('common.loading')} />
        </Center>
      ) : players.length === 0 ? (
        <Text className={classes.empty} c="dimmed">
          {t('photos.noNearbyPlayers')}
        </Text>
      ) : (
        <div className={classes.row}>
          {players.map(({ serverId, name }) => (
            <UnstyledButton
              key={serverId}
              className={classes.player}
              aria-label={name}
              disabled={sharing}
              onClick={() => void shareContact(serverId)}
            >
              <span className={classes.avatar} aria-hidden="true">
                {initials(name)}
              </span>
              <span className={classes.name}>{name}</span>
            </UnstyledButton>
          ))}
        </div>
      )}
      {shareFailed && (
        <Text role="alert" mt={phoneLength(10)} fz={phoneLength(12)} c="red">
          {t('errors.shareNumberFailed')}
        </Text>
      )}
    </div>
  );
}
