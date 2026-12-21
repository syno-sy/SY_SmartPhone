import { Icon } from '@iconify/react';
import { Box, Flex, Group, Stack, Text, ThemeIcon } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { PhoneNumber } from '../../PhoneNumber';
import { formatMoney } from '../Message/attachments';
import { clock, dayLabel } from '../Phone/phoneFormat';
import type { NamedTransaction } from './bank';

/** The app's accent, and the colour of money coming in. */
export const RED = '#ff453a';
export const GREEN = '#30d158';
export const FILL = '#ffffff0f';

export const signed = (amount: number) =>
  `${amount < 0 ? '-' : '+'}${formatMoney(Math.abs(amount))}`;

export const totals = (items: NamedTransaction[]) => ({
  in: items.reduce((sum, item) => sum + Math.max(0, item.amount), 0),
  out: items.reduce((sum, item) => sum + Math.max(0, -item.amount), 0),
});

/** The small uppercase heading over a figure. */
export function Label({ children }: { children: string }) {
  return (
    <Text fz={u(13)} fw={500} c="dimmed" tt="uppercase" lts="0.06em">
      {children}
    </Text>
  );
}

/** The last seven days, today last. */
export function week(history: NamedTransaction[]) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - i));
    const items = history.filter(
      (item) => new Date(item.date * 1000).toDateString() === date.toDateString()
    );
    return {
      key: date.toDateString(),
      letter: date.toLocaleDateString(undefined, { weekday: 'narrow' }),
      ...totals(items),
    };
  });
}

/** Money in above the line, money out below it. `compact` is the Wallet widget's size. */
export function FlowChart({
  days,
  compact = false,
}: {
  days: ReturnType<typeof week>;
  compact?: boolean;
}) {
  const k = compact ? 0.62 : 1;
  const peak = Math.max(1, ...days.map((day) => Math.max(day.in, day.out)));
  const bar = (value: number, color: string) => (
    <Box w={u(20 * k)} h={`${(value / peak) * 100}%`} mih={u(3 * k)} bg={color} bdrs={u(5 * k)} />
  );

  return (
    <Flex gap={u(10 * k)} mt={u(12 * k)} aria-hidden>
      {days.map((day) => (
        <Stack key={day.key} flex={1} align="center" gap={0}>
          <Flex
            h={u(54 * k)}
            w="100%"
            justify="center"
            align="flex-end"
            style={{ borderBottom: '1px solid #ffffff14' }}
          >
            {bar(day.in, GREEN)}
          </Flex>
          <Flex h={u(38 * k)} w="100%" justify="center">
            {bar(day.out, '#ffffff47')}
          </Flex>
          <Text fz={u(compact ? 9 : 12)} c={compact ? '#ffffffb3' : 'dimmed'} mt={u(6 * k)}>
            {day.letter}
          </Text>
        </Stack>
      ))}
    </Flex>
  );
}

function TransactionRow({ item }: { item: NamedTransaction }) {
  const received = item.amount > 0;
  return (
    <Group wrap="nowrap" gap={u(12)} px={u(10)} py={u(9)}>
      <ThemeIcon
        size={u(42)}
        radius={u(14)}
        color={received ? GREEN : FILL}
        c={received ? '#0b0c0a' : 'white'}
      >
        <Icon
          icon={received ? 'solar:arrow-left-down-linear' : 'solar:arrow-right-up-linear'}
          fontSize={u(19)}
          aria-hidden
        />
      </ThemeIcon>
      <Box flex={1} miw={0}>
        <Text fz={u(15)} fw={500} truncate>
          <PhoneNumber value={item.name} />
        </Text>
        <Text fz={u(12.5)} c="dimmed">
          {clock(item.date)}
        </Text>
      </Box>
      <Text fz={u(15.5)} fw={500} c={received ? GREEN : undefined}>
        {signed(item.amount)}
      </Text>
    </Group>
  );
}

/** Transactions under a heading per day with that day's net. */
export function Ledger({ items }: { items: NamedTransaction[] }) {
  const { t } = useLocales();
  const days: { day: string; net: number; items: NamedTransaction[] }[] = [];
  for (const item of items) {
    const day = dayLabel(item.date, t);
    const last = days[days.length - 1];
    if (last?.day === day) {
      last.net += item.amount;
      last.items.push(item);
    } else days.push({ day, net: item.amount, items: [item] });
  }

  return days.map(({ day, net, items: list }) => (
    <section data-fade-up key={day}>
      <Group justify="space-between" px={u(10)} pt={u(12)} pb={u(4)}>
        <Label>{day}</Label>
        <Label>{signed(net)}</Label>
      </Group>
      {list.map((item) => (
        <TransactionRow key={item.id} item={item} />
      ))}
    </section>
  ));
}
