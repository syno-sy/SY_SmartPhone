import { useEffect, useRef } from 'react';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { useVisibility } from '../../../providers/VisibilityProvider';
import { settings as phoneSettings } from '../../../publicConfig';
import {
  dueAlarms,
  setPhoneClock,
  startRinging,
  stopRinging,
  takeDueSnoozes,
  takeFinishedTimers,
  useClock,
  type PhoneClock,
  type Ringing,
} from '../../../stores/clock';
import {
  getPhoneUiConfigSnapshot,
  getPhoneVolume,
  updatePhoneUiConfig,
} from '../../../stores/phoneUiConfig';
import { alarmTone } from '../../../utils/tones';
import { playVibrate } from '../../../utils/vibrate';

/** An unanswered alarm or timer stops ringing after a minute (the longest a peek lasts). */
export const RING_MS = phoneSettings.clock.RingSeconds * 1000;

/**
 * Keeps the phone's minute for the Clock app, starts alarms, snoozes and timers ringing, and
 * plays the ringtone while they ring, with the app open or not. Mounted once in the phone layout.
 */
export function ClockRunner() {
  const { ringing } = useClock();
  const { visible, clearPeek } = useVisibility();
  const peeked = useRef(false);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const game = useRef<PhoneClock | null>(null);
  const lastMinute = useRef('');

  useNuiEvent<{ hours?: number; minutes?: number; dayOfWeek?: number }>(
    'gameTimeUpdate',
    (data) => {
      game.current = {
        hours: data?.hours ?? 0,
        minutes: data?.minutes ?? 0,
        day: data?.dayOfWeek ?? 0,
      };
    }
  );

  useEffect(() => {
    // A closed phone peeks with the island's ring card (Island); an open one shows RingScreen.
    const ring = (next: Ringing) => {
      startRinging(next);
      peeked.current = !visibleRef.current;
      if (peeked.current)
        window.postMessage({ action: 'peekPhone', data: { durationMs: RING_MS } }, '*');
    };

    const tick = () => {
      const config = getPhoneUiConfigSnapshot();
      const date = new Date();
      const now =
        config.timeDisplay === 'game' && game.current
          ? game.current
          : { hours: date.getHours(), minutes: date.getMinutes(), day: date.getDay() };
      setPhoneClock(now);

      const minute = `${now.day}:${now.hours}:${now.minutes}`;
      if (minute !== lastMinute.current) {
        lastMinute.current = minute;
        const due = dueAlarms(config.alarms, now);
        for (const alarm of due) ring({ key: `alarm-${alarm.id}-${minute}`, kind: 'alarm', alarm });
        // An alarm with no repeat days turns itself off once it has rung.
        if (due.some((alarm) => alarm.days.length === 0)) {
          updatePhoneUiConfig({
            alarms: config.alarms.map((alarm) =>
              due.includes(alarm) && alarm.days.length === 0 ? { ...alarm, enabled: false } : alarm
            ),
          });
        }
      }

      for (const alarm of takeDueSnoozes()) {
        ring({ key: `snooze-${alarm.id}-${Date.now()}`, kind: 'alarm', alarm });
      }
      for (const timer of takeFinishedTimers()) {
        ring({ key: `timer-${timer.id}`, kind: 'timer', timer });
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, []);

  // The ringtone loops until Stop, Snooze or Repeat; silent mode buzzes instead.
  const ringKey = ringing?.key;
  useEffect(() => {
    if (!ringKey) return;
    let tone: HTMLAudioElement | null = null;
    if (getPhoneUiConfigSnapshot().quickControls.silentMode) {
      playVibrate(3);
    } else {
      tone = new Audio(alarmTone(ringing?.kind === 'alarm' ? ringing.alarm.tone : undefined).src);
      tone.loop = true;
      tone.volume = getPhoneVolume();
      void tone.play().catch(() => {});
    }
    const timeout = window.setTimeout(stopRinging, RING_MS);
    return () => {
      window.clearTimeout(timeout);
      tone?.pause();
    };
  }, [ringKey]);

  // A peek opened for the ring goes away once it is answered.
  useEffect(() => {
    if (ringKey || !peeked.current) return;
    peeked.current = false;
    clearPeek();
  }, [ringKey]); // eslint-disable-line react-hooks/exhaustive-deps -- once per answered ring

  return null;
}
