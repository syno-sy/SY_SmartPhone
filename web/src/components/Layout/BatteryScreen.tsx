import { useEffect, useState } from 'react';
import { Box, Center, Text, Transition } from '@mantine/core';
import { useLocales } from '../../providers/LocaleProvider';
import { useBattery } from '../../stores/battery';
import { phoneLength as u } from '../../theme/theme';
import classes from './BatteryScreen.module.css';

export default function BatteryScreen() {
  const { level, charging } = useBattery();
  const { t } = useLocales();
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    setPreview(charging);
    if (!charging) return;
    const timer = window.setTimeout(() => setPreview(false), 6000);
    return () => window.clearTimeout(timer);
  }, [charging]);
  const dead = level === 0 && !charging;
  return (
    <Transition mounted={level === 0 || (preview && charging)} transition="fade" duration={300}>
      {(style) => (
        <Center className={classes.screen} style={style} role="status">
          <Box w={u(320)} h={u(320)}>
            <svg viewBox="0 0 320 320" width="100%" height="100%" aria-hidden="true">
              <circle
                cx="160"
                cy="160"
                r="148"
                fill="none"
                stroke={dead ? '#29292c' : '#142f1a'}
                strokeWidth="20"
              />
              {dead ? (
                <g className={classes.pulse}>
                  <rect
                    x="76"
                    y="120"
                    width="160"
                    height="80"
                    rx="21"
                    fill="none"
                    stroke="#66666b"
                    strokeWidth="6"
                  />
                  <path d="M245 146q16 14 0 28" fill="#66666b" />
                  <rect x="84" y="128" width="14" height="64" rx="7" fill="#ff453a" />
                </g>
              ) : (
                <circle
                  cx="160"
                  cy="160"
                  r="148"
                  stroke="#78d97d"
                  strokeWidth="20"
                  fill="none"
                  strokeLinecap="round"
                  transform="rotate(-90 160 160)"
                  pathLength={100}
                  strokeDasharray="100"
                  strokeDashoffset={100 - level}
                  className={classes.charge}
                />
              )}
              <path
                d="M178 98 123 166Q119 173 128 173H154L141 222 198 153Q202 146 193 146H166Z"
                fill={dead ? '#fafafa' : '#78d97d'}
                stroke="#000"
                strokeWidth="4"
                strokeLinejoin="round"
              />
            </svg>
          </Box>
          <Text pos="absolute" bottom={u(52)} ta="center" fz={u(20)}>
            {dead ? t('battery.empty') : t('widgets.charging') + ' · ' + level + '%'}
          </Text>
        </Center>
      )}
    </Transition>
  );
}
