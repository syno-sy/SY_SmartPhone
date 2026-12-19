import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { Slider } from '@mantine/core';
import { usePhoneTime } from '../../../../../hooks/usePhoneTime';
import { useLocales } from '../../../../../providers/LocaleProvider';
import { useBrightnessStore } from '../../../../../stores/brightness';
import { usePhoneCase } from '../../../../../stores/phoneCase';
import {
  updatePhoneUiConfig,
  usePhoneUiConfigStore,
  type PhoneCase,
} from '../../../../../stores/phoneUiConfig';
import { PillSwitch } from '../../../../Switch/PillSwitch';
import { SettingsItem, SettingsPage, SettingsSection, SettingsTick } from '../../SettingsList';
import classes from '../../Settings.module.css';

// Case colours, one per phone item (Config.PhoneCases); the frames are in img/frames.
const CASES: { id: PhoneCase; label: string; color: string }[] = [
  { id: 'black', label: 'black', color: '#2b2b2e' },
  { id: 'white', label: 'white', color: '#f2f2f2' },
  { id: 'cream', label: 'cream', color: '#efe3c8' },
  { id: 'mint', label: 'mint', color: '#bfe6d4' },
  { id: 'rose', label: 'rose', color: '#d9a7a0' },
  { id: 'fuchsia', label: 'fuchsia', color: '#c2418f' },
  { id: 'lightgreen', label: 'lightGreen', color: '#b9dd8f' },
  { id: 'orange', label: 'orange', color: '#f29a52' },
];

function Display({ onBack }: { onBack: () => void }) {
  const { t } = useLocales();
  const { hour12, timeLabel } = usePhoneTime();
  const { brightness, setBrightness } = useBrightnessStore();
  const { phoneCase, choose } = usePhoneCase();
  const { phoneScale, darkMode, appearanceAuto, wallpaperSrc } = usePhoneUiConfigStore();
  // The size slider moves freely; the phone only resizes when the drag ends.
  const [scale, setScale] = useState(() => Math.round(phoneScale * 100));
  useEffect(() => setScale(Math.round(phoneScale * 100)), [phoneScale]);

  const mode = (dark: boolean) => (
    <button
      type="button"
      className={classes.mode}
      onClick={() => updatePhoneUiConfig({ darkMode: dark, appearanceAuto: false })}
    >
      <span
        className={classes.modePhone}
        data-light={!dark || undefined}
        style={{ backgroundImage: `url(${wallpaperSrc})` }}
      >
        <b>
          <span className={hour12 ? classes.shortClock : undefined}>{timeLabel}</span>
        </b>
        <i />
        <i />
      </span>
      <span>{t(dark ? 'settings.dark' : 'settings.light')}</span>
      <SettingsTick on={darkMode === dark} />
    </button>
  );

  return (
    <SettingsPage title={t('settings.display')} onBack={onBack}>
      <SettingsSection label={t('settings.appearance')}>
        <section className={classes.card}>
          <div className={classes.modes}>
            {mode(false)}
            {mode(true)}
          </div>
          <SettingsItem
            label={t('settings.automatic')}
            hint={t('settings.automaticHint')}
            right={
              <PillSwitch
                aria-label={t('settings.automatic')}
                checked={appearanceAuto}
                onChange={(e) => updatePhoneUiConfig({ appearanceAuto: e.currentTarget.checked })}
              />
            }
          />
        </section>
      </SettingsSection>

      <SettingsSection label={t('settings.brightness')}>
        <div className={`${classes.card} ${classes.slider}`}>
          <Icon icon="solar:sun-2-linear" aria-hidden="true" />
          <Slider
            thumbSize={24}
            styles={{
              thumb: {
                borderWidth: 2,
                padding: 3,
                border: 'none',
                boxShadow: 'rgba(0, 0, 0, 0.1) 0px 0px 0px 1px inset',
              },
            }}
            size={'xs'}
            flex={1}
            label={null}
            value={brightness}
            onChange={setBrightness}
            min={10}
            max={100}
            aria-label={t('settings.brightness')}
          />
          <Icon icon="solar:sun-bold" aria-hidden="true" />
        </div>
      </SettingsSection>

      <SettingsSection label={t('settings.size')} aside={`${scale}%`}>
        <div className={`${classes.card} ${classes.slider}`}>
          <small>A</small>
          <Slider
            thumbSize={24}
            styles={{
              thumb: {
                borderWidth: 2,
                padding: 3,
                border: 'none',
                boxShadow: 'rgba(0, 0, 0, 0.1) 0px 0px 0px 1px inset',
              },
            }}
            size={'xs'}
            flex={1}
            label={null}
            value={scale}
            onChange={setScale}
            onChangeEnd={(v) => updatePhoneUiConfig({ phoneScale: v / 100 })}
            min={50}
            max={150}
            aria-label={t('settings.size')}
          />
          <b>A</b>
        </div>
      </SettingsSection>

      <SettingsSection label={t('settings.phoneCase')}>
        <div className={classes.cases}>
          {CASES.map((c) => (
            <button
              key={c.id}
              type="button"
              className={classes.case}
              disabled={!choose}
              aria-pressed={c.id === phoneCase}
              data-on={c.id === phoneCase || undefined}
              onClick={() => updatePhoneUiConfig({ phoneCase: c.id })}
            >
              <span style={{ background: c.color }} />
              {t(`settings.case.${c.label}`)}
            </button>
          ))}
        </div>
        <p className={classes.note}>
          {t(choose ? 'settings.caseNoteChoose' : 'settings.caseNote')}
        </p>
      </SettingsSection>
    </SettingsPage>
  );
}

export default Display;
