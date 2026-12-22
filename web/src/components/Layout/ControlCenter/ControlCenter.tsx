import { Icon } from '@iconify/react';
import { Avatar, Transition, UnstyledButton, useMantineColorScheme } from '@mantine/core';
import { useEscapeClose } from '../../../hooks/useEscapeClose';
import { usePhoneTime } from '../../../hooks/usePhoneTime';
import { useLocales } from '../../../providers/LocaleProvider';
import { setBrightness } from '../../../stores/brightness';
import { musicControls, useMusicActive } from '../../../stores/nowPlaying';
import {
  updatePhoneUiConfig,
  usePhoneUiConfigStore,
  type QuickControls,
} from '../../../stores/phoneUiConfig';
import { toggleTorch, useTorch } from '../../../stores/torch';
import { PhoneNumber } from '../../PhoneNumber';
import { MusicBar } from '../MusicBar';
import classes from './ControlCenter.module.css';

const TOGGLES: { id: keyof QuickControls; label: string; icon: string; tone: string }[] = [
  {
    id: 'airplaneMode',
    label: 'settings.airplaneMode',
    icon: 'solar:airplane-bold',
    tone: '#ff9f0a',
  },
  { id: 'sdrop', label: 'settings.sdrop', icon: 'reicon:airdrop-filled', tone: '#0a84ff' },
  { id: 'silentMode', label: 'settings.silentMode', icon: 'solar:bell-off-bold', tone: '#7d7aff' },
  {
    id: 'hideNumber',
    label: 'settings.hideNumber',
    icon: 'solar:eye-closed-bold',
    tone: '#30d158',
  },
];

const SHORTCUTS = [
  { appId: 'camera', icon: 'solar:camera-bold' },
  { appId: 'calculator', icon: 'solar:calculator-bold' },
  { appId: 'phone', icon: 'solar:phone-bold' },
  { appId: 'settings', icon: 'solar:settings-bold' },
];

type BarProps = {
  value: number;
  min: number;
  label: string;
  icon: string;
  onChange: (value: number) => void;
  /** Optional tap on the icon, e.g. mute. */
  iconAction?: { label: string; onClick: () => void };
};

/** Full-width level indicator with an invisible native range above it. */
function Bar({ value, min, label, icon, onChange, iconAction }: BarProps) {
  return (
    <div className={classes.bar}>
      <span
        className={classes.barFill}
        style={{ width: `${((value - min) / (100 - min)) * 100}%` }}
      />
      <input
        type="range"
        min={min}
        max={100}
        value={value}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        aria-label={label}
        className={classes.range}
      />
      {iconAction ? (
        <UnstyledButton
          className={classes.barIconButton}
          aria-label={iconAction.label}
          onClick={iconAction.onClick}
        >
          <Icon icon={icon} className={classes.barIcon} />
        </UnstyledButton>
      ) : (
        <Icon icon={icon} className={classes.barIcon} />
      )}
      <span className={classes.barValue}>{value}%</span>
    </div>
  );
}

type ControlCenterProps = {
  opened: boolean;
  onClose: () => void;
  battery: number;
  charging: boolean;
  /** On the lock screen, app shortcuts stay disabled. */
  locked: boolean;
};

/** Control Center opens from the status icons and closes when the backdrop is tapped. */
export function ControlCenter({ opened, onClose, battery, charging, locked }: ControlCenterProps) {
  const { t } = useLocales();
  const { setColorScheme } = useMantineColorScheme();
  const { quickControls, brightness, volume, darkMode, phoneAccount } = usePhoneUiConfigStore();
  const torchOn = useTorch();
  const musicActive = useMusicActive();
  const { timeLabel, dateLabel } = usePhoneTime();
  useEscapeClose(opened, onClose);

  const openApp = (appId: string) => {
    onClose();
    window.dispatchEvent(new CustomEvent('syphone:open-app', { detail: { appId } }));
  };
  const closeOnEmpty = (event: React.MouseEvent) => {
    if (event.target === event.currentTarget) onClose();
  };

  return (
    <Transition mounted={opened} transition="fade" duration={260} exitDuration={220}>
      {(style) => (
        <div className={classes.root} style={style} onClick={closeOnEmpty}>
          <div className={classes.stack} data-closing={!opened || undefined} onClick={closeOnEmpty}>
            <header className={classes.head}>
              <div className={classes.me}>
                <Avatar src={phoneAccount.avatar} radius="lg" className={classes.avatar} />
                <span className={classes.column}>
                  <b className={classes.ellipsis}>{phoneAccount.name}</b>
                  <small>
                    <PhoneNumber value={phoneAccount.number} own />
                  </small>
                </span>
              </div>
              <div className={classes.now}>
                <b>{timeLabel}</b>
                <small>{dateLabel}</small>
              </div>
            </header>

            <div className={classes.signal}>
              <span>
                {quickControls.airplaneMode
                  ? t('settings.airplaneMode')
                  : t('controlCenter.carrier')}
              </span>
              <span className={classes.battery}>
                <i
                  className={classes.batteryTrack}
                  data-low={(!charging && battery <= 20) || undefined}
                >
                  <i style={{ width: `${battery}%` }} />
                </i>
                {charging && <Icon icon="solar:bolt-bold" aria-hidden />}
                {battery}%
              </span>
            </div>

            <section className={classes.toggles}>
              {TOGGLES.map(({ id, label, icon, tone }) => (
                <UnstyledButton
                  key={id}
                  className={classes.toggle}
                  data-on={quickControls[id] || undefined}
                  aria-pressed={quickControls[id]}
                  style={{ '--tone': tone } as React.CSSProperties}
                  onClick={() =>
                    updatePhoneUiConfig({ quickControls: { [id]: !quickControls[id] } })
                  }
                >
                  <span className={classes.toggleDisc}>
                    <Icon icon={icon} />
                  </span>
                  <span className={classes.column}>
                    <b className={classes.ellipsis}>{t(label)}</b>
                    <small>{t(quickControls[id] ? 'common.on' : 'common.off')}</small>
                  </span>
                </UnstyledButton>
              ))}
            </section>

            {musicActive && (
              <MusicBar
                className={classes.music}
                onOpen={
                  locked
                    ? undefined
                    : () => {
                        onClose();
                        musicControls()?.open();
                      }
                }
              />
            )}

            <section className={classes.bars}>
              <Bar
                value={brightness}
                min={10}
                label={t('settings.brightness')}
                icon="solar:sun-bold"
                onChange={setBrightness}
              />
              <Bar
                value={volume}
                min={0}
                label={t('controlCenter.volume')}
                icon={volume === 0 ? 'solar:volume-cross-bold' : 'solar:volume-loud-bold'}
                onChange={(next) => updatePhoneUiConfig({ volume: next })}
                iconAction={{
                  label: t(volume === 0 ? 'controlCenter.unmute' : 'controlCenter.mute'),
                  onClick: () => updatePhoneUiConfig({ volume: volume === 0 ? 50 : 0 }),
                }}
              />
            </section>

            <section className={classes.shorts}>
              <UnstyledButton
                className={classes.short}
                data-on={darkMode || undefined}
                aria-pressed={darkMode}
                onClick={() => {
                  setColorScheme(darkMode ? 'light' : 'dark');
                  updatePhoneUiConfig({ darkMode: !darkMode });
                }}
              >
                <span className={classes.shortDisc}>
                  <Icon icon="solar:moon-bold" />
                </span>
                <small>{t('settings.dark')}</small>
              </UnstyledButton>
              <UnstyledButton
                className={classes.short}
                data-on={torchOn || undefined}
                aria-pressed={torchOn}
                onClick={() => void toggleTorch()}
              >
                <span className={classes.shortDisc}>
                  <Icon icon="solar:flashlight-bold" />
                </span>
                <small>{t('controlCenter.torch')}</small>
              </UnstyledButton>
              {SHORTCUTS.map(({ appId, icon }) => (
                <UnstyledButton
                  key={appId}
                  className={classes.short}
                  disabled={locked}
                  onClick={() => openApp(appId)}
                >
                  <span className={classes.shortDisc}>
                    <Icon icon={icon} />
                  </span>
                  <small>{t(`apps.${appId}`)}</small>
                </UnstyledButton>
              ))}
            </section>
          </div>
        </div>
      )}
    </Transition>
  );
}
