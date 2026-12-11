import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { useLocales } from '../../../providers/LocaleProvider';
import {
  cancelTimer,
  pauseTimer,
  resumeTimer,
  startTimer,
  timerLeft,
  useClock,
  type Timer,
} from '../../../stores/clock';
import { usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { WheelPicker } from '../../WheelPicker/WheelPicker';
import { useAppActive } from '../appActive';
import { SettingsGroup, SettingsItem } from '../Settings/SettingsList';
import { ClockHead, clockTime, RoundButton, timerText } from './parts';
import classes from './Clock.module.css';

const HOURS = Array.from({ length: 24 }, (_, i) => String(i));
const SIXTY = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const RING = 2 * Math.PI * 21;

/** codem's timers: running ones on top, the H/M/S wheels, a label and recent timers. */
export default function Timers() {
  const { t } = useLocales();
  const { timers, recents } = useClock();
  const [now, setNow] = useState(Date.now());
  const [h, setH] = useState(0);
  const [m, setM] = useState(5);
  const [s, setS] = useState(0);
  const [label, setLabel] = useState('');
  const total = (h * 3600 + m * 60 + s) * 1000;

  const active = useAppActive();
  useEffect(() => {
    if (!active || !timers.length) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [active, timers.length]);

  return (
    <>
      <PhoneScrollArea className={classes.scroll} classNames={{ viewport: classes.viewport }}>
        {timers.length > 0 && (
          <>
            <h2 className={classes.section}>{t('clock.active')}</h2>
            <div className={classes.timers}>
              {timers.map((timer) => (
                <TimerCard key={timer.id} timer={timer} now={now} />
              ))}
            </div>
            <h2 className={classes.section}>{t('clock.newTimer')}</h2>
          </>
        )}

        <div className={classes.picker} data-timer>
          <span className={classes.band} />
          <WheelPicker
            className={classes.col}
            items={HOURS}
            value={h}
            onChange={setH}
            suffix={t('clock.hoursUnit')}
            aria-label={t('clock.hour')}
          />
          <WheelPicker
            className={classes.col}
            items={SIXTY}
            value={m}
            onChange={setM}
            suffix={t('clock.minUnit')}
            aria-label={t('clock.minute')}
          />
          <WheelPicker
            className={classes.col}
            items={SIXTY}
            value={s}
            onChange={setS}
            suffix={t('clock.secUnit')}
            aria-label={t('clock.second')}
          />
        </div>

        <div className={classes.actions}>
          <RoundButton
            tone="gray"
            disabled={total === 0}
            onClick={() => {
              setH(0);
              setM(0);
              setS(0);
            }}
          >
            {t('common.reset')}
          </RoundButton>
          <RoundButton
            tone="green"
            disabled={total === 0}
            onClick={() => startTimer(total, label.trim())}
          >
            {t('clock.start')}
          </RoundButton>
        </div>

        <SettingsGroup>
          <SettingsItem
            label={t('clock.label')}
            right={
              <input
                className={classes.input}
                value={label}
                maxLength={40}
                placeholder={t('clock.timer')}
                aria-label={t('clock.label')}
                onChange={(event) => setLabel(event.target.value)}
              />
            }
          />
        </SettingsGroup>

        {recents.length > 0 && (
          <>
            <h2 className={classes.section}>{t('clock.recents')}</h2>
            <SettingsGroup>
              {recents.map((recent) => (
                <SettingsItem
                  key={`${recent.total}-${recent.label}`}
                  label={<span className={classes.recent}>{timerText(recent.total)}</span>}
                  hint={recent.label || t('clock.timer')}
                  right={
                    <button
                      type="button"
                      className={classes.mini}
                      data-tone="green"
                      aria-label={t('clock.start')}
                      onClick={() => startTimer(recent.total, recent.label)}
                    >
                      <Icon icon="solar:play-bold" />
                    </button>
                  }
                />
              ))}
            </SettingsGroup>
          </>
        )}
      </PhoneScrollArea>
      <ClockHead title={t('clock.timers')} />
    </>
  );
}

function TimerCard({ timer, now }: { timer: Timer; now: number }) {
  const { t } = useLocales();
  const { timeDisplay, timeFormat } = usePhoneUiConfigStore();
  const left = timerLeft(timer, now);
  const paused = timer.endsAt === null;
  const name = timer.label || t('clock.timer');
  // In game time a real-time end would not match the phone clock, as codem.
  const ends = !paused && timeDisplay === 'local' ? new Date(now + left) : null;
  const endsText = ends
    ? clockTime(t, ends.getHours(), ends.getMinutes(), timeFormat === '12')
    : null;

  return (
    <div className={classes.timer} data-paused={paused || undefined}>
      <div className={classes.timerText}>
        <b>{timerText(left)}</b>
        <small>
          {name}
          {paused
            ? ` · ${t('clock.paused')}`
            : endsText &&
              ` · ${t('clock.ends', { time: `${endsText.time} ${endsText.period}`.trim() })}`}
        </small>
      </div>
      <button
        type="button"
        className={classes.mini}
        aria-label={t('clock.cancelTimer')}
        onClick={() => cancelTimer(timer.id)}
      >
        <Icon icon="mingcute:close-line" />
      </button>
      <button
        type="button"
        className={classes.ring}
        aria-label={t(paused ? 'clock.resume' : 'clock.pause')}
        onClick={() => (paused ? resumeTimer(timer.id) : pauseTimer(timer.id))}
      >
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <circle className={classes.ringTrack} cx="24" cy="24" r="21" />
          <circle
            className={classes.ringFill}
            cx="24"
            cy="24"
            r="21"
            strokeDasharray={RING}
            strokeDashoffset={-RING * (1 - (timer.total > 0 ? left / timer.total : 0))}
          />
        </svg>
        <Icon icon={paused ? 'solar:play-bold' : 'solar:pause-bold'} />
      </button>
    </div>
  );
}
