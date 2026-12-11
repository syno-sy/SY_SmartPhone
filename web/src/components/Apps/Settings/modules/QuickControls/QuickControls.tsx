import { useLocales } from '../../../../../providers/LocaleProvider';
import {
  updatePhoneUiConfig,
  usePhoneUiConfigStore,
  type QuickControls as QuickControlState,
} from '../../../../../stores/phoneUiConfig';
import { PillSwitch } from '../../../../Switch/PillSwitch';
import { SettingsGlyph } from '../../SettingsList';
import classes from '../../Settings.module.css';

// codem .sgh-tiles: icon gradients from its SettingsApp
const CONTROLS = [
  {
    id: 'airplaneMode',
    labelKey: 'settings.airplaneMode',
    icon: 'solar:airplane-bold',
    from: '#febb5f',
    to: '#fe9400',
  },
  {
    id: 'sdrop',
    labelKey: 'settings.sdrop',
    icon: 'reicon:airdrop-filled',
    from: '#419afe',
    to: '#0179ff',
  },
  {
    id: 'silentMode',
    labelKey: 'settings.silentMode',
    icon: 'lucide-extended:bell-off-filled',
    from: '#ff6565',
    to: '#fd4040',
  },
  {
    id: 'streamerMode',
    labelKey: 'settings.streamerMode',
    icon: 'andrsrxn:device-pc-share',
    from: '#c841fe',
    to: '#9901ff',
  },
  {
    id: 'hideNumber',
    labelKey: 'settings.hideNumber',
    icon: 'solar:eye-bold',
    from: '#b1b1b1',
    to: '#717171',
  },
] as const;

function QuickControls() {
  const { t } = useLocales();
  const { quickControls } = usePhoneUiConfigStore();
  const toggle = (id: keyof QuickControlState) =>
    updatePhoneUiConfig({ quickControls: { [id]: !quickControls[id] } });

  return (
    <div className={classes.tiles}>
      {CONTROLS.map(({ id, labelKey, icon, from, to }) => {
        const label = t(labelKey);
        const on = quickControls[id];
        return (
          <div
            key={id}
            className={classes.tile}
            data-on={on || undefined}
            onClick={() => toggle(id)}
          >
            <div className={classes.tileTop}>
              <SettingsGlyph icon={icon} from={from} to={to} />
              <PillSwitch
                aria-label={label}
                size="xs"
                checked={on}
                wrapperProps={{ onClick: (event: React.MouseEvent) => event.stopPropagation() }}
                onChange={() => toggle(id)}
              />
            </div>
            <span className={classes.tileLabel}>{label}</span>
            <span className={classes.tileState}>{t(on ? 'common.on' : 'common.off')}</span>
          </div>
        );
      })}
      {/* Wi-Fi is always connected: the tile only names the network. */}
      <div className={`${classes.tile} ${classes.tileInfo}`}>
        <div className={classes.tileTop}>
          <SettingsGlyph icon="akar-icons:wifi" from="#419afe" to="#0179ff" />
        </div>
        <span className={classes.tileLabel}>{t('settings.wifi')}</span>
        <span className={classes.tileState}>{t('settings.wifiNetwork')}</span>
      </div>
    </div>
  );
}

export default QuickControls;
