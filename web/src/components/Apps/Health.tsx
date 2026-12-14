import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  Box,
  Group,
  Paper,
  Progress,
  SimpleGrid,
  Stack,
  Text,
  UnstyledButton,
} from '@mantine/core';
import { useLocales } from '../../providers/LocaleProvider';
import { phoneLength as u } from '../../theme/theme';
import { fetchNui } from '../../utils/fetchNui';
import { isEnvBrowser } from '../../utils/misc';
import { PhoneAppPage } from '../PhoneAppPage/PhoneAppPage';
import { PillSwitch } from '../Switch/PillSwitch';
import { useAppActive, useAppStatusBar } from './appActive';
import { dateKey } from './Calendar/events';

const colors = {
  Health: '#ff453a',
  Armour: '#64d2ff',
  Hunger: '#ffd60a',
  Thirst: '#0a84ff',
  Stress: '#bf5af2',
  Stamina: '#b5ff3a',
  Oxygen: '#2fd8ff',
};
type Day = {
  steps: number;
  meters: number;
  seconds: number;
  ascent: number;
  swim: number;
} & Partial<Record<keyof typeof colors, number>>;
type Profile = { history: Record<string, Day>; goal: number; alerts: boolean };
const empty: Day = { steps: 0, meters: 0, seconds: 0, ascent: 0, swim: 0 };
const pink = '#ff2d6f',
  green = '#b5ff3a',
  cyan = '#2fd8ff';
const card = { bg: '#15161c', radius: u(20), p: u(16), c: 'white' };
const demo: Profile = { goal: 6000, alerts: true, history: {} };
if (isEnvBrowser())
  [4200, 5700, 2700, 6100, 5200, 1800, 3724].forEach((steps, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i - 6);
    demo.history[dateKey(d)] = {
      steps,
      seconds: steps * 0.35,
      meters: steps * 0.76,
      ascent: steps * 0.004,
      swim: 80,
      Health: 94,
      Hunger: 68,
      Thirst: 52,
      Stamina: 84,
      Oxygen: 100,
    };
  });
export default function Health() {
  const { t } = useLocales();
  const active = useAppActive();
  useAppStatusBar('light');
  const [data, set] = useState<Profile>();
  const [selected, pick] = useState('');
  const version = useRef(0);
  async function read(patch: Partial<Profile> = {}) {
    const seq = ++version.current;
    const result = await fetchNui<Profile>('health:stats', patch, Object.assign(demo, patch)).catch(
      () => null
    );
    if (result?.history && seq === version.current) set({ ...result });
  }
  useEffect(() => {
    if (!active) return;
    void read();
    const id = setInterval(() => void read(), 4000);
    return () => clearInterval(id);
  }, [active]);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i - 6);
    return d;
  });
  const today = dateKey(week[6]);
  const history = data?.history ?? {};
  const now = history[today] ?? empty,
    day = selected ? (history[selected] ?? empty) : now,
    goal = data?.goal ?? 6000;
  const counts = week.map((d) => history[dateKey(d)]?.steps ?? 0);
  const minutes = (d: Day) => Math.round(d.seconds / 60),
    floors = (d: Day) => Math.floor(d.ascent / 3);
  const rings = [
    ['steps', pink, now.steps, goal],
    ['active', green, minutes(now), 30],
    ['floors', cyan, floors(now), 10],
  ] as const;
  const metrics = [
    ['steps', pink, 'walking', day.steps.toLocaleString()],
    ['distance', '#ffd60a', 'routing-2', (day.meters / 1000).toFixed(2) + ' km'],
    ['calories', '#ff7a45', 'fire', Math.round(day.meters * 0.055 + day.swim * 0.18) + ' kcal'],
    ['active', green, 'clock-circle', minutes(day) + ' min'],
    ['floors', cyan, 'buildings', floors(day)],
    ['swim', '#5ac8fa', 'water', Math.round(day.swim) + ' m'],
  ];
  return (
    <PhoneAppPage background="#08080c" inlinePadding={16}>
      <Stack gap={u(12)} c="white">
        <Box>
          <Text c={pink} tt="uppercase" fw={600} fz={u(13)}>
            {t('calendar.today')}
          </Text>
          <Text fz={u(32)} fw={500}>
            {t('apps.health')}
          </Text>
        </Box>
        <Box pos="relative" w={u(240)} h={u(240)} mx="auto">
          <svg viewBox="0 0 220 220" width="100%" height="100%" aria-hidden="true">
            {rings.map(([key, color, value, max], i) => (
              <g
                key={key}
                fill="none"
                stroke={color}
                strokeWidth={18}
                transform="rotate(-90 110 110)"
              >
                <circle cx={110} cy={110} r={96 - i * 26} opacity={0.16} />
                {value > 0 && (
                  <circle
                    cx={110}
                    cy={110}
                    r={96 - i * 26}
                    pathLength={100}
                    strokeDasharray="100"
                    strokeDashoffset={100 - Math.min(100, (value / max) * 100)}
                    strokeLinecap="round"
                  />
                )}
              </g>
            ))}
          </svg>
          <Stack pos="absolute" inset={0} align="center" justify="center" gap={0}>
            <Text fw={700} fz={u(21)}>
              {now.steps.toLocaleString()}
            </Text>
            <Text fz={u(11)} opacity={0.65}>
              / {goal.toLocaleString()}
            </Text>
          </Stack>
        </Box>
        <Group justify="space-evenly" gap={u(5)}>
          {rings.map(([key, color, n]) => (
            <Stack key={key} gap={0} align="center">
              <Text fz={u(13)} c={color}>
                ● {t('health.' + key)}
              </Text>
              <Text fw={600}>{n.toLocaleString()}</Text>
            </Stack>
          ))}
        </Group>
        <SimpleGrid cols={2} spacing={u(10)}>
          {metrics.map(([key, color, icon, n]) => (
            <Paper {...card} key={key}>
              <Group gap={u(6)} c={String(color)}>
                <Icon icon={'solar:' + icon + '-bold'} />
                <Text fz={u(14)}>{t('health.' + key)}</Text>
              </Group>
              <Text fw={600} fz={u(24)}>
                {n}
              </Text>
            </Paper>
          ))}
        </SimpleGrid>
        <Paper {...card}>
          <Text fw={600}>{t('health.week')}</Text>
          <Group grow mt="sm">
            {week.map((d, i) => {
              const key = dateKey(d);
              return (
                <UnstyledButton
                  key={key}
                  aria-label={d.toLocaleDateString()}
                  aria-pressed={selected === key}
                  onClick={() => pick(key === selected ? '' : key)}
                >
                  <Stack align="center" gap={4}>
                    <Box
                      h={u(90)}
                      w={u(18)}
                      bg="#ffffff12"
                      style={{ borderRadius: 20, display: 'flex', alignItems: 'end' }}
                    >
                      <Box
                        w="100%"
                        bg={selected === key ? 'white' : pink}
                        h={Math.min(100, Math.max(3, (counts[i] / goal) * 100)) + '%'}
                        style={{ borderRadius: 20 }}
                      />
                    </Box>
                    <Text size="xs" c="white">
                      {d.toLocaleDateString(undefined, { weekday: 'narrow' })}
                    </Text>
                  </Stack>
                </UnstyledButton>
              );
            })}
          </Group>
          <Text mt="sm" opacity={0.65} size="sm">
            {t('health.average')} ·{' '}
            {Math.round(
              counts.reduce((a, b) => a + b, 0) / Math.max(1, counts.filter(Boolean).length)
            )}
          </Text>
        </Paper>
        <Paper {...card}>
          <Stack gap={u(12)}>
            <Text fw={600}>{t('health.vitals')}</Text>
            {(Object.keys(colors) as (keyof typeof colors)[]).map(
              (k) =>
                now[k] != null &&
                (k !== 'Armour' || now[k] > 0) && (
                  <Box key={k}>
                    <Group justify="space-between">
                      <Text size="sm">{t('health.' + k)}</Text>
                      <Text size="sm">{now[k]}%</Text>
                    </Group>
                    <Progress mt={4} bg="#ffffff15" color={colors[k]} value={now[k]} />
                  </Box>
                )
            )}
          </Stack>
        </Paper>
        <Paper {...card}>
          <Stack>
            <Text fw={600}>{t('apps.settings')}</Text>
            <Group justify="space-between">
              <Text>{t('health.goal')}</Text>
              <Group>
                <UnstyledButton c="white" onClick={() => read({ goal: Math.max(500, goal - 500) })}>
                  −
                </UnstyledButton>
                {goal}
                <UnstyledButton
                  c="white"
                  onClick={() => read({ goal: Math.min(50000, goal + 500) })}
                >
                  +
                </UnstyledButton>
              </Group>
            </Group>
            <Group justify="space-between">
              <Text>{t('health.alerts')}</Text>
              <PillSwitch
                aria-label={t('health.alerts')}
                checked={data?.alerts ?? true}
                onChange={(e) => read({ alerts: e.currentTarget.checked })}
              />
            </Group>
          </Stack>
        </Paper>
      </Stack>
    </PhoneAppPage>
  );
}
