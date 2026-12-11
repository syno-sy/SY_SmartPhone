import { useState } from 'react';
import { useLocales } from '../../../../../providers/LocaleProvider';
import {
  updatePhoneUiConfig,
  usePhoneUiConfigStore,
  type IconSet,
  type IconStyle,
} from '../../../../../stores/phoneUiConfig';
import { APP_LIST, appIcon, appIconIn, appIconStyle } from '../../../registry';
import {
  SettingsGlyph,
  SettingsGroup,
  SettingsItem,
  SettingsPage,
  SettingsSection,
  SettingsTick,
} from '../../SettingsList';
import classes from '../../Settings.module.css';

const STYLES: IconStyle[] = ['prism', 'frost', 'onyx'];
const PREVIEW = APP_LIST.slice(0, 8);

export const iconSetName = (t: (key: string) => string, set: IconSet) =>
  t(set === 'custom' ? 'settings.iconSetCustom' : `settings.iconSet.${set}`);

/** App Icons offers three icon sets with a preview, or a style picked per app ("My Set"). */
function AppIcons({ onBack }: { onBack: () => void }) {
  const { t } = useLocales();
  const config = usePhoneUiConfigStore();
  const [picking, setPicking] = useState(false);

  if (picking) {
    // Starting a custom set keeps every app as it looks now.
    const pick = (id: string, style: IconStyle) =>
      updatePhoneUiConfig({
        iconSet: 'custom',
        customIcons: {
          ...Object.fromEntries(APP_LIST.map((app) => [app.id, appIconStyle(app.id, config)])),
          [id]: style,
        },
      });

    return (
      <SettingsPage title={t('settings.iconSetCustom')} onBack={() => setPicking(false)}>
        <SettingsGroup>
          {APP_LIST.map((app) => (
            <div key={app.id} className={classes.row}>
              <img className={classes.appIcon} src={appIcon(app.id, config)} alt="" />
              <span className={classes.rowLabel}>{t('apps.' + app.id)}</span>
              {STYLES.map((style) => (
                <button
                  key={style}
                  type="button"
                  className={classes.iconChoice}
                  data-on={appIconStyle(app.id, config) === style || undefined}
                  onClick={() => pick(app.id, style)}
                  aria-label={`${t('apps.' + app.id)}: ${iconSetName(t, style)}`}
                >
                  <img src={appIconIn(app.id, style)} alt="" />
                </button>
              ))}
            </div>
          ))}
        </SettingsGroup>
      </SettingsPage>
    );
  }

  return (
    <SettingsPage title={t('settings.appIcons')} onBack={onBack}>
      <SettingsSection label={t('settings.iconSets')}>
        <div className={classes.iconSets}>
          {STYLES.map((style) => (
            <button
              key={style}
              type="button"
              className={classes.iconSet}
              data-on={config.iconSet === style || undefined}
              onClick={() => updatePhoneUiConfig({ iconSet: style })}
            >
              <span
                className={classes.iconGrid}
                style={{ backgroundImage: `url(${config.wallpaperSrc})` }}
              >
                {PREVIEW.map((app) => (
                  <img key={app.id} src={appIconIn(app.id, style)} alt="" />
                ))}
              </span>
              <span className={classes.iconSetFoot}>
                <span className={classes.rowLabel}>
                  <span>{iconSetName(t, style)}</span>
                  <small>{t(`settings.iconSetHint.${style}`)}</small>
                </span>
                <SettingsTick on={config.iconSet === style} />
              </span>
            </button>
          ))}
        </div>
      </SettingsSection>

      <SettingsSection label={t('settings.myCustomSet')}>
        <SettingsGroup>
          <SettingsItem
            label={t('settings.iconSetCustom')}
            hint={t('settings.iconSetCustomHint')}
            icon={<SettingsGlyph icon="solar:pallete-2-bold" from="#ff5cf0" to="#a020ff" />}
            value={config.iconSet === 'custom' ? t('common.on') : undefined}
            onClick={() => setPicking(true)}
          />
        </SettingsGroup>
      </SettingsSection>
    </SettingsPage>
  );
}

export default AppIcons;
