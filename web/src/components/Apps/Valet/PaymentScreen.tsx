import { useLocales } from '../../../providers/LocaleProvider';
import { settings as phoneSettings } from '../../../publicConfig';
import { fetchNui } from '../../../utils/fetchNui';
import { notifyAction } from '../../../utils/notify';
import { PaymentDrawer } from '../../PaymentDrawer/PaymentDrawer';
import type { Vehicle } from './Valet';

const vatOf = (fee: number) => Math.round(fee * phoneSettings.valet.vat);
export const totals = {
  request: phoneSettings.valet.fee + vatOf(phoneSettings.valet.fee),
  return: phoneSettings.valet.returnFee + vatOf(phoneSettings.valet.returnFee),
};
export type PayMode = keyof typeof totals;

/** Requests a car, or sends one back to the garage. Gives a localized error on failure. */
export async function valetAction(
  mode: PayMode,
  plate: string,
  t: (key: string) => string
): Promise<string | void> {
  const result = await fetchNui<{ ok: boolean; error?: string }>(
    mode === 'request' ? 'requestVehicle' : 'returnVehicle',
    { plate },
    { ok: true }
  ).catch(() => null);
  if (!result?.ok) return t(result?.error || 'valet.requestFailed');
  notifyAction(
    'valet',
    t('valet.title'),
    t(mode === 'request' ? 'valet.requested' : 'valet.returned')
  );
}

export default function PaymentScreen({
  mode,
  vehicle,
  player,
  opened,
  onClose,
  onDone,
}: {
  mode: PayMode;
  vehicle?: Vehicle;
  player: string;
  opened: boolean;
  onClose: () => void;
  onDone: (plate: string, mode: PayMode) => void;
}) {
  const { t } = useLocales();
  const fee = mode === 'request' ? phoneSettings.valet.fee : phoneSettings.valet.returnFee;
  async function confirm() {
    if (!vehicle) return;
    const error = await valetAction(mode, vehicle.plate, t);
    if (error) return error;
    onDone(vehicle.plate, mode);
  }
  return (
    <PaymentDrawer
      opened={opened}
      onClose={onClose}
      disabled={!vehicle}
      accountName={player}
      onConfirm={confirm}
      items={[
        { label: t(mode === 'request' ? 'valet.deliveryFee' : 'valet.returnFee'), amount: fee },
        { label: t('valet.vat'), amount: vatOf(fee) },
      ]}
    />
  );
}
