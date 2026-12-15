import { useLocales } from '../../../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../../../providers/PhoneModalProvider';
import {
  updatePhoneUiConfig,
  usePhoneUiConfigStore,
  type PhoneAccount,
} from '../../../../../stores/phoneUiConfig';
import { PhoneNumber } from '../../../../PhoneNumber';
import {
  SettingsGlyph,
  SettingsGroup,
  SettingsItem,
  SettingsPage,
  SettingsSection,
} from '../../SettingsList';
import classes from '../../Settings.module.css';

const FIELDS = [
  { key: 'avatar', labelKey: 'settings.profilePhoto', icon: 'solar:camera-bold', color: '#32ade6' },
  { key: 'name', labelKey: 'setup.name', icon: 'solar:user-bold', color: '#0a84ff' },
  { key: 'mail', labelKey: 'setup.email', icon: 'solar:letter-bold', color: '#0a84ff' },
  { key: 'number', labelKey: 'contacts.phoneNumber', icon: 'solar:phone-bold', color: '#30d158' },
] as const;

/** The account page shows a profile card and one editable row per field. */
function Account({ onBack, pickPhoto }: { onBack: () => void; pickPhoto: () => void }) {
  const { t } = useLocales();
  const { openTextModal } = usePhoneModal();
  const { phoneAccount, quickControls } = usePhoneUiConfigStore();

  async function edit(key: keyof PhoneAccount, label: string) {
    if (key === 'avatar') return pickPhoto();
    const value = await openTextModal({
      title: label,
      initialValue: phoneAccount[key] ?? '',
      placeholder: label,
      confirmLabel: t('common.save'),
    });
    const next = value?.trim();
    if (next) updatePhoneUiConfig({ phoneAccount: { [key]: next } });
  }

  return (
    <SettingsPage title={t('settings.fruitId')} onBack={onBack}>
      <section className={classes.idCard}>
        <span className={classes.idTag}>{t('settings.personal')}</span>
        <button
          type="button"
          className={classes.idAvatar}
          onClick={() => void edit('avatar', t('settings.profilePhoto'))}
          aria-label={t('settings.profilePhoto')}
        >
          <img src={phoneAccount.avatar} alt="" />
        </button>
        <span className={classes.name}>{phoneAccount.name}</span>
        <span className={classes.sub}>{phoneAccount.mail}</span>
      </section>

      <SettingsSection label={t('settings.account')}>
        <SettingsGroup>
          {FIELDS.map(({ key, labelKey, icon, color }) => (
            <SettingsItem
              key={key}
              label={t(labelKey)}
              icon={<SettingsGlyph icon={icon} from={color} />}
              value={
                key === 'avatar' ? (
                  <img className={classes.appIcon} src={phoneAccount.avatar} alt="" />
                ) : key === 'number' ? (
                  <PhoneNumber value={phoneAccount.number} own />
                ) : (
                  phoneAccount[key]
                )
              }
              disabled={
                key === 'number' && (quickControls.hideNumber || quickControls.streamerMode)
              }
              onClick={() => void edit(key, t(labelKey))}
            />
          ))}
          <SettingsItem
            label={t('settings.password')}
            icon={<SettingsGlyph icon="solar:key-bold" from="#8e8e93" />}
            disabled
          />
        </SettingsGroup>
      </SettingsSection>
      <p className={classes.note}>{t('settings.accountInfoStored')}</p>
    </SettingsPage>
  );
}

export default Account;
