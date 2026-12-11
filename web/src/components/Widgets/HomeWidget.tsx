import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Box,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  UnstyledButton,
} from '@mantine/core';
import { usePhoneTime } from '../../hooks/usePhoneTime';
import { useLocales } from '../../providers/LocaleProvider';
import { useBattery } from '../../stores/battery';
import { openClockTab } from '../../stores/clock';
import type { WidgetId } from './widgetCatalog';
import { useWidgetData, type RadioAction } from './WidgetData';
import classes from './HomeWidget.module.css';

const WEATHER = {
  clear: { icon: 'solar:sun-bold', label: 'widgets.weatherClear' },
  clouds: { icon: 'solar:cloud-sun-bold', label: 'widgets.weatherClouds' },
  rain: { icon: 'solar:cloud-rain-bold', label: 'widgets.weatherRain' },
  storm: { icon: 'solar:cloud-bolt-bold', label: 'widgets.weatherStorm' },
  snow: { icon: 'solar:snowflake-bold', label: 'widgets.weatherSnow' },
  haze: { icon: 'solar:cloud-bold', label: 'widgets.weatherHaze' },
  unknown: { icon: 'solar:cloud-bold', label: 'widgets.unavailable' },
};

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const month = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const currency = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' });

function WeatherWidget() {
  const { t } = useLocales();
  const { weather } = useWidgetData();
  const condition =
    Object.entries(WEATHER).find(([key]) => key === weather?.condition)?.[1] ?? WEATHER.unknown;

  return (
    <>
      <Stack gap={4} className={classes.weatherCopy} justify="space-between">
        <Group gap={5} wrap="nowrap" className={classes.heading}>
          <Icon icon="solar:map-point-bold" aria-hidden />
          <Text size="xs" truncate>
            {weather?.zone || t('settings.weather')}
          </Text>
        </Group>
        <Stack gap={2}>
          <Text className={classes.metric}>{t(condition.label)}</Text>
          <Text className={classes.secondary}>{t('widgets.currentWeather')}</Text>
        </Stack>
      </Stack>
      <Icon icon={condition.icon} className={classes.weatherIcon} aria-hidden />
    </>
  );
}

function ClockWidget() {
  const { t } = useLocales();
  const { hours, minutes, timeLabel } = usePhoneTime();

  return (
    <UnstyledButton
      className={classes.clockButton}
      aria-label={t('widgets.openClock', { time: timeLabel })}
      onClick={() => openClockTab('alarms')}
    >
      <Box className={classes.dial} aria-hidden>
        {Array.from({ length: 12 }, (_, index) => (
          <Box key={index} className={classes.tick} style={{ rotate: `${index * 30}deg` }} />
        ))}
        <Box
          className={classes.hand}
          data-hour
          style={{ rotate: `${(hours % 12) * 30 + minutes * 0.5}deg` }}
        />
        <Box className={classes.hand} style={{ rotate: `${minutes * 6}deg` }} />
        <Box className={classes.pin} />
      </Box>
      <Text className={classes.clockTime}>{timeLabel}</Text>
    </UnstyledButton>
  );
}

function CalendarWidget() {
  const { t } = useLocales();
  const [today, setToday] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = new Date();
      setToday((current) => (current.toDateString() === now.toDateString() ? current : now));
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const todayIndex = (today.getDay() + 6) % 7;
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(today);
    day.setDate(today.getDate() - todayIndex + index);
    return day;
  });

  return (
    <Stack gap="xs" justify="space-between" h="100%">
      <Group gap={5} wrap="nowrap" className={classes.heading}>
        <Icon icon="solar:calendar-bold" aria-hidden />
        <Text size="xs" truncate>
          {month.format(today)}
        </Text>
      </Group>
      <SimpleGrid cols={7} spacing={3}>
        {days.map((day, index) => (
          <Stack
            key={day.toDateString()}
            gap={4}
            align="center"
            className={classes.day}
            aria-current={index === todayIndex ? 'date' : undefined}
          >
            <Text className={classes.secondary}>{weekday.format(day)}</Text>
            <Text size="sm" fw={700}>
              {day.getDate()}
            </Text>
          </Stack>
        ))}
      </SimpleGrid>
      <Text className={classes.secondary}>{t('widgets.thisWeek')}</Text>
    </Stack>
  );
}

function MusicWidget() {
  const { t } = useLocales();
  const { radio, tune } = useWidgetData();
  const [tuning, setTuning] = useState(false);
  const [failed, setFailed] = useState(false);
  const disabled = tuning || !radio?.canTune;
  const playLabel = t(radio?.station ? 'widgets.radioOff' : 'widgets.radioOn');

  const handleTune = async (action: RadioAction) => {
    setTuning(true);
    setFailed(!(await tune(action)));
    setTuning(false);
  };

  return (
    <Stack gap={6} justify="space-between" h="100%">
      <Group wrap="nowrap" gap={9}>
        <Box className={classes.radioArtwork}>
          <Icon icon="solar:music-notes-bold" aria-hidden />
        </Box>
        <Stack gap={3} miw={0}>
          <Text className={classes.heading}>{t('widgets.vehicleRadio')}</Text>
          <Text fw={700} size="sm" truncate>
            {radio?.station || t(radio?.inVehicle ? 'widgets.radioStopped' : 'widgets.noVehicle')}
          </Text>
        </Stack>
      </Group>
      {failed && radio?.canTune && (
        <Text className={classes.secondary} role="status">
          {t('widgets.radioFailed')}
        </Text>
      )}
      <Group gap="xs" justify="center" wrap="nowrap">
        <ActionIcon
          variant="subtle"
          color="white"
          size="sm"
          disabled={disabled}
          aria-label={t('widgets.previousStation')}
          onClick={() => void handleTune('previous')}
        >
          <Icon icon="solar:skip-previous-bold" aria-hidden />
        </ActionIcon>
        <ActionIcon
          variant="white"
          color="violet"
          size="md"
          radius="xl"
          disabled={disabled}
          aria-label={playLabel}
          onClick={() => void handleTune('toggle')}
        >
          <Icon icon={radio?.station ? 'solar:pause-bold' : 'solar:play-bold'} aria-hidden />
        </ActionIcon>
        <ActionIcon
          variant="subtle"
          color="white"
          size="sm"
          disabled={disabled}
          aria-label={t('widgets.nextStation')}
          onClick={() => void handleTune('next')}
        >
          <Icon icon="solar:skip-next-bold" aria-hidden />
        </ActionIcon>
      </Group>
    </Stack>
  );
}

function WalletWidget() {
  const { t } = useLocales();
  const { balance } = useWidgetData();

  return (
    <Stack gap={4} justify="space-between" h="100%">
      <Group gap={5} wrap="nowrap" className={classes.heading}>
        <Icon icon="solar:wallet-bold" aria-hidden />
        <Text size="xs">{t('widgets.wallet')}</Text>
      </Group>
      <Box className={classes.walletCopy}>
        <Text className={classes.secondary}>{t('widgets.bankBalance')}</Text>
        <Text className={classes.metric} truncate>
          {balance === null ? t('widgets.unavailable') : currency.format(balance)}
        </Text>
      </Box>
    </Stack>
  );
}

function BatteryWidget() {
  const { t } = useLocales();
  const { level, charging } = useBattery();
  const percent = `${level}%`;

  return (
    <Stack gap={4} align="center" justify="center" h="100%">
      <Box
        className={classes.ring}
        data-low={level <= 20 || undefined}
        style={{ background: `conic-gradient(var(--ring-accent) ${percent}, var(--ring-track) 0)` }}
      >
        <Stack align="center" gap={1} className={classes.batteryValue}>
          <Icon
            icon={charging ? 'solar:battery-charge-bold' : 'solar:battery-full-bold'}
            aria-hidden
          />
          <Text size="lg" fw={700}>
            {percent}
          </Text>
        </Stack>
      </Box>
      <Text className={classes.secondary}>
        {t(charging ? 'widgets.charging' : 'settings.battery')}
      </Text>
    </Stack>
  );
}

const CONTENT = {
  weather: WeatherWidget,
  clock: ClockWidget,
  calendar: CalendarWidget,
  music: MusicWidget,
  wallet: WalletWidget,
  battery: BatteryWidget,
};

export function HomeWidget({ id }: { id: WidgetId }) {
  const Content = CONTENT[id];
  return (
    <Paper radius="card" className={classes.card} data-widget={id}>
      <Content />
    </Paper>
  );
}
