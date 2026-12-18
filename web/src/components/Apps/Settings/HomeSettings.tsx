import { settings as phoneSettings } from '../../../publicConfig';
import { Icon } from '@iconify/react';
import { usePhoneClipboard } from '../../../hooks/usePhoneClipboard';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import {
  setPhonePositionEditing,
  usePhonePositionEditing,
  usePhoneUiConfigStore,
} from '../../../stores/phoneUiConfig';
import { getMicChoice } from '../../../utils/microphone';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PhoneNumber } from '../../PhoneNumber';
import { PillSwitch } from '../../Switch/PillSwitch';
import { PHONE_VERSION } from './modules/About/About';
import { iconSetName } from './modules/AppIcons/AppIcons';
import QuickControls from './modules/QuickControls/QuickControls';
import {
  Chevron,
  SettingsGlyph,
  SettingsGroup,
  SettingsItem,
  SettingsSection,
} from './SettingsList';
import { ShareContactDrawer } from './ShareContactDrawer';
import classes from './Settings.module.css';

export type SettingsPageId =
  | 'account'
  | 'notifications'
  | 'ringtones'
  | 'microphone'
  | 'wallpaper'
  | 'display'
  | 'appIcons'
  | 'widgets'
  | 'passcode'
  | 'actionButton'
  | 'language'
  | 'dateTime'
  | 'islandZoo'
  | 'about';

export default function HomeSettings({
  open,
  pickPhoto,
}: {
  pickPhoto: () => void;
  open: (page: SettingsPageId) => void;
}) {
  const { t } = useLocales();
  const config = usePhoneUiConfigStore();
  const { phoneAccount } = config;
  const canSetPhonePosition = usePhonePositionEditing();
  const number = phoneAccount.number.trim();
  const clipboard = usePhoneClipboard();
  const { openDrawer } = usePhoneDrawer();

  function openShareContact() {
    clipboard.reset();
    openDrawer({
      icon: <Icon icon="reicon:airdrop-filled" aria-hidden="true" />,
      title: t('settings.shareContact'),
      description: t('settings.shareWithSDrop'),
      children: <ShareContactDrawer />,
    });
  }

  const row = (page: SettingsPageId, label: string, icon: React.ReactNode, value?: string) => (
    <SettingsItem key={page} label={label} icon={icon} value={value} onClick={() => open(page)} />
  );

  return (
    <PhoneAppPage
      background="var(--settings-bg)"
      inlinePadding="calc(18 * var(--u))"
      bottomInset="calc(56 * var(--u))"
    >
      <header className={classes.head}>
        <h1 className={classes.title}>{t('settings.settings')}</h1>
        <span className={classes.device}>{t('settings.deviceModel')}</span>
      </header>

      <section className={classes.profile}>
        <div className={classes.profileMain}>
          <button
            className={classes.avatar}
            type="button"
            aria-label={t('settings.profilePhoto')}
            onClick={pickPhoto}
          >
            <img className={classes.avatar} src={phoneAccount.avatar} alt="" />
          </button>
          <button type="button" className={classes.accountLink} onClick={() => open('account')}>
            <span className={classes.profileText}>
              <span className={classes.name}>{phoneAccount.name}</span>
              <span className={classes.sub}>{t('settings.accountInfo')}</span>
            </span>
            <Chevron />
          </button>
        </div>
        <div className={classes.numberRow}>
          <div className={classes.number}>
            <span>{t('contacts.phoneNumber')}</span>
            <b>
              <PhoneNumber value={number || '---'} own />
            </b>
          </div>
          <button
            type="button"
            className={classes.pill}
            disabled={!number}
            onClick={openShareContact}
          >
            <Icon icon="reicon:airdrop-filled" aria-hidden="true" />
            {t('common.share')}
          </button>
          <button
            type="button"
            className={classes.pill}
            disabled={!number}
            onClick={() => void clipboard.copy(number)}
          >
            <Icon icon="solar:copy-bold" aria-hidden="true" />
            {t(clipboard.copied ? 'common.copied' : 'common.copy')}
          </button>
        </div>
        {clipboard.error && (
          <span role="alert" className={classes.dim}>
            {t('errors.copyNumberFailed')}
          </span>
        )}
      </section>

      <SettingsSection label={t('settings.quickControls')}>
        <QuickControls />
      </SettingsSection>

      <SettingsSection label={t('settings.soundAlerts')}>
        <SettingsGroup>
          {row(
            'notifications',
            t('settings.notifications'),
            <SettingsGlyph icon="solar:bell-bold" from="#ff6565" to="#fd4040" />
          )}
          {row(
            'ringtones',
            t('settings.ringtones'),
            <SettingsGlyph icon="solar:music-note-2-bold" from="#fe7ecf" to="#e90394" />,
            t('settings.toneDefault')
          )}
          {row(
            'microphone',
            t('settings.microphone'),
            <SettingsGlyph icon="solar:microphone-3-bold" from="#ff9f43" to="#f76b1c" />,
            getMicChoice()?.label ?? t('settings.micAutomatic')
          )}
        </SettingsGroup>
      </SettingsSection>

      <SettingsSection label={t('settings.lookFeel')}>
        <SettingsGroup>
          {row(
            'wallpaper',
            t('settings.wallpaper'),
            <SettingsGlyph icon="solar:gallery-wide-bold" from="#41c8fe" to="#069cd9" />
          )}
          {row(
            'display',
            t('settings.display'),
            <SettingsGlyph icon="solar:sun-bold" from="#4183fe" to="#3478f6" />,
            t(
              config.appearanceAuto
                ? 'settings.automatic'
                : config.darkMode
                  ? 'settings.dark'
                  : 'settings.light'
            )
          )}
          {row(
            'appIcons',
            t('settings.appIcons'),
            <SettingsGlyph icon="solar:widget-5-bold" from="#ff5cf0" to="#a020ff" />,
            iconSetName(t, config.iconSet)
          )}
          {row(
            'widgets',
            t('widgets.settings'),
            <SettingsGlyph icon="solar:widget-5-bold" from="#6089ff" to="#4559cb" />
          )}
        </SettingsGroup>
      </SettingsSection>

      <SettingsSection label={t('settings.security')}>
        <SettingsGroup>
          {row(
            'passcode',
            t(phoneSettings.facePass ? 'settings.passcodeFacepass' : 'settings.passcode'),
            <SettingsGlyph icon="solar:lock-password-bold" from="#41fe70" to="#30d158" />,
            t(config.homePassword ? 'common.on' : 'common.off')
          )}
        </SettingsGroup>
      </SettingsSection>

      <SettingsSection label={t('settings.device')}>
        <SettingsGroup>
          {row(
            'actionButton',
            t('settings.actionButton'),
            <SettingsGlyph icon="solar:round-alt-arrow-up-bold" from="#5f6b7a" to="#2f3640" />,
            t(`settings.actionMode.${config.actionButton}`)
          )}
          {row(
            'language',
            t('settings.language'),
            <SettingsGlyph icon="solar:global-bold" from="#41fe7a" to="#04cf41" />,
            config.phoneLang.toUpperCase()
          )}
          {row(
            'dateTime',
            t('settings.dateTime'),
            <SettingsGlyph icon="solar:clock-circle-bold" from="#ffc973" to="#ffb338" />,
            t(config.timeDisplay === 'game' ? 'settings.timeGame' : 'settings.timeLocal')
          )}
          {row(
            'islandZoo',
            t('settings.islandZoo.title'),
            <SettingsGlyph icon="solar:cat-bold" from="#2ee6c5" to="#0ca68a" />
          )}
          <SettingsItem
            label={t('settings.phonePosition')}
            icon={<SettingsGlyph icon="solar:maximize-square-2-bold" from="#c841fe" to="#9901ff" />}
            right={
              <PillSwitch
                aria-label={t('settings.phonePosition')}
                checked={canSetPhonePosition}
                onChange={(event) => setPhonePositionEditing(event.currentTarget.checked)}
              />
            }
          />
          {row(
            'about',
            t('settings.about'),
            <SettingsGlyph icon="solar:info-circle-bold" from="#4183fe" to="#3478f6" />,
            PHONE_VERSION
          )}
        </SettingsGroup>
      </SettingsSection>
    </PhoneAppPage>
  );
}
