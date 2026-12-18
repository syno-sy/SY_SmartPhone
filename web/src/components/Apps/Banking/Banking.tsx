import { useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { Avatar, Box, Button, Flex, Group, SimpleGrid, Text, Title } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';
import { phoneLength as u } from '../../../theme/theme';
import { matchesPhone } from '../../../utils/phoneNumber';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import AppTemplate, { createAppTabs } from '../AppTemplate';
import { formatMoney } from '../Message/attachments';
import { useBank } from './bank';
import { FlowChart, GREEN, Label, Ledger, RED, totals, week } from './parts';
import SendMoney from './SendMoney';
import classes from './Banking.module.css';

type Filter = 'all' | 'in' | 'out';

/** A tab: at least a screen tall, so the ledger's colour runs to the bottom. */
function Panel({ children }: { children: ReactNode }) {
  return (
    <PhoneScrollArea h="100%" className={classes.ledgerScroll}>
      <Flex direction="column" flex={1} pt={u(10)}>
        {children}
      </Flex>
    </PhoneScrollArea>
  );
}

/** The sheet under the figures that holds the transactions. */
function LedgerSheet({ children }: { children: ReactNode }) {
  return (
    <Box
      flex={1}
      mt={u(24)}
      px={u(12)}
      pt={u(16)}
      pb="var(--phone-scroll-end, 0)"
      bg="#151713"
      style={{ borderRadius: `${u(30)} ${u(30)} 0 0` }}
    >
      {children}
    </Box>
  );
}

function Empty({ children }: { children: string }) {
  return (
    <Text fz={u(14)} c="dimmed" ta="center" px={u(20)} py={u(34)}>
      {children}
    </Text>
  );
}

function Banking() {
  const { t } = useLocales();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const { name: fullName, avatar } = usePhoneUiConfigStore().phoneAccount;
  const name = fullName.trim();
  const { loaded, failed, balance, history, reload } = useBank();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const openSend = () =>
    openDrawer({
      title: t('bank.send'),
      description: `${t('bank.balance')}: ${formatMoney(balance)}`,
      height: '85%',
      withCloseButton: true,
      classNames: { content: classes.sheet },
      children: (
        <SendMoney
          balance={balance}
          onSent={() => {
            closeDrawer();
            void reload();
          }}
        />
      ),
    });

  const days = week(history);
  const flow = totals(
    history.filter((item) =>
      days.some((day) => day.key === new Date(item.date * 1000).toDateString())
    )
  );
  const empty = failed ? t('bank.unavailable') : loaded ? t('bank.empty') : '';

  const q = query.trim().toLowerCase();
  const shown = history.filter(
    (item) =>
      (!q || item.name.toLowerCase().includes(q) || matchesPhone(item.number, q)) &&
      (filter === 'all' || (filter === 'in') === item.amount > 0)
  );
  const shownTotals = totals(shown);

  const home = (
    <Panel>
      <Group gap={u(11)} px={u(20)}>
        <Avatar src={avatar} size={u(40)} variant="filled" color={RED} aria-hidden>
          {name ? name.charAt(0).toUpperCase() : <Icon icon="solar:user-bold" />}
        </Avatar>
        <Text fz={u(17)} fw={500}>
          {t('bank.hi', { name: name.split(' ')[0] || t('bank.there') })}
        </Text>
      </Group>

      <Box px={u(22)} pt={u(22)}>
        <Label>{t('bank.balance')}</Label>
        <Text fz={u(56)} fw={300} lh={1.1}>
          {loaded && !failed ? formatMoney(balance) : '—'}
        </Text>

        <Group justify="space-between" mt={u(26)}>
          <Text fz={u(13)} c="dimmed">
            {t('bank.last7')}
          </Text>
          <Group gap={u(12)}>
            <Text fz={u(13)} fw={500} c={GREEN}>
              {t('bank.moneyIn')} +{formatMoney(flow.in)}
            </Text>
            <Text fz={u(13)} fw={500}>
              {t('bank.moneyOut')} -{formatMoney(flow.out)}
            </Text>
          </Group>
        </Group>
        <FlowChart days={days} />

        <Button
          fullWidth
          h={u(56)}
          mt={u(22)}
          radius={u(28)}
          fz={u(17)}
          color={RED}
          leftSection={<Icon icon="solar:plain-bold" aria-hidden />}
          disabled={!loaded || failed}
          onClick={openSend}
        >
          {t('bank.send')}
        </Button>
      </Box>

      <LedgerSheet>
        <Title order={2} fz={u(19)} fw={500} px={u(10)}>
          {t('bank.recent')}
        </Title>
        {history.length ? <Ledger items={history.slice(0, 5)} /> : <Empty>{empty}</Empty>}
      </LedgerSheet>
    </Panel>
  );

  const transactions = (
    <Panel>
      <Title order={1} fz={u(30)} fw={600} px={u(20)}>
        {t('bank.transactions')}
      </Title>
      <OffsetSegmentedControl
        className={classes.filter}
        mt={u(14)}
        mx={u(16)}
        style={{ flex: 'none' }}
        aria-label={t('bank.filter')}
        value={filter}
        onChange={(value) => setFilter(value as Filter)}
        data={[
          { value: 'all', label: t('bank.all') },
          { value: 'in', label: t('bank.moneyIn') },
          { value: 'out', label: t('bank.moneyOut') },
        ]}
      />
      <SimpleGrid cols={2} px={u(22)} pt={u(20)}>
        <div>
          <Label>{t('bank.moneyIn')}</Label>
          <Text fz={u(26)} fw={300} c={GREEN}>
            +{formatMoney(shownTotals.in)}
          </Text>
        </div>
        <div>
          <Label>{t('bank.moneyOut')}</Label>
          <Text fz={u(26)} fw={300}>
            -{formatMoney(shownTotals.out)}
          </Text>
        </div>
      </SimpleGrid>
      <LedgerSheet>
        {shown.length ? (
          <Ledger items={shown} />
        ) : (
          <Empty>{history.length ? t('bank.noMatches') : empty}</Empty>
        )}
      </LedgerSheet>
    </Panel>
  );

  const tabs = createAppTabs([
    { label: t('bank.home'), icon: 'solar:home-2-bold', fullHeight: true, panel: home },
    {
      label: t('bank.transactions'),
      icon: 'solar:bill-list-bold',
      fullHeight: true,
      panel: transactions,
    },
  ]);

  return (
    <AppTemplate
      tabs={tabs}
      statusBar="light"
      dockSearch={{
        phoneNumbers: true,
        value: query,
        onChange: setQuery,
        placeholder: t('bank.search'),
        tab: '2',
      }}
      pageProps={{
        className: classes.app,
        background: '#0b0c0a',
        inlinePadding: 0,
        bottomInset: 0,
        styles: { content: { padding: 0, paddingTop: 'var(--page-safe-top)' } },
      }}
    />
  );
}

export default Banking;
