import { useLocales } from '../../../providers/LocaleProvider';
import { settings as phoneSettings } from '../../../publicConfig';
import { fetchNui } from '../../../utils/fetchNui';
import { notifyAction } from '../../../utils/notify';
import { PaymentDrawer } from '../../PaymentDrawer/PaymentDrawer';
import type { Vehicle } from './Valet';

const fee = phoneSettings.valet.fee,
  vat = Math.round(fee * phoneSettings.valet.vat);
export const total = fee + vat;
export default function PaymentScreen({
  vehicle,
  player,
  opened,
  onClose,
  onDelivered,
}: {
  vehicle: Vehicle;
  player: string;
  opened: boolean;
  onClose: () => void;
  onDelivered: (plate: string) => void;
}) {
  const { t } = useLocales();
  async function confirm() {
    const result = await fetchNui<{ ok: boolean; error?: string }>(
      'requestVehicle',
      { plate: vehicle.plate },
      { ok: true }
    );
    if (!result?.ok) return t(result?.error || 'valet.requestFailed');
    onDelivered(vehicle.plate);
    notifyAction('valet', t('valet.title'), t('valet.requested'));
  }
  return (
    <PaymentDrawer
      opened={opened}
      onClose={onClose}
      disabled={!vehicle.inGarage}
      accountName={player}
      onConfirm={confirm}
      items={[
        { label: t('valet.deliveryFee'), amount: fee },
        { label: t('valet.vat'), amount: vat },
      ]}
    />
  );
}
