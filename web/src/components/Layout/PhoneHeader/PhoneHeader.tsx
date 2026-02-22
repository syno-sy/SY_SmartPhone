import { useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { Flex, Group, Text } from '@mantine/core';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { usePhoneTime } from '../../../hooks/usePhoneTime';
import { useStatusBarStyle } from '../../../hooks/useStatusBarStyle';
import { debugData } from '../../../utils/debugData';
import classes from './PhoneHeader.module.css';

debugData([
  { action: 'batteryUpdate', data: 90 },
  { action: 'batteryCharging', data: 0 },
]);
const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);
const Wifi = () => <Icon icon="material-symbols:wifi-rounded" width="16" height="16" />;
const Cellular = () => (
  <Icon icon="material-symbols:android-cell-5-bar-rounded" width="16" height="16" />
);

function BatteryPill({
  percentage,
  charging,
  showPercent = false,
}: {
  percentage: number;
  charging: boolean;
  showPercent?: boolean;
}) {
  const pct = clamp(percentage, 0, 100);
  const fillPct = useMemo(() => (pct === 0 ? 0 : Math.max(pct, 4)), [pct]);
  const batteryClass = [
    classes.batteryBody,
    charging ? classes.batteryCharging : '',
    !charging && pct <= 20 ? classes.batteryLow : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={classes.batteryWrap} aria-label={`Battery ${pct}%`}>
      <div className={batteryClass}>
        <div className={classes.batteryFill} style={{ width: `${fillPct}%` }} />

        {showPercent && !charging && <div className={classes.batteryText}>{pct}</div>}

        {charging && (
          <div className={classes.batteryBolt}>
            <Icon icon="fluent:flash-16-filled" width="10" height="10" />
          </div>
        )}
      </div>

      <div className={classes.batteryCap} />
    </div>
  );
}
export default function PhoneHeader({
  isHomeEditMode = false,
  onDoneHomeEdit,
}: {
  isHomeEditMode?: boolean;
  onDoneHomeEdit?: () => void;
}) {
  const statusBarStyle = useStatusBarStyle();
  const [batteryPercentage, setBatteryPercentage] = useState(100);
  const [batteryCharging, setBatteryCharging] = useState(false);
  const { timeLabel } = usePhoneTime();
  useNuiEvent<number>('batteryUpdate', (p) => setBatteryPercentage(clamp(Number(p) || 0, 0, 100)));
  useNuiEvent<number>('batteryCharging', (c) => setBatteryCharging(!!c));
  return (
    <div
      className={`${classes.phoneHeader} ${statusBarStyle === 'dark' ? classes.phoneHeaderDark : classes.phoneHeaderLight}`}
    >
      <Group justify="space-between" px={20} h="100%" style={{ height: '40px', width: '100%' }}>
        <Text className={classes.headerText} size={'15px'} ml={25} fw={700}>
          {timeLabel}
        </Text>

        {isHomeEditMode ? (
          <button type="button" className={classes.doneButton} onClick={() => onDoneHomeEdit?.()}>
            Done
          </button>
        ) : (
          <Flex gap={3} justify="center" align="center">
            <Cellular />
            <Wifi />
            <BatteryPill percentage={batteryPercentage} charging={batteryCharging} />
          </Flex>
        )}
      </Group>
    </div>
  );
}
