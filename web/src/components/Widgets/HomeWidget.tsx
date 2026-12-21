import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Box, Group, SimpleGrid, Stack, Text, UnstyledButton } from '@mantine/core';
import { usePhoneTime } from '../../hooks/usePhoneTime';
import { useLocales } from '../../providers/LocaleProvider';
import { useBattery } from '../../stores/battery';
import { openClockTab } from '../../stores/clock';
import { musicControls, playbackPosition, useNowPlaying } from '../../stores/nowPlaying';
import { usePhoneUiConfigStore } from '../../stores/phoneUiConfig';
import { useBank } from '../Apps/Banking/bank';
import { FlowChart, GREEN, RED, signed, week } from '../Apps/Banking/parts';
import { dateKey, occurs, readEntries, start, useCalendarKey } from '../Apps/Calendar/events';
import { formatMoney } from '../Apps/Message/attachments';
import { Glass } from '../Glass/Glass';
import { PhoneNumber } from '../PhoneNumber';
import { night, useForecast, weatherCondition } from './weather';
import type { WidgetId } from './widgetCatalog';
import { useWidgetData } from './WidgetData';
import classes from './HomeWidget.module.css';

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
const monthName = new Intl.DateTimeFormat(undefined, { month: 'long' });
const dayLetter = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' });
const openApp = (appId: string) =>
  window.dispatchEvent(new CustomEvent('syphone:open-app', { detail: { appId } }));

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
      className={classes.weather}
      aria-label={t('apps.weather')}
      onClick={() => openApp('weather')}
    >
      <Group justify="space-between" align="flex-start" wrap="nowrap" gap="4cqw">
        <Stack gap={0} miw={0}>
          <Group gap="0.3em" wrap="nowrap" className={classes.place}>
            <Text inherit truncate>
              {weather?.zone || t('settings.weather')}
            </Text>
            <Icon icon="solar:map-arrow-up-bold" aria-hidden />
          </Group>
          {forecast && (
            <span className={classes.temperature}>
              {forecast.temp(forecast.degrees(forecast.hour))}°
            </span>
          )}
        </Stack>
        <Stack gap={0} align="flex-end" miw={0} className={classes.sky}>
          <Icon icon={skyIcon(weather?.condition, forecast?.hour ?? 12)} aria-hidden />
          <Text inherit truncate maw="100%">
            {t(condition.label)}
          </Text>
          {forecast && (
            <Text inherit>
              {t('weather.range', {
                high: forecast.temp(forecast.profile.high),
                low: forecast.temp(forecast.profile.low),
              })}
            </Text>
          )}
        </Stack>
      </Group>
      {forecast && (
        <SimpleGrid cols={6} spacing={0} className={classes.forecast} title={t('weather.estimate')}>
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const h = (i ? Math.floor(forecast.hour / 3) * 3 + i * 3 : forecast.hour) % 24;
            return (
              <Stack align="center" gap="1cqh" key={h}>
                <span>{i ? forecast.clock(h) : t('weather.now')}</span>
                <Icon icon={skyIcon(forecast.conditionAt(h), h)} aria-hidden />
                <span>{forecast.temp(forecast.degrees(h))}°</span>
              </Stack>
            );
          })}
        </SimpleGrid>
      )}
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
        <span className={classes.ticks} />
        {Array.from({ length: 12 }, (_, index) => {
          const angle = ((index + 1) * Math.PI) / 6;
          return (
            <span
              key={index}
              className={classes.numeral}
              style={{
                left: `${50 + 39 * Math.sin(angle)}%`,
                top: `${50 - 39 * Math.cos(angle)}%`,
              }}
            >
              {index + 1}
            </span>
          );
        })}
        <Box
          className={classes.hand}
          data-hour
          style={{ rotate: `${(hours % 12) * 30 + minutes * 0.5}deg` }}
        />
        <Box className={classes.hand} style={{ rotate: `${minutes * 6}deg` }} />
        <Box className={classes.pin} />
      </Box>
    </UnstyledButton>
  );
}

function CalendarWidget() {
  const { t } = useLocales();
  const { phoneLang, timeFormat } = usePhoneUiConfigStore();
  const key = useCalendarKey();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const day = dateKey(now);
  let entries: ReturnType<typeof readEntries> = [];
  try {
    entries = readEntries(key);
  } catch {
    // A broken calendar shows as no events; the Calendar app reports it.
  }
  // This week, Monday first, with a dot on days that have something on.
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(now);
    date.setDate(now.getDate() - ((now.getDay() + 6) % 7) + i);
    const key = dateKey(date);
    return { date, key, busy: entries.some((e) => occurs(e, key)) };
  });
  const upcoming = entries
    .filter((e) => occurs(e, day) && (e.allDay || start(e, day) >= now))
    .sort((a, b) => (a.allDay ? '' : a.time).localeCompare(b.allDay ? '' : b.time));
  const next = upcoming.slice(0, 2);

  return (
    <UnstyledButton
      className={classes.calendar}
      aria-label={t('apps.calendar')}
      onClick={() => openApp('calendar')}
    >
      <div className={classes.calendarTop}>
        <div className={classes.today}>
          <span className={classes.weekday}>{weekday.format(now)}</span>
          <span className={classes.date}>{now.getDate()}</span>
          <span className={classes.month}>{monthName.format(now)}</span>
        </div>
        <Stack gap={5} className={classes.events}>
          {next.length ? (
            <>
              {next.map((e) => (
                <Box key={e.id} className={classes.event} style={{ '--event': e.color }}>
                  <Text inherit fw={650} truncate>
                    {e.title}
                  </Text>
                  <Text inherit className={classes.secondary} truncate>
                    {e.allDay
                      ? t('calendar.allDay')
                      : start(e, day).toLocaleTimeString(phoneLang, {
                          hour: 'numeric',
                          minute: '2-digit',
                          hour12: timeFormat === '12',
                        })}
                  </Text>
                </Box>
              ))}
              {upcoming.length > 2 && (
                <Text inherit className={classes.secondary}>
                  {t('widgets.moreEvents', { count: upcoming.length - 2 })}
                </Text>
              )}
            </>
          ) : (
            <Box className={classes.empty}>
              <Icon icon="solar:calendar-mark-bold" aria-hidden />
              <Text inherit className={classes.secondary}>
                {t('widgets.noEvents')}
              </Text>
            </Box>
          )}
        </Stack>
      </div>
      <SimpleGrid cols={7} spacing={0} className={classes.week}>
        {week.map((d) => (
          <Stack key={d.key} gap={2} align="center">
            <span>{dayLetter.format(d.date)}</span>
            <span className={classes.weekDay} aria-current={d.key === day ? 'date' : undefined}>
              {d.date.getDate()}
            </span>
            <span className={classes.dot} data-on={d.busy || undefined} />
          </Stack>
        ))}
      </SimpleGrid>
    </UnstyledButton>
  );
}
const minutes = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** Now Playing from the Music app (stores/nowPlaying). */
function MusicWidget() {
  const { t } = useLocales();
  const playing = useNowPlaying();
  const controls = musicControls();
  const { track } = playing;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!playing.playing) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [playing.playing]);

  const position = playbackPosition(playing, Math.max(now, playing.at));
  const duration = track?.duration ?? 0;

  return (
    <Stack gap={0} justify="space-between" h="100%">
      <UnstyledButton
        className={classes.nowPlaying}
        aria-label={t('widgets.music')}
        onClick={() => openApp('music')}
      >
        <Box className={classes.artwork}>
          {track?.artwork ? (
            <img src={track.artwork} alt="" />
          ) : (
            <Icon icon="solar:music-note-2-bold" aria-hidden />
          )}
        </Box>
        <Stack gap={2} miw={0}>
          <Text fw={650} className={classes.title} truncate>
            {track?.title ?? t('widgets.notPlaying')}
          </Text>
          <Text className={classes.secondary} truncate>
            {track?.artist ?? t('widgets.openMusic')}
          </Text>
        </Stack>
      </UnstyledButton>
      <Box className={classes.progress}>
        <span className={classes.progressTrack}>
          <span style={{ width: `${duration ? (position / duration) * 100 : 0}%` }} />
        </span>
        <Group justify="space-between" className={classes.times}>
          <span>{minutes(position)}</span>
          <span>-{minutes(Math.max(0, duration - position))}</span>
        </Group>
      </Box>
      <Group gap="lg" justify="center" wrap="nowrap" className={classes.controls}>
        <ActionIcon
          variant="transparent"
          color="white"
          disabled={!track || !controls}
          aria-label={t('widgets.previousTrack')}
          onClick={() => controls?.previous()}
        >
          <Icon icon="solar:skip-previous-bold" aria-hidden />
        </ActionIcon>
        <ActionIcon
          variant="transparent"
          color="white"
          size="lg"
          disabled={!track || !controls}
          aria-label={t(playing.playing ? 'widgets.pause' : 'widgets.play')}
          onClick={() => controls?.toggle()}
        >
          <Icon icon={playing.playing ? 'solar:pause-bold' : 'solar:play-bold'} aria-hidden />
        </ActionIcon>
        <ActionIcon
          variant="transparent"
          color="white"
          disabled={!track || !controls}
          aria-label={t('widgets.nextTrack')}
          onClick={() => controls?.next()}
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
  const { history } = useBank();
  const recent = history.slice(0, 3);
  const days = week(history);

  return (
    <UnstyledButton
      className={classes.wallet}
      aria-label={t('widgets.wallet')}
      onClick={() => openApp('banking')}
    >
      <Stack gap={0} justify="space-between" className={classes.walletBalance}>
        <Group gap={6} wrap="nowrap" className={classes.heading}>
          <Icon icon="solar:wallet-bold" aria-hidden />
          <Text inherit>{t('widgets.wallet')}</Text>
        </Group>
        <FlowChart days={days} compact />
        <Box miw={0}>
          <Text className={classes.secondary}>{t('widgets.bankBalance')}</Text>
          <Text className={classes.metric} truncate>
            {balance === null ? t('widgets.unavailable') : formatMoney(balance)}
          </Text>
        </Box>
      </Stack>
      <Stack gap={5} justify="center" className={classes.recent}>
        <Text className={classes.secondary}>{t('widgets.recent')}</Text>
        {recent.length ? (
          recent.map((item) => (
            <Group key={item.id} gap={6} wrap="nowrap" className={classes.payment}>
              <Text inherit truncate flex={1}>
                <PhoneNumber value={item.name} />
              </Text>
              <Text inherit fw={650} c={item.amount < 0 ? RED : GREEN}>
                {signed(item.amount)}
              </Text>
            </Group>
          ))
        ) : (
          <Text className={classes.secondary}>{t('widgets.noPayments')}</Text>
        )}
      </Stack>
    </UnstyledButton>
  );
}

function BatteryWidget() {
  const { t } = useLocales();
  const { level, charging } = useBattery();
  const percent = `${level}%`;

  return (
    <Stack gap={6} align="center" justify="center" h="100%" aria-label={t('settings.battery')}>
      <Box
        className={classes.ring}
        data-low={(!charging && level <= 20) || undefined}
        style={{ '--level': percent }}
      >
        <span className={classes.ringHole}>
          <Icon icon="solar:smartphone-2-bold" aria-hidden />
          {charging && <Icon icon="solar:bolt-bold" className={classes.bolt} aria-hidden />}
        </span>
      </Box>
      <Text className={classes.batteryValue}>{percent}</Text>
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
    <Glass variant="clear" className={classes.card} data-widget={id}>
      <Content />
    </Glass>
  );
}
