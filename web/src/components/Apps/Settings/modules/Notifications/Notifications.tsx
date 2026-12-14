import { useState } from 'react';
import { Icon } from '@iconify/react';
import { appDefaults, notificationVolume } from '../../../../../appConfig';
import { useLocales } from '../../../../../providers/LocaleProvider';
import {
  updatePhoneUiConfig,
  usePhoneUiConfigStore,
  type AppNotificationMode,
} from '../../../../../stores/phoneUiConfig';
import { PillSwitch } from '../../../../Switch/PillSwitch';
import { APP_LIST, appIcon } from '../../../registry';
import {
  SettingsGlyph,
  SettingsGroup,
  SettingsItem,
  SettingsPage,
  SettingsSection,
} from '../../SettingsList';
import { ToneList } from '../Ringtones/Ringtones';
import classes from '../../Settings.module.css';

const APPS = APP_LIST.filter((app) => app.id !== 'settings');

/** Notification settings include a banner preview, sound and "close all" switches, the tone, then every app. */
function Notifications({ onBack }: { onBack: () => void }) {
  const { t } = useLocales();
  const config = usePhoneUiConfigStore();
  const [page, setPage] = useState<'tone' | string | null>(null);
  const modes = { ...config.appNotifications };
  for (const { id } of APPS) {
    if (appDefaults(id)?.notification === false) modes[id] = 'off';
    else if (notificationVolume(id) === 0 && !modes[id]) modes[id] = 'silent';
  }

  const setMode = (id: string, mode: AppNotificationMode | null) => {
    const next = { ...config.appNotifications };
    if (mode) next[id] = mode;
    else delete next[id];
    updatePhoneUiConfig({ appNotifications: next });
  };

  if (page === 'tone') {
    return (
      <SettingsPage title={t('settings.notifyTone')} onBack={() => setPage(null)}>
        <ToneList tones={NOTIFY_TONES} />
      </SettingsPage>
    );
  }

  const app = APPS.find((a) => a.id === page);
  if (app) {
    const mode = modes[app.id];
    const blocked = appDefaults(app.id)?.notification === false;
    const muted = mode === 'off' || notificationVolume(app.id) === 0;
    return (
      <SettingsPage title={t('apps.' + app.id)} onBack={() => setPage(null)}>
        <SettingsGroup>
          <SettingsItem
            label={t('settings.allowNotifications')}
            disabled={blocked}
            right={
              <PillSwitch
                aria-label={t('settings.allowNotifications')}
                disabled={blocked}
                checked={mode !== 'off'}
                onChange={(e) => setMode(app.id, e.currentTarget.checked ? null : 'off')}
              />
            }
          />
          <SettingsItem
            label={t('settings.sounds')}
            disabled={muted}
            right={
              <PillSwitch
                aria-label={t('settings.sounds')}
                disabled={muted}
                checked={mode !== 'off' && mode !== 'silent'}
                onChange={(e) => setMode(app.id, e.currentTarget.checked ? null : 'silent')}
              />
            }
          />
        </SettingsGroup>
      </SettingsPage>
    );
  }

  const offCount = APPS.filter((a) => modes[a.id] === 'off').length;
  const sample = APPS.find((a) => a.id === 'message') ?? APPS[0];

  return (
    <SettingsPage title={t('settings.notifications')} onBack={onBack}>
      <section className={classes.card}>
        <div className={classes.notifStage}>
          <div className={classes.notifBanner}>
            <img src={appIcon(sample.id, config)} alt="" />
            <span className={classes.rowLabel}>
              <span>{t('apps.' + sample.id)}</span>
              <small>{t('settings.notifSample')}</small>
            </span>
            <small className={classes.dim}>{t('settings.now')}</small>
          </div>
          <span className={classes.notifChip}>
            <Icon
              icon={config.notificationSound ? 'solar:volume-loud-bold' : 'solar:volume-cross-bold'}
              aria-hidden="true"
            />
            {t(config.notificationSound ? 'settings.toneDefault' : 'settings.silent')}
          </span>
        </div>
        <SettingsItem
          label={t('settings.notificationSound')}
          icon={<SettingsGlyph icon="solar:volume-loud-bold" from="#ff3b30" />}
          right={
            <PillSwitch
              aria-label={t('settings.notificationSound')}
              checked={config.notificationSound}
              onChange={(e) => updatePhoneUiConfig({ notificationSound: e.currentTarget.checked })}
            />
          }
        />
        <SettingsItem
          label={t('settings.closeAllNotifications')}
          icon={<SettingsGlyph icon="solar:close-circle-bold" from="#ff9500" />}
          right={
            <PillSwitch
              aria-label={t('settings.closeAllNotifications')}
              checked={config.notificationsOff}
              onChange={(e) => updatePhoneUiConfig({ notificationsOff: e.currentTarget.checked })}
            />
          }
        />
        <SettingsItem
          label={t('settings.notifyTone')}
          icon={<SettingsGlyph icon="solar:music-note-2-bold" from="#ff2d55" />}
          value={t('settings.toneDefault')}
          onClick={() => setPage('tone')}
        />
      </section>

      <SettingsSection
        label={t('settings.apps')}
        aside={
          offCount > 0
            ? t('settings.appsOff', { count: offCount })
            : t('settings.appsCount', { count: APPS.length })
        }
      >
        <SettingsGroup>
          {APPS.map((a) => (
            <SettingsItem
              key={a.id}
              label={t('apps.' + a.id)}
              icon={<img className={classes.appIcon} src={appIcon(a.id, config)} alt="" />}
              value={
                modes[a.id] ? (
                  <span className={classes.tag}>
                    {t(modes[a.id] === 'off' ? 'common.off' : 'settings.silent')}
                  </span>
                ) : undefined
              }
              onClick={() => setPage(a.id)}
            />
          ))}
        </SettingsGroup>
      </SettingsSection>
    </SettingsPage>
  );
}

export const NOTIFY_TONES = [
  { id: 'default', nameKey: 'settings.toneDefault', src: './sounds/phone_notification.mp3' },
];

export default Notifications;
