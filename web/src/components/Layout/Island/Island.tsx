import { useCallback, useState, type MouseEvent } from 'react';
import { Icon } from '@iconify/react';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';
import { fetchNui } from '../../../utils/fetchNui';
import classes from './Island.module.css';

const callAlertTopValue = -10;
const callAlert = true;
const callAlert_url = './img/app_details/default.png';

type IncomingAlertPayload = {
  CallData?: { name?: string; number?: string; anonymous?: boolean };
  Canceled?: boolean;
  AnonymousCall?: boolean;
};

type IslandProps = {
  hideCallAlert?: boolean;
  onExpandCall?: () => void;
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

function Island({ hideCallAlert = false, onExpandCall }: IslandProps) {
  const { t } = useLocales();
  const { islandZoo, islandZooAnimal } = usePhoneUiConfigStore();
  const islandZooUrl = `./img/zoo/${islandZooAnimal || 'cat'}.gif`;
  const [notif, setNotif] = useState({
    visible: false,
    title: '',
    message: '',
  });

  useNuiEvent<IncomingAlertPayload>('IncomingCallAlert', (data) => {
    if (!data || typeof data !== 'object') return;
    if (data.Canceled === true) {
      setNotif((prev) => ({ ...prev, visible: false }));
      return;
    }
    const displayName = getDisplayName(data, t);
    setNotif({
      visible: true,
      title: t('phone.title'),
      message: displayName ? t('phone.isCalling', { name: displayName }) : t('phone.incomingCall'),
    });
  });

  useNuiEvent<{ title?: string; message?: string }>('islandNotification', (data) => {
    if (!data || typeof data !== 'object') return;
    setNotif({
      visible: true,
      title: typeof data.title === 'string' ? data.title : t('common.notification'),
      message: typeof data.message === 'string' ? data.message : '',
    });
  });

  const handleOpenCallContainer = useCallback(() => {
    if (notif.visible) onExpandCall?.();
  }, [notif.visible, onExpandCall]);

  const handleCallAcceptClick = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      e.stopPropagation();
      setNotif((prev) => ({ ...prev, visible: false }));
      onExpandCall?.();
      void fetchNui('AnswerCall', {}, 'ok').catch(() => null);
    },
    [onExpandCall]
  );

  const handleCallDeclineClick = useCallback((e: MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    setNotif((prev) => ({ ...prev, visible: false }));
    void fetchNui('DenyIncomingCall', {}, 'ok').catch(() => null);
  }, []);
  return (
    <div className={classes.island}>
      <div className={classes.islandContainer}>
        {islandZoo && (
          <div className={classes.island_zoo}>
            <img className={classes.island_zoo_img} src={islandZooUrl} alt="" />
          </div>
        )}
      </div>
      <div
        className={classes.islandCallAlert}
        style={{
          transform: `scale(${notif.visible && callAlert && !hideCallAlert ? 1 : 0})`,
          top: `${callAlertTopValue}px`,
          display: notif.visible && callAlert && !hideCallAlert ? 'flex' : 'none',
        }}
      >
        <div className={classes.islandCallAlertContainer} onClick={handleOpenCallContainer}>
          <img className={classes.phoneCurrentcallImage} src={callAlert_url} alt="" />

          <div className={classes.phoneCurrentcallTitle}>{notif.title}</div>
          <div className={classes.phoneCurrentcallContact}>{notif.message}</div>
          <div className={classes.phoneCurrentcallIcon} onClick={handleCallAcceptClick}>
            <Icon icon="solar:phone-rounded-bold" width="0.9rem" height="0.9rem" />
          </div>
          <div className={classes.phoneCurrentcallCancel} onClick={handleCallDeclineClick}>
            <Icon icon="solar:close-circle-bold" width="0.9rem" height="0.9rem" />
          </div>
        </div>
      </div>
    </div>
  );
}
export default Island;
