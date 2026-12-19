import { useState } from 'react';
import { Icon } from '@iconify/react';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { cancelSnooze, minutesUntil, useClock } from '../../../stores/clock';
import {
  getPhoneUiConfigSnapshot,
  MAX_ALARMS,
  updatePhoneUiConfig,
  usePhoneUiConfigStore,
  type Alarm,
} from '../../../stores/phoneUiConfig';
import { notifyAction } from '../../../utils/notify';
import { ALARM_TONES } from '../../../utils/tones';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PillButton } from '../../PillButton/PillButton';
import { PillSwitch } from '../../Switch/PillSwitch';
import { WheelPicker } from '../../WheelPicker/WheelPicker';
import { ToneList } from '../Settings/modules/Ringtones/Ringtones';
import { SettingsGroup, SettingsItem, SettingsSection } from '../Settings/SettingsList';
import { ClockHead, clockTime, repeatText, waitText } from './parts';
import classes from './Clock.module.css';

const pad = (value: number) => String(value).padStart(2, '0');
const HOURS_24 = Array.from({ length: 24 }, (_, i) => pad(i));
const HOURS_12 = Array.from({ length: 12 }, (_, i) => String(i || 12));
const MINUTES = Array.from({ length: 60 }, (_, i) => pad(i));
const WEEK = [1, 2, 3, 4, 5, 6, 0];

const saveAlarms = (alarms: Alarm[]) =>
  updatePhoneUiConfig({
    alarms: [...alarms].sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute)),
  });

export default function Alarms() {
  const { t } = useLocales();
  const { alarms, timeFormat } = usePhoneUiConfigStore();
  const { now, snoozed } = useClock();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const [editing, setEditing] = useState(false);

  const waits = alarms.map((alarm) => minutesUntil(alarm, now)).filter((m) => m !== null);
  const sub =
    alarms.length === 0
      ? ''
      : waits.length === 0
        ? t('clock.allOff')
        : t('clock.nextIn', { time: waitText(t, Math.min(...waits)) });

  const open = (alarm?: Alarm) =>
    openDrawer({
      title: t(alarm ? 'clock.editAlarm' : 'clock.addAlarm'),
      withCloseButton: false,
      children: (
        <AlarmEditor
          alarm={alarm}
          onClose={() => {
            closeDrawer();
            if (getPhoneUiConfigSnapshot().alarms.length === 0) setEditing(false);
          }}
        />
      ),
    });

  const remove = (id: string) => {
    cancelSnooze(id);
    const rest = alarms.filter((alarm) => alarm.id !== id);
    saveAlarms(rest);
    notifyAction('clock', t('apps.clock'), t('notify.deletedName', { name: t('clock.alarm') }));
    if (rest.length === 0) setEditing(false);
  };

  return (
    <>
      <PhoneScrollArea className={classes.scroll} classNames={{ viewport: classes.viewport }}>
        {sub && <p className={classes.sub}>{sub}</p>}
        {alarms.length === 0 && (
          <div className={classes.empty}>
            <span className={classes.emptyIcon}>
              <Icon icon="solar:alarm-bold" />
            </span>
            <b>{t('clock.empty')}</b>
            <p>{t('clock.emptyHint')}</p>
          </div>
        )}
        <div className={classes.alarms} data-editing={editing || undefined}>
          {alarms.map((alarm) => {
            const { time, period } = clockTime(t, alarm.hour, alarm.minute, timeFormat === '12');
            const label = alarm.label || t('clock.alarm');
            const repeat = repeatText(t, alarm.days);
            // Snoozes run in real minutes; shown on the phone's clock.
            const snooze = snoozed.find((s) => s.alarm.id === alarm.id);
            const snoozeAt =
              snooze &&
              now.hours * 60 + now.minutes + Math.ceil((snooze.until - Date.now()) / 60000);
            return (
              <div
                data-fade-up
                key={alarm.id}
                className={classes.alarm}
                data-off={!alarm.enabled || undefined}
                onClick={() => editing && open(alarm)}
              >
                <button
                  type="button"
                  className={classes.remove}
                  aria-label={t('common.delete')}
                  tabIndex={editing ? 0 : -1}
                  onClick={(event) => {
                    event.stopPropagation();
                    remove(alarm.id);
                  }}
                >
                  <Icon icon="mingcute:minimize-line" />
                </button>
                <div className={classes.alarmBody}>
                  <div className={classes.alarmTime}>
                    {time}
                    {period && <small>{period}</small>}
                  </div>
                  <div className={classes.alarmMeta}>
                    {snoozeAt !== undefined
                      ? t('clock.snoozedUntil', {
                          time: clockTime(
                            t,
                            Math.floor(snoozeAt / 60) % 24,
                            snoozeAt % 60,
                            timeFormat === '12'
                          ).time,
                        })
                      : repeat
                        ? `${label}, ${repeat}`
                        : label}
                  </div>
                </div>
                {editing ? (
                  <Icon icon="solar:alt-arrow-right-linear" className={classes.chevron} />
                ) : (
                  <PillSwitch
                    size="md"
                    color="green"
                    showIndicators={false}
                    checked={alarm.enabled}
                    aria-label={label}
                    onChange={(event) => {
                      if (!event.currentTarget.checked) cancelSnooze(alarm.id);
                      saveAlarms(
                        alarms.map((a) =>
                          a.id === alarm.id ? { ...a, enabled: event.currentTarget.checked } : a
                        )
                      );
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </PhoneScrollArea>
      <ClockHead title={t('clock.alarms')}>
        {alarms.length > 0 && (
          <PillButton accent={editing} onClick={() => setEditing(!editing)}>
            {t(editing ? 'common.done' : 'common.edit')}
          </PillButton>
        )}
        <PillButton
          icon="mingcute:add-line"
          accent
          aria-label={t('clock.addAlarm')}
          disabled={alarms.length >= MAX_ALARMS}
          onClick={() => open()}
        />
      </ClockHead>
    </>
  );
}

/** Alarm sheet with time wheels, repeat days and a label. */
function AlarmEditor({ alarm, onClose }: { alarm?: Alarm; onClose: () => void }) {
  const { t } = useLocales();
  const hour12 = getPhoneUiConfigSnapshot().timeFormat === '12';
  const start = useClock().now;
  const [hour, setHour] = useState(alarm?.hour ?? start.hours);
  const [minute, setMinute] = useState(alarm?.minute ?? start.minutes);
  const [label, setLabel] = useState(alarm?.label ?? '');
  const [days, setDays] = useState(alarm?.days ?? []);
  const [tone, setTone] = useState(alarm?.tone ?? ALARM_TONES[0].id);
  const pm = hour >= 12;

  const save = () => {
    const next = {
      id: alarm?.id ?? Date.now().toString(36),
      hour,
      minute,
      label: label.trim(),
      days,
      enabled: true,
      tone,
    };
    const alarms = getPhoneUiConfigSnapshot().alarms;
    saveAlarms(alarm ? alarms.map((a) => (a.id === alarm.id ? next : a)) : [...alarms, next]);
    notifyAction('clock', t('apps.clock'), t('notify.savedName', { name: t('clock.alarm') }));
    onClose();
  };

  return (
    <div className={classes.editor}>
      <header className={classes.editorBar}>
        <PillButton onClick={onClose}>{t('common.cancel')}</PillButton>
        <PillButton accent onClick={save}>
          {t('common.save')}
        </PillButton>
      </header>

      <div className={classes.picker}>
        <span className={classes.band} />
        <WheelPicker
          className={classes.col}
          items={hour12 ? HOURS_12 : HOURS_24}
          value={hour12 ? hour % 12 : hour}
          onChange={(value) => setHour(hour12 ? value + (pm ? 12 : 0) : value)}
          aria-label={t('clock.hour')}
        />
        <span className={classes.colon}>:</span>
        <WheelPicker
          className={classes.col}
          items={MINUTES}
          value={minute}
          onChange={setMinute}
          aria-label={t('clock.minute')}
        />
        {hour12 && (
          <WheelPicker
            className={classes.period}
            items={[t('clock.am'), t('clock.pm')]}
            value={pm ? 1 : 0}
            loop={false}
            onChange={(value) => setHour((hour % 12) + (value ? 12 : 0))}
            aria-label={t('clock.period')}
          />
        )}
      </div>

      <SettingsGroup>
        <div className={classes.repeat}>
          <span>{t('clock.repeat')}</span>
          <div className={classes.days}>
            {WEEK.map((day) => (
              <button
                key={day}
                type="button"
                className={classes.day}
                aria-pressed={days.includes(day)}
                onClick={() =>
                  setDays((was) =>
                    was.includes(day) ? was.filter((d) => d !== day) : [...was, day].sort()
                  )
                }
              >
                {t(`clock.day${day}`)}
              </button>
            ))}
          </div>
        </div>
        <SettingsItem
          label={t('clock.label')}
          right={
            <input
              className={classes.input}
              value={label}
              maxLength={40}
              placeholder={t('clock.alarm')}
              aria-label={t('clock.label')}
              onChange={(event) => setLabel(event.target.value)}
            />
          }
        />
      </SettingsGroup>

      <SettingsSection label={t('clock.sound')}>
        <ToneList tones={ALARM_TONES} selected={tone} onSelect={setTone} />
      </SettingsSection>

      {alarm && (
        <SettingsGroup>
          <SettingsItem
            label={<span className={classes.danger}>{t('clock.deleteAlarm')}</span>}
            right={false}
            onClick={() => {
              saveAlarms(getPhoneUiConfigSnapshot().alarms.filter((a) => a.id !== alarm.id));
              onClose();
            }}
          />
        </SettingsGroup>
      )}
    </div>
  );
}
