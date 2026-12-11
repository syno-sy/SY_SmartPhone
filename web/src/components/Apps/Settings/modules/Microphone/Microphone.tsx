import { useEffect, useState } from 'react';
import { useLocales } from '../../../../../providers/LocaleProvider';
import { getMicChoice, setMicChoice, type MicChoice } from '../../../../../utils/microphone';
import {
  SettingsGlyph,
  SettingsGroup,
  SettingsItem,
  SettingsPage,
  SettingsSection,
  SettingsTick,
} from '../../SettingsList';
import classes from '../../Settings.module.css';

/** codem Microphone: Automatic, or one of this PC's input devices for voice messages and voicemail. */
function Microphone({ onBack }: { onBack: () => void }) {
  const { t } = useLocales();
  const [choice, setChoice] = useState(getMicChoice);
  const [devices, setDevices] = useState<MicChoice[]>([]);

  useEffect(() => {
    // Labels are empty until the page has had mic access once; then show a numbered name.
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((list) =>
        setDevices(
          list
            .filter((d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default')
            .map((d, i) => ({
              id: d.deviceId,
              label: d.label || `${t('settings.microphone')} ${i + 1}`,
            }))
        )
      )
      .catch(() => setDevices([]));
  }, [t]);

  const pick = (next: MicChoice | null) => {
    setMicChoice(next);
    setChoice(next);
  };

  return (
    <SettingsPage title={t('settings.microphone')} onBack={onBack}>
      <SettingsGroup>
        <SettingsItem
          label={t('settings.micAutomatic')}
          hint={t('settings.micAutomaticHint')}
          icon={<SettingsGlyph icon="solar:soundwave-bold" from="#0a84ff" />}
          onClick={() => pick(null)}
          right={<SettingsTick on={!choice} />}
        />
      </SettingsGroup>

      <SettingsSection label={t('settings.inputDevices')}>
        <SettingsGroup>
          {devices.length === 0 ? (
            <SettingsItem
              label={<span className={classes.dim}>{t('settings.noMicrophone')}</span>}
            />
          ) : (
            devices.map((device) => (
              <SettingsItem
                key={device.id}
                label={device.label}
                onClick={() => pick(device)}
                right={<SettingsTick on={choice?.id === device.id} />}
              />
            ))
          )}
        </SettingsGroup>
      </SettingsSection>
      <p className={classes.note}>{t('settings.micNote')}</p>
    </SettingsPage>
  );
}

export default Microphone;
