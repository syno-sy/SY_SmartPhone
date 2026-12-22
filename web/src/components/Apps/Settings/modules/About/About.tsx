import { useLocales } from '../../../../../providers/LocaleProvider';
import { useBattery } from '../../../../../stores/battery';
import { usePhoneCase } from '../../../../../stores/phoneCase';
import { usePhoneUiConfigStore } from '../../../../../stores/phoneUiConfig';
import { PhoneNumber } from '../../../../PhoneNumber';
import { SettingsGroup, SettingsItem, SettingsPage } from '../../SettingsList';
import classes from '../../Settings.module.css';

export const PHONE_VERSION = '2.0';

/** The About screen shows the phone with its wallpaper, four stat chips and the account details. */
function About({ onBack }: { onBack: () => void }) {
  const { t } = useLocales();
  const { level } = useBattery();
  const { phoneCase, serial } = usePhoneCase();
  const { phoneAccount, phoneLang, wallpaperSrc } = usePhoneUiConfigStore();

  const stats = [
    [t('settings.battery'), `${Math.round(level)}%`],
    [t('settings.versionLabel'), PHONE_VERSION],
    [
      t('settings.phoneCase'),
      t(`settings.case.${phoneCase === 'lightgreen' ? 'lightGreen' : phoneCase}`),
    ],
    [t('settings.language'), phoneLang.toUpperCase()],
  ];

  return (
    <SettingsPage title={t('settings.about')} onBack={onBack}>
      <div className={classes.langHero}>
        <span className={classes.aboutPhone} style={{ backgroundImage: `url(${wallpaperSrc})` }} />
        <span className={classes.name}>{t('settings.phoneOf', { name: phoneAccount.name })}</span>
        <span className={classes.dim}>{t('settings.deviceModel')}</span>
      </div>

      <div className={classes.stats}>
        {stats.map(([label, value]) => (
          <div key={label}>
            <small>{label}</small>
            <b>{value}</b>
          </div>
        ))}
      </div>

      <p className={classes.label} />
      <SettingsGroup>
        <SettingsItem label={t('settings.mId')} value={phoneAccount.mail || '---'} />
        <SettingsItem
          label={t('contacts.phoneNumber')}
          value={<PhoneNumber value={phoneAccount.number || '---'} own />}
        />
        <SettingsItem label={t('settings.serialNumber')} value={serial || '---'} />
      </SettingsGroup>
      <p className={classes.note} style={{ textAlign: 'center' }}>
        {t('settings.madeBy')}
      </p>
    </SettingsPage>
  );
}

export default About;
