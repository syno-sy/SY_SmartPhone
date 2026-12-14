import { useSyncExternalStore } from 'react';
import { settings as phoneSettings } from '../publicConfig';
import type { Alarm } from './phoneUiConfig';

/** The phone's clock (game or local time, Settings > Date & Time). `day` is 0 (Sunday) to 6. */
export type PhoneClock = { hours: number; minutes: number; day: number };
export type Stopwatch = { startedAt: number | null; elapsed: number; laps: number[] };
/** A running timer has `endsAt`; a paused one keeps what was `left`. Times are real milliseconds. */
export type Timer = {
  id: string;
  label: string;
  total: number;
  endsAt: number | null;
  left: number;
};
export type RecentTimer = { total: number; label: string };
/** What is ringing now; `key` tells one ring from the next. */
export type Ringing =
  { key: string; kind: 'alarm'; alarm: Alarm } | { key: string; kind: 'timer'; timer: Timer };
export type Snoozed = { alarm: Alarm; until: number };

/** iOS snoozes for 9 minutes (real time). */
export const SNOOZE_MINUTES = phoneSettings.clock.SnoozeMinutes;

type ClockState = {
  now: PhoneClock;
  stopwatch: Stopwatch;
  timers: Timer[];
  recents: RecentTimer[];
  ringing: Ringing | null;
  snoozed: Snoozed[];
  /** The Clock app is on screen, so the island leaves timers to it. */
  appOpen: boolean;
};
export type ClockTab = 'alarms' | 'stopwatch' | 'timers';

const today = new Date();
// shortcut: the stopwatch and timers live in memory, so a resource restart clears them; save them like alarms if players ask.
let state: ClockState = {
  now: { hours: today.getHours(), minutes: today.getMinutes(), day: today.getDay() },
  stopwatch: { startedAt: null, elapsed: 0, laps: [] },
  timers: [],
  recents: [],
  ringing: null,
  snoozed: [],
  appOpen: false,
};
const listeners = new Set<() => void>();

function set(patch: Partial<ClockState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export const getClock = () => state;

export const useClock = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state
  );

export function setPhoneClock(now: PhoneClock) {
  const was = state.now;
  if (was.hours !== now.hours || was.minutes !== now.minutes || was.day !== now.day) set({ now });
}

// ---- Alarms ----

const minuteOfWeek = (day: number, hours: number, minutes: number) =>
  day * 1440 + hours * 60 + minutes;

/** Phone minutes until the alarm next rings, or null when it is off. */
export function minutesUntil(alarm: Alarm, now: PhoneClock) {
  if (!alarm.enabled) return null;
  const from = minuteOfWeek(now.day, now.hours, now.minutes);
  const days = alarm.days.length ? alarm.days : [0, 1, 2, 3, 4, 5, 6];
  return Math.min(
    ...days.map((day) => {
      const left = minuteOfWeek(day, alarm.hour, alarm.minute) - from;
      return left > 0 ? left : left + 7 * 1440;
    })
  );
}

/** Alarms that ring in this phone minute. */
export const dueAlarms = (alarms: Alarm[], now: PhoneClock) =>
  alarms.filter(
    (alarm) =>
      alarm.enabled &&
      alarm.hour === now.hours &&
      alarm.minute === now.minutes &&
      (alarm.days.length === 0 || alarm.days.includes(now.day))
  );

// ---- Stopwatch ----

export const stopwatchElapsed = ({ startedAt, elapsed }: Stopwatch, at = Date.now()) =>
  elapsed + (startedAt === null ? 0 : at - startedAt);

export function startStopwatch() {
  set({ stopwatch: { ...state.stopwatch, startedAt: Date.now() } });
}

export function stopStopwatch() {
  const { stopwatch } = state;
  set({ stopwatch: { ...stopwatch, startedAt: null, elapsed: stopwatchElapsed(stopwatch) } });
}

export function lapStopwatch() {
  const { stopwatch } = state;
  const done = stopwatch.laps.reduce((sum, lap) => sum + lap, 0);
  set({
    stopwatch: { ...stopwatch, laps: [...stopwatch.laps, stopwatchElapsed(stopwatch) - done] },
  });
}

export function resetStopwatch() {
  set({ stopwatch: { startedAt: null, elapsed: 0, laps: [] } });
}

// ---- Timers ----

export const timerLeft = (timer: Timer, at = Date.now()) =>
  timer.endsAt === null ? timer.left : Math.max(0, timer.endsAt - at);

export function startTimer(total: number, label: string) {
  const timer = { id: `${Date.now()}`, label, total, endsAt: Date.now() + total, left: total };
  const recents = state.recents.filter((r) => r.total !== total || r.label !== label);
  set({ timers: [timer, ...state.timers], recents: [{ total, label }, ...recents].slice(0, 5) });
}

const updateTimer = (id: string, change: (timer: Timer) => Timer) =>
  set({ timers: state.timers.map((timer) => (timer.id === id ? change(timer) : timer)) });

export const pauseTimer = (id: string) =>
  updateTimer(id, (timer) => ({ ...timer, left: timerLeft(timer), endsAt: null }));

export const resumeTimer = (id: string) =>
  updateTimer(id, (timer) => ({ ...timer, endsAt: Date.now() + timer.left }));

export const cancelTimer = (id: string) =>
  set({ timers: state.timers.filter((timer) => timer.id !== id) });

/** Removes the timers that have run out and returns them. */
export function takeFinishedTimers(at = Date.now()) {
  const done = state.timers.filter((timer) => timer.endsAt !== null && timer.endsAt <= at);
  if (done.length) set({ timers: state.timers.filter((timer) => !done.includes(timer)) });
  return done;
}

// ---- Ringing ----

let openTab: ClockTab | null = null;

/** Also forgets the tab asked for, which the app has read by the time it mounts. */
export function setClockAppOpen(appOpen: boolean) {
  openTab = null;
  set({ appOpen });
}

/** Opens the Clock app on a tab (from the island). */
export function openClockTab(tab: ClockTab) {
  openTab = tab;
  window.dispatchEvent(new CustomEvent('syphone:open-app', { detail: { appId: 'clock' } }));
}

/** The tab asked for by openClockTab, until the app mounts. */
export const getOpenTab = () => openTab;

export const startRinging = (ringing: Ringing) => set({ ringing });

export const stopRinging = () => set({ ringing: null });

/** Rings the alarm again in SNOOZE_MINUTES. */
export function snoozeAlarm() {
  const { ringing } = state;
  if (ringing?.kind !== 'alarm') return;
  const until = Date.now() + SNOOZE_MINUTES * 60000;
  const others = state.snoozed.filter((s) => s.alarm.id !== ringing.alarm.id);
  set({ ringing: null, snoozed: [...others, { alarm: ringing.alarm, until }] });
}

/** Starts the finished timer again. */
export function repeatTimer() {
  const { ringing } = state;
  if (ringing?.kind !== 'timer') return;
  set({ ringing: null });
  startTimer(ringing.timer.total, ringing.timer.label);
}

/** Removes the snoozes that are over and returns their alarms. */
export function takeDueSnoozes(at = Date.now()) {
  const due = state.snoozed.filter((s) => s.until <= at);
  if (due.length) set({ snoozed: state.snoozed.filter((s) => !due.includes(s)) });
  return due.map((s) => s.alarm);
}

export const cancelSnooze = (alarmId: string) =>
  set({ snoozed: state.snoozed.filter((s) => s.alarm.id !== alarmId) });
