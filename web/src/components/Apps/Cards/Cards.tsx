import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { Box, Button, Group, Loader, Stack, Text, UnstyledButton } from '@mantine/core';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { useStackNav } from '../../../hooks/useStackNav';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { phoneLength as u } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import OffsetSegmentedControl, {
  SegmentLabel,
} from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { BackButton } from '../../PillButton/PillButton';
import { useAppActive, useAppStatusBar } from '../appActive';
import { SettingsGroup, SettingsItem } from '../Settings/SettingsList';
import { ShareContactDrawer } from '../Settings/ShareContactDrawer';
import { request, type Card } from './api';
import { dateTime, useCardTitle, WalletCard } from './WalletCard';
import css from './Cards.module.css';

const TABS = ['licenses', 'business', 'tickets', 'coupons'] as const;
type Tab = (typeof TABS)[number];
const TYPE_OF: Record<Tab, Card['type']> = {
  licenses: 'license',
  business: 'business_card',
  tickets: 'ticket',
  coupons: 'coupon',
};
const EMPTY_ICONS: Record<Tab, string> = {
  licenses: 'solar:card-2-linear',
  business: 'solar:case-round-linear',
  tickets: 'solar:ticket-linear',
  coupons: 'solar:sale-linear',
};

/** The rows under a card on its page. */
function useDetails() {
  const { t } = useLocales();
  return (card: Card) => {
    const rows: [string, string | undefined][] =
      card.type === 'id_card' || card.type === 'license'
        ? [
            [t('cards.surname'), card.holder?.lastname],
            [t('cards.firstname'), card.holder?.firstname],
            [t('cards.dob'), card.holder?.dob],
            [t('cards.gender'), card.holder?.gender && t(`cards.${card.holder.gender}`)],
            [t('cards.nationality'), card.holder?.nationality],
            [t('cards.height'), card.holder?.height ? `${card.holder.height} cm` : undefined],
            [t('cards.number'), card.number],
          ]
        : card.type === 'business_card'
          ? [
              [t('cards.employee'), card.name],
              [t('cards.position'), card.role],
            ]
          : [
              [
                t(card.type === 'ticket' ? 'cards.when' : 'cards.validUntil'),
                card.at ? dateTime(card.at, card.type === 'ticket') : undefined,
              ],
              [t('cards.place'), card.place],
              [t('cards.code'), card.code],
            ];
    return rows.filter((row): row is [string, string] => !!row[1]);
  };
}

export default function Cards() {
  useAppStatusBar();
  const active = useAppActive();
  const { t } = useLocales();
  const title = useCardTitle();
  const details = useDetails();
  const { openDrawer } = usePhoneDrawer();
  const { openConfirmModal } = usePhoneModal();
  const { current, push, back } = useStackNav<string | null>(null);
  const [cards, setCards] = useState<Card[]>();
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Tab>('licenses');

  const load = useCallback(async () => {
    const result = await request({ action: 'list' });
    setFailed(!result.cards);
    if (result.cards) setCards(result.cards);
  }, []);
  useEffect(() => {
    if (active) void load();
  }, [active, load]);
  useNuiEvent('cards:refresh', () => {
    if (active) void load();
  });

  const card = cards?.find((item) => item.key === current);
  const idCard = cards?.find((item) => item.type === 'id_card');
  const list = (cards ?? []).filter((item) => item.type === TYPE_OF[tab]);
  const count = (which: Tab) => cards?.filter((item) => item.type === TYPE_OF[which]).length;

  const share = (item: Card, action: 'show' | 'give') =>
    openDrawer({
      icon: <Icon icon="reicon:airdrop-filled" aria-hidden="true" />,
      title: t(action === 'show' ? 'cards.show' : 'cards.give'),
      description: t(action === 'show' ? 'cards.showHint' : 'cards.giveHint'),
      children: (
        <ShareContactDrawer
          appId="cards"
          onShare={(target) => request({ action, key: item.key, target })}
        />
      ),
    });

  async function discard(item: Card) {
    const sure = await openConfirmModal({
      title: t('cards.discardTitle'),
      description: t('cards.discardText', { name: title(item) }),
      confirmLabel: t('cards.discard'),
      danger: true,
    });
    if (!sure) return;
    const result = await request({ action: 'discard', key: item.key });
    if (result.cards) {
      setCards(result.cards);
      back();
    }
    notifyAction('cards', t('apps.cards'), t(result.cards ? 'cards.discarded' : 'cards.failed'));
  }

  if (current && card)
    return (
      <PhoneAppPage className={css.root} inlinePadding={u(20)}>
        {/* Headers scroll with the page and fade under the status bar. */}
        <Group wrap="nowrap" className={css.header}>
          <BackButton onClick={back} />
          <Text flex={1} ta="center" fw={600} fz={u(20)} truncate>
            {title(card)}
          </Text>
          <span className={css.spacer} />
        </Group>
        <Stack gap={u(18)} key={card.key}>
          <div className={css.enter}>
            <WalletCard card={card} />
          </div>
          <Group grow gap={u(10)}>
            <Button
              radius="xl"
              variant="light"
              leftSection={<Icon icon="solar:eye-bold" aria-hidden />}
              onClick={() => share(card, 'show')}
            >
              {t('cards.show')}
            </Button>
            {card.id !== undefined && (
              <Button
                radius="xl"
                variant="light"
                leftSection={<Icon icon="solar:hand-money-bold" aria-hidden />}
                onClick={() => share(card, 'give')}
              >
                {t('cards.give')}
              </Button>
            )}
          </Group>
          {details(card).length > 0 && (
            <SettingsGroup>
              {details(card).map(([label, value]) => (
                <SettingsItem
                  key={label}
                  label={label}
                  right={<Text className={css.value}>{value}</Text>}
                />
              ))}
            </SettingsGroup>
          )}
          {card.id !== undefined && (
            <Button color="red" variant="subtle" radius="xl" onClick={() => void discard(card)}>
              {t('cards.discard')}
            </Button>
          )}
        </Stack>
      </PhoneAppPage>
    );

  return (
    <PhoneAppPage
      className={css.root}
      inlinePadding={u(20)}
      header={
        <div className={css.header}>
          <Text fw={700} fz={u(32)}>
            {t('apps.cards')}
          </Text>
          <Text className={css.dim} fz={u(14)}>
            {t('cards.subtitle')}
          </Text>
          {idCard && (
            <UnstyledButton
              className={css.tap}
              mt={u(14)}
              aria-label={title(idCard)}
              onClick={() => push(idCard.key)}
            >
              <WalletCard card={idCard} />
            </UnstyledButton>
          )}
        </div>
      }
    >
      {/* The title and ID card stay put; the tabs scroll away with the list. */}
      {cards && (
        <Box mb={u(16)}>
          <OffsetSegmentedControl
            className={css.tabs}
            fullWidth
            value={tab}
            onChange={(value) => setTab(value as Tab)}
            data={TABS.map((value) => ({
              value,
              label: <SegmentLabel label={t(`cards.${value}`)} count={count(value)} />,
            }))}
          />
        </Box>
      )}
      {!cards ? (
        <Stack align="center" py={u(60)} gap={u(10)}>
          {failed ? (
            <>
              <Text className={css.dim}>{t('cards.failed')}</Text>
              <Button variant="light" radius="xl" onClick={() => void load()}>
                {t('cards.retry')}
              </Button>
            </>
          ) : (
            <Loader size="sm" aria-label={t('common.loading')} />
          )}
        </Stack>
      ) : (
        <Stack gap={u(16)}>
          {list.length === 0 ? (
            <Stack align="center" gap={u(6)} py={u(36)}>
              <Icon className={css.emptyIcon} icon={EMPTY_ICONS[tab]} aria-hidden />
              <Text fw={600}>{t(`cards.empty_${tab}`)}</Text>
              <Text className={css.dim} fz={u(13)} ta="center" maw="85%">
                {t(`cards.emptyHint_${tab}`)}
              </Text>
            </Stack>
          ) : (
            <div className={css.stack}>
              {list.map((item) => (
                <UnstyledButton
                  key={item.key}
                  className={css.tap}
                  aria-label={title(item)}
                  onClick={() => push(item.key)}
                >
                  <WalletCard card={item} />
                </UnstyledButton>
              ))}
            </div>
          )}
        </Stack>
      )}
    </PhoneAppPage>
  );
}
