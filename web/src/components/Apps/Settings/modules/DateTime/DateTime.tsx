import { Icon } from '@iconify/react';
import { usePhoneTime } from '../../../../../hooks/usePhoneTime';
import { useLocales } from '../../../../../providers/LocaleProvider';
import { updatePhoneUiConfig, usePhoneUiConfigStore } from '../../../../../stores/phoneUiConfig';
import {
  SettingsGlyph,
  SettingsGroup,
  SettingsItem,
  SettingsPage,
  SettingsSection,
  SettingsTick,
} from '../../SettingsList';
import classes from '../../Settings.module.css';

const SOURCES = [
  {
    id: 'local',
    labelKey: 'settings.timeLocal',
    hintKey: 'settings.timeLocalHint',
    icon: 'solar:monitor-bold',
    color: '#0a84ff',
  },
  {
    id: 'game',
    labelKey: 'settings.timeGame',
    hintKey: 'settings.timeGameHint',
    icon: 'solar:gamepad-bold',
    color: '#8e8e93',
  },
  {
    id: 'server',
    labelKey: 'settings.timeServer',
    hintKey: 'settings.timeServerHint',
    icon: 'solar:server-bold',
    color: '#8e8e93',
  },
] as const;

/** Date & Time settings show a live clock, the clock source and the 24/12-hour format. */
const DATE_SAMPLES = {
  long: new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' }),
  short: new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' }),
};

function DateTime({ onBack }: { onBack: () => void }) {
  const { t } = useLocales();
  const { hour12, timeLabel, dateLabel } = usePhoneTime();
  const { timeDisplay, timeFormat, dateFormat } = usePhoneUiConfigStore();
  const source = SOURCES.find((s) => s.id === timeDisplay) ?? SOURCES[0];
  const sample = (format: '24' | '12') =>
    new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: format === '12',
    }).format(new Date());

  return (
    <SettingsPage title={t('settings.dateTime')} onBack={onBack}>
      <div className={classes.langHero}>
        <b>
          <span className={hour12 ? classes.shortClock : undefined}>{timeLabel}</span>
        </b>
        <span className={classes.dim}>{dateLabel}</span>
        <span className={classes.notifChip}>
          <Icon icon={source.icon} aria-hidden="true" />
          {t(source.labelKey)}
        </span>
      </div>

      <SettingsSection label={t('settings.clockSource')}>
        <SettingsGroup>
          {SOURCES.map((s) => (
            <SettingsItem
              key={s.id}
              label={t(s.labelKey)}
              hint={t(s.id === 'server' ? 'settings.notAvailable' : s.hintKey)}
              icon={<SettingsGlyph icon={s.icon} from={s.color} />}
              // shortcut: no server clock is sent to the phone yet, so Server Time stays off.
              disabled={s.id === 'server'}
              onClick={
                s.id === 'server' ? undefined : () => updatePhoneUiConfig({ timeDisplay: s.id })
              }
              right={<SettingsTick on={timeDisplay === s.id} />}
            />
          ))}
        </SettingsGroup>
      </SettingsSection>

      <SettingsSection label={t('settings.timeFormat')}>
        <div className={classes.langGrid}>
          {(['24', '12'] as const).map((format) => (
            <button
              key={format}
              type="button"
              className={classes.lang}
              data-on={timeFormat === format || undefined}
              onClick={() => updatePhoneUiConfig({ timeFormat: format })}
            >
              <b>{sample(format)}</b>
              <small>{t(format === '24' ? 'settings.hour24' : 'settings.hour12')}</small>
            </button>
          ))}
        </div>
      </SettingsSection>

      <SettingsSection label={t('settings.dateFormat')}>
        <div className={classes.langGrid}>
          {(['long', 'short'] as const).map((format) => (
            <button
              key={format}
              type="button"
              className={classes.lang}
              data-on={dateFormat === format || undefined}
              onClick={() => updatePhoneUiConfig({ dateFormat: format })}
            >
              <b>{DATE_SAMPLES[format].format(new Date())}</b>
              <small>{t(format === 'long' ? 'settings.dateLong' : 'settings.dateShort')}</small>
            </button>
          ))}
        </div>
      </SettingsSection>
      <p className={classes.note}>{t('settings.timeFormatNote')}</p>
    </SettingsPage>
  );
}

export default DateTime;
