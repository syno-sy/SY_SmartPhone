import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { useLocales } from '../../../providers/LocaleProvider';
import { useVisibility } from '../../../providers/VisibilityProvider';
import {
  cancelTimer,
  openClockTab,
  pauseTimer,
  repeatTimer,
  resumeTimer,
  snoozeAlarm,
  stopRinging,
  stopwatchElapsed,
  timerLeft,
  useClock,
} from '../../../stores/clock';
import { setIslandPill } from '../../../stores/islandFlash';
import { stopwatchText, timerText } from '../../Apps/Clock/parts';
import { MusicBar } from '../MusicBar';
import classes from './ClockIsland.module.css';

const RING = 2 * Math.PI * 19;

/**
 * On a peeking phone, the island shows a ringing alarm or timer. It shows a
 * running timer as a pill that opens into a card on tap, or a white stopwatch pill. The
 * Clock app shows its own timers and stopwatch.
 */
export function ClockIsland({ ringOnly }: { ringOnly: boolean }) {
  const { t } = useLocales();
  const { ringing, timers, stopwatch, appOpen } = useClock();
  // The pill grows into the card; a tap outside shrinks it back ('closing' while it shrinks).
  const [view, setView] = useState<'pill' | 'card' | 'closing'>('pill');
  const [shrunk, setShrunk] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(Date.now());
  const running = stopwatch.startedAt !== null;
  // The soonest running timer, else a paused one.
  const timer =
    [...timers].filter((x) => x.endsAt !== null).sort((a, b) => a.endsAt! - b.endsAt!)[0] ??
    timers[0];
  // Same tests as the returns below: something of ours is on the island.
  const shown = ringOnly ? !!ringing : !appOpen && (!!timer || running);
  const { phoneVisible } = useVisibility();

  useEffect(() => {
    setIslandPill('clock', shown);
    return () => setIslandPill('clock', false);
  }, [shown]);

  // Tick only while the pill is on a visible phone; the ring card shows no countdown.
  const ticking = shown && !ringOnly && phoneVisible;
  useEffect(() => {
    if (!timer) setView('pill');
    if (!ticking) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [timer, ticking]);

  useEffect(() => {
    if (view === 'card') {
      const outside = (event: PointerEvent) => {
        if (!cardRef.current?.contains(event.target as Node)) setView('closing');
      };
      document.addEventListener('pointerdown', outside, true);
      return () => document.removeEventListener('pointerdown', outside, true);
    }
    if (view === 'closing') {
      const id = window.setTimeout(() => {
        setShrunk(true);
        setView('pill');
      }, 300);
      return () => window.clearTimeout(id);
    }
  }, [view]);

  if (ringing && ringOnly) {
    const alarm = ringing.kind === 'alarm';
    const name = alarm
      ? ringing.alarm.label || t('clock.alarm')
      : ringing.timer.label || t('clock.timer');
    return (
      <div key={ringing.key} className={classes.card} role="alertdialog" aria-label={name}>
        <span className={classes.ripple}>
          <i />
          <i />
          <span className={classes.ringIcon}>
            <Icon icon={alarm ? 'solar:alarm-bold' : 'solar:hourglass-bold'} />
          </span>
        </span>
        <span className={classes.text}>
          <span className={classes.sub}>{alarm ? t('clock.alarm') : t('clock.timerDone')}</span>
          <span className={classes.name}>{name}</span>
        </span>
        <button
          type="button"
          className={classes.round}
          aria-label={t(alarm ? 'clock.snooze' : 'clock.repeatTimer')}
          onClick={alarm ? snoozeAlarm : repeatTimer}
        >
          <Icon icon={alarm ? 'solar:alarm-sleep-bold' : 'solar:restart-bold'} />
        </button>
        <button
          type="button"
          className={classes.round}
          data-tone="orange"
          aria-label={t('clock.stop')}
          onClick={stopRinging}
        >
          <Icon icon="mingcute:close-line" />
        </button>
      </div>
    );
  }
  if (ringOnly) return null;
  if (appOpen) return <MusicBar island />;
  if (!timer) {
    if (!running) return <MusicBar island />;
    return (
      <button
        key="stopwatch"
        type="button"
        className={classes.mini}
        data-tone="white"
        aria-label={t('clock.stopwatch')}
        onClick={() => openClockTab('stopwatch')}
      >
        <Icon icon="solar:stopwatch-bold" />
        <span>{stopwatchText(stopwatchElapsed(stopwatch, now)).slice(0, -3)}</span>
      </button>
    );
  }

  const left = timerLeft(timer, now);
  const paused = timer.endsAt === null;
  const text = timerText(left);
  if (view === 'pill') {
    return (
      <button
        key="timer"
        type="button"
        className={classes.mini}
        data-paused={paused || undefined}
        data-shrunk={shrunk || undefined}
        aria-label={timer.label || t('clock.timer')}
        onClick={() => {
          setShrunk(false);
          setView('card');
        }}
      >
        <Icon icon="solar:hourglass-bold" />
        <span>{text}</span>
      </button>
    );
  }
  return (
    <div
      ref={cardRef}
      className={classes.card}
      data-leaving={view === 'closing' || undefined}
      onClick={() => {
        setView('pill');
        openClockTab('timers');
      }}
    >
      <span className={classes.timerIcon}>
        <svg className={classes.timerRing} viewBox="0 0 44 44" aria-hidden="true">
          <circle className={classes.track} cx="22" cy="22" r="19" />
          <circle
            className={classes.fill}
            cx="22"
            cy="22"
            r="19"
            strokeDasharray={RING}
            strokeDashoffset={-RING * (1 - (timer.total > 0 ? left / timer.total : 0))}
          />
        </svg>
        <Icon icon="solar:hourglass-bold" />
      </span>
      <span className={classes.text}>
        <span className={classes.sub}>{timer.label || t('clock.timer')}</span>
        <span className={classes.time}>{text}</span>
      </span>
      <button
        type="button"
        className={classes.round}
        data-tone="soft"
        aria-label={t(paused ? 'clock.resume' : 'clock.pause')}
        onClick={(event) => {
          event.stopPropagation();
          (paused ? resumeTimer : pauseTimer)(timer.id);
        }}
      >
        <Icon icon={paused ? 'solar:play-bold' : 'solar:pause-bold'} />
      </button>
      <button
        type="button"
        className={classes.round}
        aria-label={t('clock.cancelTimer')}
        onClick={(event) => {
          event.stopPropagation();
          cancelTimer(timer.id);
        }}
      >
        <Icon icon="mingcute:close-line" />
      </button>
    </div>
  );
}
