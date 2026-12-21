import { Icon } from '@iconify/react';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import type { Card } from './api';
import { WalletCard } from './WalletCard';

/**
 * Mounted by PhoneLayout: when a nearby player shows a card and this player accepts the SDrop,
 * the card opens in a sheet, whichever app is in front.
 */
export default function CardShown() {
  const { t } = useLocales();
  const { openDrawer } = usePhoneDrawer();
  useNuiEvent<{ card?: Card; name?: string }>('cards:shown', (data) => {
    if (!data?.card || typeof data.card !== 'object') return;
    openDrawer({
      icon: <Icon icon="solar:card-2-bold" aria-hidden="true" />,
      title: t('cards.shownTitle'),
      description: t('cards.shownToYou', { name: data.name ?? '' }),
      children: <WalletCard card={data.card} />,
    });
  });
  return null;
}
