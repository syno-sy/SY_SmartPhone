import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import { Icon } from '@iconify/react';
import { VisuallyHidden } from '@mantine/core';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { useLocales } from '../../../providers/LocaleProvider';
import { useVisibility } from '../../../providers/VisibilityProvider';
import {
  FLASH_LEAVE_MS,
  FLASH_MS,
  flashIsland,
  setIslandPill,
  useIslandFlash,
  type IslandFlash,
} from '../../../stores/islandFlash';
import {
  getPhoneUiConfigSnapshot,
  getPhoneVolume,
  usePhoneUiConfigStore,
} from '../../../stores/phoneUiConfig';
import { fetchNui } from '../../../utils/fetchNui';
import { playVibrate } from '../../../utils/vibrate';
import MessageAvatar from '../../Apps/Message/MessageAvatar';
import type { LiveCallState } from '../../Apps/Phone/phone.types';
import { seconds } from '../../Apps/Phone/phoneFormat';
import { PhoneNumber } from '../../PhoneNumber';
import { CallWave } from './CallWave';
import { ClockIsland } from './ClockIsland';
import classes from './Island.module.css';

type IncomingAlertPayload = {
  CallData?: { name?: string; number?: string; anonymous?: boolean };
  Canceled?: boolean;
  AnonymousCall?: boolean;
};

/** An SDrop share from a nearby player, waiting for Accept or Decline. */
type SDropOffer = {
  kind: 'photo' | 'contact' | 'note' | 'card';
  name: string;
  items: { url?: string; type?: string; title?: string }[];
};

const OFFER_ICONS: Record<SDropOffer['kind'], string> = {
  photo: 'reicon:airdrop-filled',
  contact: 'solar:user-bold',
  note: 'solar:notes-bold',
  card: 'solar:card-2-bold',
};

/** An offer the player ignores folds back into the island after 10 s. */
const SDROP_OFFER_MS = 10000;
/** Matches .offer[data-leave] in Island.module.css (0.42 s). */
const OFFER_LEAVE_MS = 420;

type IslandProps = {
  hideCallAlert?: boolean;
  onExpandCall?: () => void;
  /** A call shrunk out of the way: shown as a small live pill. */
  minimizedCall?: LiveCallState | null;
};

function getDisplayName(
  payload: IncomingAlertPayload,
  t: (key: string, vars?: Record<string, string | number>) => string
): string {
  if (payload.Canceled) return '';
  const data = payload.CallData ?? {};
  if (data.anonymous) return t('phone.anonymous');
  if (typeof data.name === 'string' && data.name.trim()) return data.name.trim();
  return typeof data.number === 'string' ? data.number : t('common.unknown');
}

/** Icon, label key, and tone for each island flash. */
function flashContent({ kind, on }: IslandFlash) {
  if (kind === 'scan') return { icon: '', label: 'island.scanning', tone: 'green' };
  if (kind === 'facePass') {
    return on
      ? { icon: '', label: 'island.unlocked', tone: 'green' }
      : { icon: 'solar:lock-password-bold', label: 'island.usePin', tone: 'red' };
  }
  if (kind === 'sdrop') return { icon: '', label: 'island.accepted', tone: 'green' };
  if (kind === 'silent') {
    return on
      ? { icon: 'solar:bell-off-bold', label: 'island.silent', tone: 'red' }
      : { icon: 'solar:bell-bold', label: 'island.ring', tone: 'white' };
  }
  if (kind === 'volume') {
    return on
      ? { icon: 'solar:volume-loud-bold', label: 'island.sound', tone: 'white' }
      : { icon: 'solar:volume-cross-bold', label: 'island.muted', tone: 'red' };
  }
  return on
    ? { icon: 'solar:moon-bold', label: 'settings.dark', tone: 'white' }
    : { icon: 'solar:sun-bold', label: 'settings.light', tone: 'amber' };
}

function Island({ hideCallAlert = false, onExpandCall, minimizedCall }: IslandProps) {
  const { t } = useLocales();
  const { islandZoo, islandZooAnimal } = usePhoneUiConfigStore();
  const islandZooUrl = `./img/zoo/${islandZooAnimal || 'cat'}.gif`;
  const [notif, setNotif] = useState({ visible: false, name: '' });
  const flash = useIslandFlash();
  const [offer, setOffer] = useState<SDropOffer | null>(null);
  const [offerLeave, setOfferLeave] = useState<'accept' | 'decline' | null>(null);
  const { isPeekMode, clearPeek } = useVisibility();

  useNuiEvent<SDropOffer>('sdropOffer', (data) => {
    if (!data || !Array.isArray(data.items)) return;
    setOfferLeave(null);
    setOffer({ ...data, kind: data.kind === 'contact' ? 'contact' : 'photo' });
    // Chime at the phone volume; silent mode buzzes once instead, like a notification.
    if (getPhoneUiConfigSnapshot().quickControls.silentMode) {
      playVibrate(1);
    } else {
      const chime = new Audio('./sounds/sdrop.wav');
      chime.volume = getPhoneVolume();
      void chime.play().catch(() => {});
    }
  });

  // Each new item restarts the wait, so a growing photo offer stays up.
  // An ignored offer folds away like a decline; the server drops it after its own wait.
  useEffect(() => {
    if (!offer || offerLeave) return;
    const timer = window.setTimeout(() => setOfferLeave('decline'), SDROP_OFFER_MS);
    return () => window.clearTimeout(timer);
  }, [offer, offerLeave]);

  // The card shrinks back into the island; an accept then flashes the green check.
  useEffect(() => {
    if (!offerLeave) return;
    const timer = window.setTimeout(() => {
      setOffer(null);
      setOfferLeave(null);
      if (offerLeave === 'accept') flashIsland('sdrop', true);
      // A peek shown only for this request slides away once it is answered (after the check).
      if (isPeekMode) {
        window.setTimeout(clearPeek, offerLeave === 'accept' ? FLASH_MS + FLASH_LEAVE_MS : 0);
      }
    }, OFFER_LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [offerLeave]); // eslint-disable-line react-hooks/exhaustive-deps -- runs once per answer

  const callPill = !!minimizedCall;
  useEffect(() => {
    setIslandPill('call', callPill);
    return () => setIslandPill('call', false);
  }, [callPill]);

  const respondToOffer = (accept: boolean) => {
    if (offerLeave) return;
    setOfferLeave(accept ? 'accept' : 'decline');
    void fetchNui('sdrop:respond', { accept }, { ok: false }).catch(() => null);
  };
  const callCardShown = notif.visible && !hideCallAlert;
  const offerPhotos =
    offer?.items.filter((item) => item.url && item.type !== 'video').slice(0, 3) ?? [];
  const showFlash = !minimizedCall && !callCardShown && !offer;
  const facePass = flash?.kind === 'scan' || flash?.kind === 'facePass';
  const flashView = flash && flashContent(flash);

  useNuiEvent<IncomingAlertPayload>('IncomingCallAlert', (data) => {
    if (!data || typeof data !== 'object') return;
    if (data.Canceled === true) {
      setNotif((prev) => ({ ...prev, visible: false }));
      return;
    }
    setNotif({ visible: true, name: getDisplayName(data, t) });
  });

  const handleOpenCallContainer = useCallback(() => {
    if (notif.visible) onExpandCall?.();
  }, [notif.visible, onExpandCall]);

  const handleCallAcceptClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      setNotif((prev) => ({ ...prev, visible: false }));
      onExpandCall?.();
      void fetchNui('AnswerCall', {}, 'ok').catch(() => null);
    },
    [onExpandCall]
  );

  const handleCallDeclineClick = useCallback((e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setNotif((prev) => ({ ...prev, visible: false }));
    void fetchNui('DenyIncomingCall', {}, 'ok').catch(() => null);
  }, []);
  return (
    <div className={classes.island}>
      <div className={classes.islandContainer} data-scanning={(showFlash && facePass) || undefined}>
        {islandZoo && (
          <div className={classes.island_zoo}>
            <img className={classes.island_zoo_img} src={islandZooUrl} alt="" />
          </div>
        )}
      </div>
      {notif.visible && !hideCallAlert && (
        <div className={classes.callCard} onClick={handleOpenCallContainer}>
          <MessageAvatar name={notif.name || '#'} size={48} />
          <span className={classes.callText}>
            <span className={classes.callSub}>{t('phone.incomingCall')}</span>
            <span className={classes.callName}>
              <PhoneNumber value={notif.name} />
            </span>
          </span>
          <button
            type="button"
            className={classes.callRound}
            data-kind="decline"
            aria-label={t('phone.decline')}
            onClick={handleCallDeclineClick}
          >
            <Icon icon="solar:end-call-bold" />
          </button>
          <button
            type="button"
            className={classes.callRound}
            data-kind="accept"
            aria-label={t('phone.answer')}
            onClick={handleCallAcceptClick}
          >
            <Icon icon="solar:phone-bold" />
          </button>
        </div>
      )}
      {offer && !callCardShown && !minimizedCall && (
        <div
          className={classes.offer}
          data-leave={offerLeave ?? undefined}
          role="alertdialog"
          aria-label={t('settings.sdrop')}
        >
          <div className={classes.offerBody}>
            <div className={classes.offerTop}>
              <span className={classes.offerApp} data-kind={offer.kind}>
                <Icon icon={OFFER_ICONS[offer.kind]} />
              </span>
              <span className={classes.offerText}>
                <span className={classes.offerTitle}>
                  {t(offer.kind === 'photo' ? 'settings.sdrop' : `island.${offer.kind}`)}
                </span>
                <span className={classes.offerDesc}>
                  {offer.kind === 'contact'
                    ? t('island.shareContact', { name: offer.name })
                    : offer.kind === 'note'
                      ? t('island.shareNote', {
                          name: offer.name,
                          title: offer.items[0]?.title || t('notes.untitled'),
                        })
                      : offer.kind === 'card'
                        ? t('island.shareCard', {
                            name: offer.name,
                            title: offer.items[0]?.title || t('cards.idCard'),
                          })
                        : t(offer.items.length === 1 ? 'island.shareItem' : 'island.shareItems', {
                            name: offer.name,
                            count: offer.items.length,
                          })}
                </span>
              </span>
              {offerPhotos.length > 0 ? (
                <span className={classes.offerStack} data-count={offerPhotos.length}>
                  {offerPhotos.map((item) => (
                    <img key={item.url} src={item.url} alt="" />
                  ))}
                </span>
              ) : (
                <MessageAvatar name={offer.name || '#'} size={52} />
              )}
            </div>
            <div className={classes.offerActions}>
              <button
                type="button"
                className={classes.offerPill}
                onClick={() => respondToOffer(false)}
              >
                {t('phone.decline')}
              </button>
              <button
                type="button"
                className={classes.offerPill}
                data-kind="accept"
                onClick={() => respondToOffer(true)}
              >
                {t('island.accept')}
              </button>
            </div>
          </div>
        </div>
      )}
      {flash && flashView && showFlash && (
        <div
          key={facePass ? 'facePass' : flash.id}
          className={facePass ? classes.facePass : classes.flash}
          data-kind={flash.kind}
          data-tone={flashView.tone}
          data-leaving={flash.leaving || undefined}
          role="status"
        >
          {facePass ? (
            <svg
              className={classes.flashIcon}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.55"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M2 7Q2 2 7 2M17 2Q22 2 22 7M22 17Q22 22 17 22M7 22Q2 22 2 17M7.5 9v1.8M16.5 9v1.8M12 9v3.4q0 1-1.4 1" />
              <path d={flash.on ? 'M9 16q3 3 6 0' : 'M9 17h6'} />
              {flash.kind === 'scan' && <path className={classes.scanLine} d="M2 12h20" />}
            </svg>
          ) : flash.kind === 'sdrop' ? (
            <svg className={classes.flashIcon} viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="11" fill="#30d158" />
              <path className={classes.flashCheck} d="M7 12.5l3.2 3.2L17 9" />
            </svg>
          ) : (
            <Icon icon={flashView.icon} className={classes.flashIcon} />
          )}
          {facePass ? (
            <VisuallyHidden>{t(flashView.label)}</VisuallyHidden>
          ) : (
            <span>{t(flashView.label)}</span>
          )}
        </div>
      )}
      {!minimizedCall && !callCardShown && !offer && !flash && (
        <ClockIsland ringOnly={isPeekMode} />
      )}
      {minimizedCall && (
        <button
          type="button"
          className={classes.callMini}
          onClick={onExpandCall}
          aria-label={t('phone.openCall')}
        >
          <span className={classes.callMiniTime}>
            <Icon icon="solar:phone-bold" />
            {minimizedCall.mode === 'outgoing' ? t('phone.calling') : seconds(minimizedCall.time)}
          </span>
          <CallWave />
        </button>
      )}
    </div>
  );
}
export default Island;
