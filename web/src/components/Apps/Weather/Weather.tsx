import { useEffect } from 'react';
import { Icon } from '@iconify/react';
import { Box, Center, Group, Paper, Progress, SimpleGrid, Stack, Text } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { settings as phoneSettings } from '../../../publicConfig';
import { setStatusBarOverride } from '../../../stores/statusBar';
import { phoneLength as u } from '../../../theme/theme';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { night, useForecast, weatherCondition } from '../../Widgets/weather';
import { useWeather } from '../../Widgets/WidgetData';
import classes from './Weather.module.css';

function scrollHours(viewport: HTMLDivElement | null) {
  if (!viewport) return;
  function wheel(e: WheelEvent) {
    if (!viewport || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const start = viewport.scrollLeft;
    viewport.scrollLeft += e.deltaY;
    if (start !== viewport.scrollLeft) e.preventDefault();
  }
  viewport.addEventListener('wheel', wheel, { passive: false });
  return () => viewport.removeEventListener('wheel', wheel);
}

export default function Weather() {
  const { t } = useLocales();
  const world = useWeather();
  const weather = world?.weather;
  const forecast = useForecast(weather);
  useEffect(() => {
    setStatusBarOverride('light');
    return () => setStatusBarOverride(null);
  }, []);
  if (!weather || !forecast)
    return (
      <PhoneAppPage background="#315883">
        <Center h={u(640)} c="white">
          {t(world ? 'widgets.unavailable' : 'weather.loading')}
        </Center>
      </PhoneAppPage>
    );
  const { hour, profile, imperial, temp, clock, degrees, unit, setUnit } = forecast;
  const { high, low, humidity, visibility } = profile;
  const uv = Math.round(profile.uv * Math.max(0, Math.sin(((hour - 6) * Math.PI) / 13)));
  const current = weatherCondition(weather.condition);
  const icon = (h: number) => {
    const condition = forecast.conditionAt(h);
    return night(h) && condition === 'clear' ? 'solar:moon-bold' : weatherCondition(condition).icon;
  };
  const next = weatherCondition(weather.nextCondition);
  const rain = Math.round(Math.max(0, Math.min(1, weather.rain ?? 0)) * 100);
  const wind = weather.wind ?? 0;
  const { Sunrise, Sunset } = phoneSettings.weather;
  const sunTime = (time: { hour: number; minute: number }) =>
    clock(time.hour).replace(':00', ':' + String(time.minute).padStart(2, '0'));
  const nextNote =
    weather.nextInMinutes !== undefined
      ? t('weather.inMinutes', { count: weather.nextInMinutes })
      : weather.nextCondition === weather.condition
        ? t('weather.stable')
        : weather.progress && weather.progress > 0 && weather.progress < 1
          ? t('weather.transition', { percent: Math.round(weather.progress * 100) })
          : undefined;
  const cards = [
    {
      id: 'feels',
      icon: 'solar:temperature-bold',
      value: temp(degrees(hour) - wind / 12) + '°',
      bar: (degrees(hour) + 10) * 2,
    },
    {
      id: 'uv',
      icon: 'solar:sun-bold',
      value: uv,
      bar: (uv * 100) / 11,
      note: t(uv < 3 ? 'weather.low' : uv < 6 ? 'weather.medium' : 'weather.high'),
    },
    {
      id: 'wind',
      icon: 'solar:wind-bold',
      value: Math.round(wind * (imperial ? 0.621371 : 1)) + (imperial ? ' mph' : ' km/h'),
      bar: Math.min(100, wind),
      live: true,
    },
    {
      id: night(hour) ? 'sunrise' : 'sunset',
      icon: 'solar:sun-bold',
      value: sunTime(night(hour) ? Sunrise : Sunset),
      sun: true,
    },
    { id: 'rain', icon: 'solar:cloud-rain-bold', value: rain + '%', bar: rain, live: true },
    { id: 'humidity', icon: 'solar:waterdrops-bold', value: humidity + '%', bar: humidity },
    {
      id: 'visibility',
      icon: 'solar:eye-bold',
      value: Math.round(visibility * (imperial ? 0.621371 : 1)) + (imperial ? ' mi' : ' km'),
      bar: (visibility * 100) / 30,
    },
    {
      id: 'next',
      icon: 'solar:clock-circle-bold',
      value: t(next.label),
      note: nextNote,
      live: true,
    },
  ];
  return (
    <PhoneAppPage
      className={classes.sky}
      data-condition={weather.condition}
      data-scene={night(hour) ? 'night' : hour === 18 || hour === 6 ? 'dusk' : 'day'}
      inlinePadding={u(16)}
      bottomInset={u(48)}
    >
      <Stack gap={u(12)}>
        <Stack align="center" gap={u(3)} className={classes.hero}>
          <Group gap={u(4)} className={classes.label}>
            <Icon icon="solar:map-point-bold" />
            {weather.region || t('weather.location')}
          </Group>
          <Text fz={u(32)} fw={500} lh={1.1}>
            {weather.zone || t('apps.weather')}
          </Text>
          <Text className={classes.temp}>{temp(degrees(hour))}</Text>
          <Group gap={u(8)} fz={u(20)}>
            <Icon icon={icon(hour)} />
            {t(current.label)}
          </Group>
          <Text fz={u(17)}>{t('weather.range', { high: temp(high), low: temp(low) })}</Text>
        </Stack>
        <Paper radius="card" className={classes.card}>
          <Group className={classes.label} gap={u(6)}>
            <Icon icon="solar:clock-circle-bold" />
            {t('weather.hourly')}
          </Group>
          <Text className={classes.summary}>{t('weather.estimate')}</Text>
          <PhoneScrollArea
            scrollbars="x"
            viewportRef={scrollHours}
            viewportProps={{
              tabIndex: 0,

              onPointerDown: (e) => {
                if (e.pointerType === 'mouse') e.currentTarget.setPointerCapture(e.pointerId);
              },
              onPointerMove: (e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId) && e.pointerType === 'mouse')
                  e.currentTarget.scrollLeft -= e.movementX;
              },
            }}
          >
            <Group wrap="nowrap" gap={0} w="max-content" className={classes.hours}>
              {Array.from({ length: 24 }, (_, i) => {
                const h = (hour + i) % 24;
                return (
                  <Stack key={h} align="center" gap={u(8)} w={u(61)}>
                    <Text fz={u(13)}>{i ? clock(h) : t('weather.now')}</Text>
                    <Icon icon={icon(h)} />
                    <Text fz={u(18)} fw={500}>
                      {temp(degrees(h))}°
                    </Text>
                  </Stack>
                );
              })}
            </Group>
          </PhoneScrollArea>
        </Paper>
        <SimpleGrid cols={2} spacing={u(12)}>
          {cards.map((card) => (
            <Paper key={card.id} data-detail radius="card" className={classes.card}>
              <Group wrap="nowrap" className={classes.label} gap={u(6)}>
                <Icon icon={card.icon} />
                {t('weather.' + card.id)}
              </Group>
              <Text fz={u(card.id === 'next' ? 21 : 32)} lh={1.12} fw={500}>
                {card.value}
              </Text>
              {card.sun ? (
                <Box className={classes.arc} />
              ) : card.bar !== undefined ? (
                <Progress
                  value={card.bar}
                  size={u(6)}
                  color={card.id === 'uv' ? 'yellow' : '#b1e5ff'}
                  bg="#ffffff30"
                />
              ) : (
                <Icon icon={next.icon} fontSize="2em" />
              )}
              <Text fz={u(14)}>
                {card.note ?? t(card.live ? 'weather.live' : 'weather.estimated')}
              </Text>
            </Paper>
          ))}
        </SimpleGrid>
        <Center mt={u(10)}>
          <OffsetSegmentedControl
            w={u(160)}
            aria-label={t('weather.units')}
            data={['°C', '°F']}
            value={unit}
            onChange={setUnit}
          />
        </Center>
      </Stack>
    </PhoneAppPage>
  );
}
