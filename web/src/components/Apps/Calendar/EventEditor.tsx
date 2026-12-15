import { useState } from 'react';
import { Icon } from '@iconify/react';
import {
  Button,
  ColorSwatch,
  Group,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { settings as phoneSettings } from '../../../publicConfig';
import { phoneLength as u } from '../../../theme/theme';
import { fetchNui } from '../../../utils/fetchNui';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneDrawer } from '../../PhoneDrawer/PhoneDrawer';
import { PillSwitch } from '../../Switch/PillSwitch';
import type { Entry } from './events';
import styles from './Calendar.module.css';

const colors = Object.values(phoneSettings.calendar.Colors);
type Props = {
  entry?: Entry;
  date: string;
  onClose: () => void;
  onSave: (entry: Entry, remove: boolean) => boolean;
};
export default function EventEditor({ entry, date, onClose, onSave }: Props) {
  const { t } = useLocales();
  const { openConfirmModal } = usePhoneModal();
  const [draft, set] = useState<Entry>(
    () =>
      entry ?? {
        id: String(Date.now()),
        title: '',
        date,
        time: '09:00',
        allDay: false,
        color: colors[0],
        repeat: 'never',
        reminder: -1,
        note: '',
      }
  );
  const [error, setError] = useState<'failed' | 'blocked' | null>(null);
  const [opened, show] = useState(true);
  const close = () => show(false);
  async function submit(remove = false) {
    const entry = { ...draft, title: draft.title.trim(), note: draft.note.trim() };
    // Config.Calendar.EnableBlackWord: the server's word filter checks the text first.
    if (!remove) {
      const check = await fetchNui<{ blocked: boolean }>(
        'calendar:checkText',
        { text: entry.title + ' ' + entry.note },
        { blocked: false }
      ).catch(() => ({ blocked: false }));
      if (check?.blocked) return setError('blocked');
    }
    if (onSave(entry, remove)) close();
    else setError('failed');
  }
  async function erase() {
    if (
      await openConfirmModal({
        title: t('common.deleteItem', { name: entry?.title ?? '' }),
        description: t('calendar.confirm'),
        confirmLabel: t('common.delete'),
      })
    )
      void submit(true);
  }
  const choices = (keys: string[]) =>
    keys.map((value) => ({ value, label: t('calendar.' + value) }));
  return (
    <PhoneDrawer
      opened={opened}
      onClose={close}
      onExitTransitionEnd={onClose}
      title={t(entry ? 'calendar.edit' : 'calendar.new')}
      height={u(806)}
    >
      <Stack gap={u(14)} className={styles.editor}>
        {entry && entry.repeat !== 'never' && <Text size="xs">{t('calendar.series')}</Text>}
        <TextInput
          label={t('calendar.title')}
          maxLength={phoneSettings.calendar.MaxTitleLength}
          value={draft.title}
          onChange={(e) => set({ ...draft, title: e.currentTarget.value })}
        />
        <Group grow wrap="nowrap">
          <TextInput
            type="date"
            label={t('calendar.date')}
            value={draft.date}
            onChange={(e) => set({ ...draft, date: e.currentTarget.value })}
          />
          {!draft.allDay && (
            <TextInput
              type="time"
              label={t('calendar.time')}
              value={draft.time}
              onChange={(e) => set({ ...draft, time: e.currentTarget.value })}
            />
          )}
        </Group>
        <Group justify="space-between">
          <Text>{t('calendar.allDay')}</Text>
          <PillSwitch
            aria-label={t('calendar.allDay')}
            checked={draft.allDay}
            onChange={(e) => set({ ...draft, allDay: e.currentTarget.checked })}
          />
        </Group>
        <Group justify="space-between" gap={u(4)}>
          {colors.map((color, i) => (
            <UnstyledButton
              key={color}
              aria-label={t('calendar.color') + ' ' + (i + 1)}
              aria-pressed={draft.color === color}
              onClick={() => set({ ...draft, color })}
            >
              <ColorSwatch color={color} size={u(32)}>
                {draft.color === color && <Icon icon="solar:check-read-linear" />}
              </ColorSwatch>
            </UnstyledButton>
          ))}
        </Group>
        <Stack gap={u(5)}>
          <Text>{t('calendar.repeat')}</Text>
          <OffsetSegmentedControl
            aria-label={t('calendar.repeat')}
            data={choices(['never', 'daily', 'weekly', 'monthly'])}
            value={draft.repeat}
            onChange={(repeat) => set({ ...draft, repeat })}
          />
        </Stack>
        <Stack gap={u(5)}>
          <Text>{t('calendar.reminder')}</Text>
          <Select
            allowDeselect={false}
            comboboxProps={{ withinPortal: false }}
            aria-label={t('calendar.reminder')}
            data={[-1, ...Array.from(phoneSettings.calendar.ReminderChoices)].map((n) => ({
              value: String(n),
              label:
                n < 0
                  ? t('calendar.never')
                  : n === 0
                    ? t('calendar.at')
                    : t('calendar.minutes', { count: n }),
            }))}
            value={String(draft.reminder)}
            onChange={(value) => set({ ...draft, reminder: Number(value) })}
          />
        </Stack>
        <Textarea
          label={t('calendar.note')}
          maxLength={phoneSettings.calendar.MaxNoteLength}
          value={draft.note}
          onChange={(e) => set({ ...draft, note: e.currentTarget.value })}
        />
        {error && (
          <Text c="red" role="alert">
            {t(error === 'blocked' ? 'calendar.blocked' : 'calendar.failed')}
          </Text>
        )}
        <Group grow>
          {entry && (
            <Button radius="xl" variant="light" color="red" onClick={erase}>
              {t('common.delete')}
            </Button>
          )}
          <Button
            radius="xl"
            color="#ff6b5b"
            autoContrast
            disabled={!draft.title.trim() || !draft.date || (!draft.allDay && !draft.time)}
            onClick={() => void submit()}
          >
            {t('common.save')}
          </Button>
        </Group>
      </Stack>
    </PhoneDrawer>
  );
}
