import { useEffect, useState } from 'react';
import { Skeleton } from '@mantine/core';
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

/** Choose automatic input or a specific microphone for voice messages and voicemail. */
function Microphone({ onBack }: { onBack: () => void }) {
  const { t } = useLocales();
  const [choice, setChoice] = useState(getMicChoice);
  const [devices, setDevices] = useState<MicChoice[] | null>(null);

  useEffect(() => {
    // Labels are empty until the page has had mic access once; then show a numbered name.
    let active = true;
    void (navigator.mediaDevices?.enumerateDevices?.() ?? Promise.resolve([]))

      .then(
        (list) =>
          active &&
          setDevices(
            list
              .filter((d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default')
              .map((d, i) => ({
                id: d.deviceId,
                label: d.label || `${t('settings.microphone')} ${i + 1}`,
              }))
          )
      )
      .catch(() => {
        if (active) setDevices([]);
      });
    return () => {
      active = false;
    };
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
          {devices === null ? (
            [65, 48, 58].map((width) => (
              <SettingsItem
                key={width}
                label={<Skeleton height="0.85em" width={width + '%'} radius="md" />}
              />
            ))
          ) : devices.length === 0 ? (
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
