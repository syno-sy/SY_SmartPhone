import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Text, UnstyledButton } from '@mantine/core';
import { usePhoneTime } from '../../../hooks/usePhoneTime';
import { useStatusBarStyle } from '../../../hooks/useStatusBarStyle';
import { useLocales } from '../../../providers/LocaleProvider';
import { useBattery } from '../../../stores/battery';
import { useIslandWide } from '../../../stores/islandFlash';
import { usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';
import { useSignalLevel } from '../../../stores/signal';
import { debugData } from '../../../utils/debugData';
import { ControlCenter } from '../ControlCenter/ControlCenter';
import classes from './PhoneHeader.module.css';

debugData([
  { action: 'batteryUpdate', data: 90 },
  { action: 'batteryCharging', data: 0 },
  { action: 'signalUpdate', data: 2 },
]);
const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);
// Status bar SVGs for signal bars, Wi-Fi, and battery.
const CELL_BARS = [
  'M2.13333 7.54H1.06667C0.47756 7.54 0 8.06 0 8.71V11.05C0 11.7 0.47756 12.23 1.06667 12.23H2.13333C2.72244 12.23 3.2 11.7 3.2 11.05V8.71C3.2 8.06 2.72244 7.54 2.13333 7.54Z',
  'M7.43411 5.09H6.36745C5.77834 5.09 5.30078 5.63 5.30078 6.28V11.04C5.30078 11.69 5.77834 12.23 6.36745 12.23H7.43411C8.02322 12.23 8.50078 11.69 8.50078 11.04V6.28C8.50078 5.63 8.02322 5.09 7.43411 5.09Z',
  'M11.7659 2.45H12.8326C13.4217 2.45 13.8992 2.97 13.8992 3.62V11.05C13.8992 11.7 13.4217 12.23 12.8326 12.23H11.7659C11.1768 12.23 10.6992 11.7 10.6992 11.05V3.62C10.6992 2.97 11.1768 2.45 11.7659 2.45Z',
  'M19.2 1.15C19.2 0.51 18.7224 0 18.1333 0H17.0667C16.4776 0 16 0.51 16 1.15V11.08C16 11.71 16.4776 12.23 17.0667 12.23H18.1333C18.7224 12.23 19.2 11.71 19.2 11.08V1.15Z',
];
/** `level` 0-4 from client/signal.lua; bars above it are dimmed. */
const Cellular = ({ level }: { level: number }) => (
  <svg className={classes.cellIcon} fill="none" viewBox="0 0 19.2 12.2264" aria-hidden="true">
    {CELL_BARS.map((d, index) => (
      <path key={d} d={d} fill="currentColor" opacity={level > index ? 1 : 0.3} />
    ))}
  </svg>
);
const Wifi = () => (
  <svg className={classes.wifiIcon} fill="none" viewBox="0 0 17.1417 12.3283" aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      fill="currentColor"
      d="M8.5713 2.46628C11.0584 2.46639 13.4504 3.38847 15.2529 5.04195C15.3887 5.1696 15.6056 5.16799 15.7393 5.03834L17.0368 3.77487C17.1045 3.70911 17.1422 3.62004 17.1417 3.52735C17.1411 3.43467 17.1023 3.34603 17.0338 3.28104C12.3028 -1.09368 4.83907 -1.09368 0.108056 3.28104C0.039524 3.34598 0.000639766 3.4346 7.82398e-06 3.52728C-0.000624118 3.61996 0.0370483 3.70906 0.104689 3.77487L1.40255 5.03834C1.53615 5.16819 1.75327 5.1698 1.88893 5.04195C3.69167 3.38836 6.08395 2.46628 8.5713 2.46628ZM8.56795 6.68656C9.92527 6.68647 11.2341 7.19821 12.2403 8.12234C12.3763 8.2535 12.5907 8.25065 12.7234 8.11593L14.0106 6.79663C14.0784 6.72742 14.1161 6.63355 14.1151 6.53599C14.1141 6.43844 14.0746 6.34536 14.0054 6.27757C10.9416 3.38672 6.19688 3.38672 3.13305 6.27757C3.06384 6.34536 3.02435 6.43849 3.02345 6.53607C3.02254 6.63365 3.06028 6.72752 3.12822 6.79663L4.41513 8.11593C4.54778 8.25065 4.76215 8.2535 4.89823 8.12234C5.90368 7.19882 7.21152 6.68713 8.56795 6.68656ZM11.0924 9.48011C11.0943 9.58546 11.0572 9.68703 10.9899 9.76084L8.81327 12.2156C8.74946 12.2877 8.66247 12.3283 8.5717 12.3283C8.48093 12.3283 8.39394 12.2877 8.33013 12.2156L6.1531 9.76084C6.08585 9.68697 6.04886 9.58537 6.05085 9.48002C6.05284 9.37467 6.09365 9.27491 6.16364 9.20429C7.55374 7.8904 9.58966 7.8904 10.9798 9.20429C11.0497 9.27497 11.0904 9.37476 11.0924 9.48011Z"
    />
  </svg>
);
const Airplane = () => (
  <Icon icon="material-symbols:flight-rounded" className={classes.planeIcon} />
);

/** The battery fill is green while charging and red at 20% or less. */
function Battery({ percentage, charging }: { percentage: number; charging: boolean }) {
  const pct = clamp(percentage, 0, 100);
  const fill = charging ? '#78D97D' : pct <= 20 ? '#EF6262' : 'currentColor';
  return (
    <svg
      className={classes.batteryIcon}
      fill="none"
      viewBox="0 0 27.328 13"
      role="img"
      aria-label={`Battery ${pct}%`}
    >
      <rect height="12" opacity="0.35" rx="3.8" stroke="currentColor" width="24" x="0.5" y="0.5" />
      <path
        d="M26 4.78113V8.8566C26.8047 8.51143 27.328 7.70847 27.328 6.81886C27.328 5.92926 26.8047 5.1263 26 4.78113"
        fill="currentColor"
        opacity="0.4"
      />
      <rect fill={fill} height="9" rx="2.5" width={(pct / 100) * 21} x="2" y="2" />
      {charging && (
        <path
          d="M14.3 0 8 7.4h4L10.9 13 17 5.5h-4z"
          fill="#fff"
          stroke="#146e38"
          strokeWidth=".7"
        />
      )}
    </svg>
  );
}
export default function PhoneHeader({
  isHomeEditMode = false,
  onDoneHomeEdit,
  locked = false,
}: {
  isHomeEditMode?: boolean;
  onDoneHomeEdit?: () => void;
  locked?: boolean;
}) {
  const { t } = useLocales();
  const [controlCenterOpen, setControlCenterOpen] = useState(false);
  const islandWide = useIslandWide();
  const statusBarStyle = useStatusBarStyle();
  const { quickControls } = usePhoneUiConfigStore();
  const { level: batteryPercentage, charging: batteryCharging } = useBattery();
  // Full bars until Lua reports one (or when Config.CellTower is off).
  const signal = useSignalLevel();
  const { timeLabel, hour12 } = usePhoneTime();
  return (
    <>
      <div
        data-island-wide={islandWide || undefined}
        className={`${classes.phoneHeader} ${statusBarStyle === 'dark' && !controlCenterOpen ? classes.phoneHeaderDark : classes.phoneHeaderLight}`}
      >
        <Text className={classes.headerText} data-hour12={hour12 || undefined} fw={700}>
          {timeLabel}
        </Text>

        {isHomeEditMode ? (
          <button type="button" className={classes.doneButton} onClick={() => onDoneHomeEdit?.()}>
            Done
          </button>
        ) : (
          <UnstyledButton
            className={classes.statusSignals}
            aria-label={t('controlCenter.title')}
            aria-expanded={controlCenterOpen}
            onClick={() => setControlCenterOpen((open) => !open)}
          >
            {/* Airplane mode turns the radios off: one plane icon replaces signal and wifi. */}
            {quickControls.airplaneMode ? (
              <Airplane />
            ) : (
              <>
                <Cellular level={signal} />
                <Wifi />
              </>
            )}
            <Battery percentage={batteryPercentage} charging={batteryCharging} />
          </UnstyledButton>
        )}
      </div>
      <ControlCenter
        opened={controlCenterOpen}
        onClose={() => setControlCenterOpen(false)}
        battery={batteryPercentage}
        charging={batteryCharging}
        locked={locked}
      />
    </>
  );
}
