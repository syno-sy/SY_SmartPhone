import { useEffect } from 'react';
import { Icon } from '@iconify/react';
import { usePhoneTime } from '../../../hooks/usePhoneTime';
import { useLocales } from '../../../providers/LocaleProvider';
import { repeatTimer, snoozeAlarm, stopRinging, useClock } from '../../../stores/clock';
import { usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';
import { setStatusBarScreen } from '../../../stores/statusBar';
import { clockTime } from './parts';
import classes from './RingScreen.module.css';

/** codem clk-ringscreen: a ringing alarm or finished timer fills the open phone. */
export function RingScreen() {
  const { t } = useLocales();
  const { ringing, now } = useClock();
  const { timeFormat } = usePhoneUiConfigStore();
  const { dateLabel } = usePhoneTime();
  const shown = !!ringing;
  useEffect(() => {
    if (!shown) return;
    setStatusBarScreen('light');
    return () => setStatusBarScreen(null);
  }, [shown]);
  if (!ringing) return null;

  const alarm = ringing.kind === 'alarm';
  const name = alarm
    ? ringing.alarm.label || t('clock.alarm')
    : ringing.timer.label || t('clock.timer');
  const { time, period } = alarm
    ? clockTime(t, now.hours, now.minutes, timeFormat === '12')
    : { time: '00:00', period: '' };

  return (
    <div key={ringing.key} className={classes.screen} role="alertdialog" aria-label={name}>
      <div className={classes.glow} />
      <div className={classes.pulse}>
        <i />
        <i />
        <span>
          <Icon icon={alarm ? 'solar:alarm-bold' : 'solar:hourglass-bold'} />
        </span>
      </div>
      <div className={classes.title}>{name}</div>
      <div className={classes.time}>
        {time}
        {period && <small>{period}</small>}
      </div>
      <div className={classes.sub}>{alarm ? dateLabel : t('clock.timerDone')}</div>
      <div className={classes.actions}>
        <button type="button" className={classes.main} onClick={alarm ? snoozeAlarm : repeatTimer}>
          {t(alarm ? 'clock.snooze' : 'clock.repeatTimer')}
        </button>
        <button type="button" className={classes.stop} onClick={stopRinging}>
          {t('clock.stop')}
        </button>
      </div>
    </div>
  );
}
