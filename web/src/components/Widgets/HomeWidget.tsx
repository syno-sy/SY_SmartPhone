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
import { night, useForecast, weatherCondition } from './weather';
import type { WidgetId } from './widgetCatalog';
import { useWidgetData, type RadioAction } from './WidgetData';
import classes from './HomeWidget.module.css';

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const month = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const currency = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' });

function skyIcon(condition: string | undefined, hour: number) {
  switch (condition) {
    case 'clear':
      return night(hour) ? 'fluent-emoji:crescent-moon' : 'fluent-emoji:sun';
    case 'clouds':
      return night(hour) ? 'fluent-emoji:cloud' : 'fluent-emoji:sun-behind-cloud';
    case 'rain':
      return 'fluent-emoji:cloud-with-rain';
    case 'storm':
      return 'fluent-emoji:cloud-with-lightning-and-rain';
    case 'snow':
      return 'fluent-emoji:cloud-with-snow';
    default:
      return 'fluent-emoji:cloud';
  }
}
function WeatherWidget() {
  const { t } = useLocales();
  const { weather } = useWidgetData();
  const forecast = useForecast(weather);
  const condition = weatherCondition(weather?.condition);

  return (
    <UnstyledButton
      w="100%"
      h="100%"
      aria-label={t('apps.weather')}
      onClick={() =>
        window.dispatchEvent(new CustomEvent('syphone:open-app', { detail: { appId: 'weather' } }))
      }
    >
      <Stack
        className={classes.weatherCopy}
        gap={0}
        justify="space-between"
        data-night={(forecast && night(forecast.hour)) || undefined}
      >
        <Group gap="0.45em" wrap="nowrap">
          <Icon icon="solar:map-point-bold" aria-hidden />
          <Text inherit truncate>
            {weather?.zone || t('settings.weather')}
          </Text>
        </Group>
        {forecast && (
          <Group gap={0} align="flex-start" className={classes.temperature}>
            {forecast.temp(forecast.degrees(forecast.hour))}
            <Text span fz="0.55em" lh={1.25}>
              {forecast.unit}
            </Text>
          </Group>
        )}
        <Text inherit truncate maw="68%">
          {t(condition.label)}
        </Text>
        <Icon
          icon={skyIcon(weather?.condition, forecast?.hour ?? 12)}
          className={classes.weatherIcon}
          aria-hidden
        />
        {forecast && (
          <>
            <Text fz=".89em" lh={1.15}>
              {t('weather.range', {
                high: forecast.temp(forecast.profile.high),
                low: forecast.temp(forecast.profile.low),
              })}
            </Text>
            <SimpleGrid
              cols={4}
              spacing={0}
              className={classes.forecast}
              title={t('weather.estimate')}
            >
              {[0, 1, 2, 3].map((i) => {
                const h = (i ? Math.floor(forecast.hour / 3) * 3 + i * 3 : forecast.hour) % 24;
                return (
                  <Stack align="center" gap={0} key={h}>
                    <Text fz=".8em" lh={1.1}>
                      {i ? forecast.clock(h) : t('weather.now')}
                    </Text>
                    <Icon icon={skyIcon(weather?.condition, h)} aria-hidden />
                    <Text fz=".9em" lh={1.1}>
                      {forecast.temp(forecast.degrees(h))}°
                    </Text>
                  </Stack>
                );
              })}
            </SimpleGrid>
          </>
        )}
      </Stack>
    </UnstyledButton>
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
    <UnstyledButton
      w="100%"
      h="100%"
      aria-label={t('apps.calendar')}
      onClick={() =>
        window.dispatchEvent(new CustomEvent('syphone:open-app', { detail: { appId: 'calendar' } }))
      }
    >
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
    </UnstyledButton>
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
        data-low={!charging && level <= 20 || undefined}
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
