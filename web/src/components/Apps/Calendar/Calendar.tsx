import { useEffect, useState } from 'react';
import { Box, Center, Group, SimpleGrid, Stack, Text, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { settings as phoneSettings } from '../../../publicConfig';
import { usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';
import { phoneLength as u } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PillButton } from '../../PillButton/PillButton';
import { usePublicEvents } from '../Events';
import EventEditor from './EventEditor';
import { dateKey, occurs, readEntries, start, useCalendarKey, type Entry } from './events';
import styles from './Calendar.module.css';

export default function Calendar() {
  const storage = useCalendarKey();
  return <Agenda key={storage} storage={storage} />;
}

function Agenda({ storage }: { storage: string }) {
  const { t } = useLocales();
  const { timeFormat, phoneLang: language } = usePhoneUiConfigStore();
  const phoneLang = /^[a-z]{2,3}(-[a-z]{2})?$/i.test(language) ? language : 'en';
  const [now, setNow] = useState(() => new Date());
  const [selected, pick] = useState(now);
  const [list, toggle] = useState(false);
  const [editor, edit] = useState<Entry | null | undefined>();
  const [entries, setEntries] = useState(() => {
    try {
      return readEntries(storage);
    } catch {
      return null;
    }
  });
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  const today = dateKey(now),
    date = dateKey(selected);
  const year = selected.getFullYear(),
    month = selected.getMonth();
  const first = new Date(year, month, 1).getDay(),
    length = new Date(year, month + 1, 0).getDate();
  const format = (d: Date, options: Intl.DateTimeFormatOptions) =>
    d.toLocaleDateString(phoneLang, options);
  const days = Array.from({ length }, (_, i) => new Date(year, month, i + 1));
  const { rows: publicRows } = usePublicEvents(phoneSettings.showEvents);
  const shared: Entry[] = publicRows
    .filter((row) => row.starts >= Date.now() / 1000)
    .map((row) => {
      const date = new Date(row.starts * 1000);
      return {
        id: 'public-' + row.id,
        title: row.title,
        date: dateKey(date),
        time: date.toTimeString().slice(0, 5),
        allDay: false,
        color: phoneSettings.calendar.Colors.sky,
        repeat: 'never',
        reminder: -1,
        note: t('apps.events'),
      };
    });
  const events = [...(entries ?? []), ...shared].sort((a, b) =>
    (a.allDay ? '' : a.time).localeCompare(b.allDay ? '' : b.time)
  );
  const groups = days.map((day) => {
    const key = dateKey(day);
    return { day, key, rows: events.filter((e) => occurs(e, key)) };
  });
  const upcoming = groups
    .filter((g) => g.key >= today)
    .map((g) => ({ ...g, rows: g.rows.filter((e) => e.allDay || start(e, g.key) >= now) }))
    .filter((g) => g.rows.length);
  const next = upcoming.flatMap((g) =>
    g.rows.filter((e) => !e.allDay).map((e) => ({ day: g.day, event: e }))
  )[0];
  function move(step: number) {
    pick(new Date(year, month + step, 1));
  }
  function save(entry: Entry, remove: boolean) {
    if (!entries) return false;
    const updated = entries.filter((e) => e.id !== entry.id);
    if (!remove && updated.length >= phoneSettings.calendar.MaxEntries) return false;
    if (!remove) updated.push(entry);
    try {
      localStorage.setItem(storage, JSON.stringify(updated));
    } catch {
      return false;
    }
    setEntries(updated);
    if (!remove) {
      pick(start(entry, entry.date));
      toggle(false);
    }
    notifyAction('calendar', t('apps.calendar'), t(remove ? 'calendar.deleted' : 'calendar.saved'));
    return true;
  }
  const time = (event: Entry, key: string) =>
    event.allDay
      ? t('calendar.allDay')
      : start(event, key).toLocaleTimeString(phoneLang, {
          hour: 'numeric',
          minute: '2-digit',
          hour12: timeFormat === '12',
        });
  return (
    <PhoneAppPage
      className={styles.page}
      classNames={{ content: styles.content }}
      inlinePadding={0}
      bottomInset={0}
      footer={
        <PillButton
          className={styles.add}
          icon="solar:add-circle-linear"
          aria-label={t('calendar.new')}
          onClick={() => edit(null)}
        />
      }
    >
      <Group wrap="nowrap" justify="space-between" className={styles.header}>
        <UnstyledButton
          aria-label={t('calendar.today')}
          onClick={() => {
            pick(new Date());
            toggle(false);
          }}
          className={styles.title}
        >
          {format(selected, { month: 'long' })}{' '}
          <Text span inherit opacity={0.4}>
            {year}
          </Text>
        </UnstyledButton>
        <Group wrap="nowrap" gap={u(6)}>
          <PillButton
            icon="solar:alt-arrow-left-linear"
            aria-label={t('calendar.previous')}
            onClick={() => move(-1)}
          />
          <PillButton
            icon="solar:alt-arrow-right-linear"
            aria-label={t('calendar.next')}
            onClick={() => move(1)}
          />
          <PillButton
            accent={list}
            icon={list ? 'solar:calendar-linear' : 'solar:list-linear'}
            aria-label={t(list ? 'calendar.month' : 'calendar.upcoming')}
            onClick={() => toggle(!list)}
          />
        </Group>
      </Group>
      {!list && (
        <SimpleGrid key={year + '-' + month} cols={7} spacing={0} className={styles.grid}>
          {Array.from({ length: 7 }, (_, i) => (
            <Text
              key={i}
              ta="center"
              opacity={i === 0 || i === 6 ? 0.38 : 0.7}
              fz={u(13)}
              mb={u(8)}
            >
              {format(new Date(2024, 0, 7 + i), { weekday: 'narrow' })}
            </Text>
          ))}
          {Array.from({ length: first }, (_, i) => (
            <Box className={styles.cell} key={'blank' + i} />
          ))}
          {groups.map(({ day, key, rows }) => (
            <UnstyledButton
              key={key}
              className={styles.cell}
              aria-label={format(day, { dateStyle: 'full' })}
              aria-pressed={key === date}
              aria-current={key === today ? 'date' : undefined}
              onClick={() => pick(day)}
            >
              <Center className={styles.num}>{day.getDate()}</Center>
              <Group gap={u(3)}>
                {[...new Set(rows.map((e) => e.color))].slice(0, 3).map((color) => (
                  <Box key={color} bg={color} className={styles.dot} />
                ))}
              </Group>
            </UnstyledButton>
          ))}
        </SimpleGrid>
      )}
      <Stack gap={u(18)} className={styles.panel}>
        {list && (
          <Text fw={600} fz={u(21)}>
            {t('calendar.upcoming')}
          </Text>
        )}
        {!entries ? (
          <Text>{t('calendar.failed')}</Text>
        ) : list && !upcoming.length ? (
          <Text ta="center" opacity={0.6}>
            {t('calendar.none')}
          </Text>
        ) : (
          (list ? upcoming : [groups[selected.getDate() - 1]]).map(({ day, key, rows }) => (
            <Stack key={key} gap={u(14)}>
              <Group gap={u(12)}>
                <Text fz={u(38)} lh={1} c={key === today ? 'var(--pill-accent)' : undefined}>
                  {day.getDate()}
                </Text>
                <Stack gap={0} flex={1}>
                  <Text fw={500} fz={u(16)}>
                    {format(day, { weekday: 'long' })}
                  </Text>
                  <Text fz={u(13)} opacity={0.6}>
                    {key === today
                      ? t('calendar.today')
                      : format(day, { month: 'long', year: 'numeric' })}
                  </Text>
                </Stack>
                <Center className={styles.count}>{rows.length}</Center>
              </Group>
              {!list && key === today && next && (
                <UnstyledButton className={styles.next} onClick={() => pick(next.day)}>
                  <Group wrap="nowrap" gap={u(8)}>
                    <Box className={styles.dot} bg={next.event.color} />
                    <Text fz={u(12)} opacity={0.6}>
                      {t('calendar.nextUp')}
                    </Text>
                    <Text flex={1} truncate fz={u(14)}>
                      {next.event.title}
                    </Text>
                    <Text fz={u(12)}>
                      {format(next.day, { month: 'short', day: 'numeric' })} ·{' '}
                      {time(next.event, dateKey(next.day))}
                    </Text>
                  </Group>
                </UnstyledButton>
              )}
              {!rows.length && (
                <Stack align="center" mt={u(52)}>
                  <Text opacity={0.55} fz={u(16)}>
                    {t('calendar.empty')}
                  </Text>
                  <PillButton accent icon="solar:add-circle-linear" onClick={() => edit(null)}>
                    {t('calendar.new')}
                  </PillButton>
                </Stack>
              )}
              {rows.map((e) => (
                <UnstyledButton
                  data-fade-up
                  key={e.id}
                  disabled={shared.includes(e)}
                  onClick={() => edit(e)}
                  opacity={!e.allDay && start(e, key) < now ? 0.56 : 1}
                >
                  <Group wrap="nowrap" align="flex-start" gap={u(12)}>
                    <Text w={u(77)} fz={u(14)} ta="right">
                      {time(e, key)}
                    </Text>
                    <Box bg={e.color} className={styles.node} />
                    <Stack gap={u(3)} flex={1} miw={0}>
                      <Text fw={600} fz={u(16)} truncate>
                        {e.title}
                      </Text>
                      {e.note && (
                        <Text fz={u(14)} opacity={0.65} lineClamp={2}>
                          {e.note}
                        </Text>
                      )}
                      {e.repeat !== 'never' && (
                        <Text c={e.color} fz={u(12)}>
                          {t('calendar.' + e.repeat)}
                        </Text>
                      )}
                    </Stack>
                  </Group>
                </UnstyledButton>
              ))}
            </Stack>
          ))
        )}
      </Stack>
      {editor !== undefined && (
        <EventEditor
          entry={editor ?? undefined}
          date={date}
          onClose={() => edit(undefined)}
          onSave={save}
        />
      )}
    </PhoneAppPage>
  );
}
