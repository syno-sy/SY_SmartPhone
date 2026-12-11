import { Icon } from '@iconify/react';
import { useLocales } from '../../../../../providers/LocaleProvider';
import {
  ACTION_MODES,
  updatePhoneUiConfig,
  usePhoneUiConfigStore,
  type ActionMode,
} from '../../../../../stores/phoneUiConfig';
import { SettingsPage } from '../../SettingsList';
import classes from '../../Settings.module.css';

export const ACTION_MODE_META: Record<ActionMode, { icon: string; color: string }> = {
  silent: { icon: 'lucide-extended:bell-off-filled', color: '#ff453a' },
  screenshot: { icon: 'solar:gallery-bold', color: '#30b0c7' },
  fastshare: { icon: 'reicon:airdrop-filled', color: '#0a84ff' },
  flashlight: { icon: 'solar:flashlight-on-bold', color: '#ffb800' },
  flightmode: { icon: 'solar:airplane-bold', color: '#ff9f0a' },
  camera: { icon: 'solar:camera-bold', color: '#8e8e93' },
};

/** codem "Engage Button": the button in the middle, its neighbours either side, and dots. */
function ActionButton({ onBack }: { onBack: () => void }) {
  const { t } = useLocales();
  const { actionButton } = usePhoneUiConfigStore();
  const index = ACTION_MODES.indexOf(actionButton);
  const at = (i: number) => ACTION_MODES[(i + ACTION_MODES.length) % ACTION_MODES.length];
  const pick = (mode: ActionMode) => updatePhoneUiConfig({ actionButton: mode });
  const meta = ACTION_MODE_META[actionButton];

  const side = (mode: ActionMode) => (
    <button
      type="button"
      className={classes.abSide}
      onClick={() => pick(mode)}
      aria-label={t(`settings.actionMode.${mode}`)}
    >
      <Icon icon={ACTION_MODE_META[mode].icon} aria-hidden="true" />
    </button>
  );

  return (
    <SettingsPage title={t('settings.actionButton')} onBack={onBack}>
      <section className={classes.abStage}>
        <div className={classes.abRow}>
          {side(at(index - 1))}
          <span className={classes.abPill} style={{ ['--ab' as string]: meta.color }}>
            <Icon icon={meta.icon} aria-hidden="true" />
          </span>
          {side(at(index + 1))}
        </div>
        <div className={classes.abDots}>
          {ACTION_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              data-on={mode === actionButton || undefined}
              onClick={() => pick(mode)}
              aria-label={t(`settings.actionMode.${mode}`)}
            />
          ))}
        </div>
        <b className={classes.abName}>{t(`settings.actionMode.${actionButton}`)}</b>
        <span className={classes.dim}>{t(`settings.actionHint.${actionButton}`)}</span>
      </section>
      <p className={classes.note}>{t('settings.actionNote')}</p>
    </SettingsPage>
  );
}

export default ActionButton;
