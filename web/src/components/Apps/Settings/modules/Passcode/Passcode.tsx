import { useLocales } from '../../../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../../../providers/PhoneModalProvider';
import { settings as phoneSettings } from '../../../../../publicConfig';
import { updatePhoneUiConfig, usePhoneUiConfigStore } from '../../../../../stores/phoneUiConfig';
import { PillSwitch } from '../../../../Switch/PillSwitch';
import { SettingsGlyph, SettingsGroup, SettingsItem, SettingsPage } from '../../SettingsList';
import classes from '../../Settings.module.css';

const PIN_LENGTH = 4;

/** Passcode settings let users turn the lock-screen passcode on or off, or change it. */
function Passcode({ onBack }: { onBack: () => void }) {
  const { t } = useLocales();
  const { openTextModal } = usePhoneModal();
  const { homePassword, facePass } = usePhoneUiConfigStore();

  async function askPin() {
    const value = await openTextModal({
      title: t(homePassword ? 'settings.changePasscode' : 'settings.enablePasscode'),
      description: t('settings.pinDigits', { length: PIN_LENGTH }),
      placeholder: '••••',
      confirmLabel: t('common.save'),
    });
    const pin = value?.replace(/\D/g, '') ?? '';
    if (pin.length === PIN_LENGTH) updatePhoneUiConfig({ homePassword: pin });
  }

  return (
    <SettingsPage
      title={t(phoneSettings.facePass ? 'settings.passcodeFacepass' : 'settings.passcode')}
      onBack={onBack}
    >
      <SettingsGroup>
        <SettingsItem
          label={t('settings.enablePasscode')}
          icon={<SettingsGlyph icon="solar:lock-password-bold" from="#41fe70" to="#30d158" />}
          right={
            <PillSwitch
              aria-label={t('settings.enablePasscode')}
              checked={!!homePassword}
              onChange={(e) =>
                e.currentTarget.checked ? void askPin() : updatePhoneUiConfig({ homePassword: '' })
              }
            />
          }
        />
        {phoneSettings.facePass && (
          <SettingsItem
            label={t('settings.facePass')}
            icon={<SettingsGlyph icon="solar:lock-password-bold" from="#44aaff" to="#007aff" />}
            right={
              <PillSwitch
                aria-label={t('settings.facePass')}
                disabled={!homePassword}
                checked={!!homePassword && facePass}
                onChange={(e) => updatePhoneUiConfig({ facePass: e.currentTarget.checked })}
              />
            }
          />
        )}
      </SettingsGroup>
      <p className={classes.label} />
      <SettingsGroup>
        <SettingsItem
          label={t('settings.changePasscode')}
          icon={<SettingsGlyph icon="solar:keyboard-bold" from="#41fe70" to="#30d158" />}
          onClick={() => void askPin()}
          disabled={!homePassword}
        />
      </SettingsGroup>
    </SettingsPage>
  );
}

export default Passcode;
