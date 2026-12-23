import { useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  Button,
  Chip,
  Group,
  Progress,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { updatePhoneUiConfig, usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';
import { phoneLength as u } from '../../../theme/theme';
import { fetchNui } from '../../../utils/fetchNui';
import { notifyAction } from '../../../utils/notify';
import OffsetSegmentedControl, {
  SegmentLabel,
} from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PhoneDrawer } from '../../PhoneDrawer/PhoneDrawer';
import PaymentScreen, { totals, valetAction, type PayMode } from './PaymentScreen';
import type { Delivery, Vehicle } from './Valet';
import VehicleSheet, {
  FavouriteButton,
  KindIcon,
  kindOf,
  Plate,
  Status,
  status,
  type Kind,
} from './Vehicle';
import classes from './Valet.module.css';

function DeliveryCard({ delivery, vehicle }: { delivery: Delivery; vehicle?: Vehicle }) {
  const { t } = useLocales();
  const { openConfirmModal } = usePhoneModal();
  const [busy, setBusy] = useState(false);
  const first = useRef<{ plate: string; distance: number }>(null);
  if (delivery.distance && first.current?.plate !== delivery.plate)
    first.current = { plate: delivery.plate, distance: delivery.distance };
  const start = first.current?.distance || delivery.distance || 1;
  const eta = delivery.eta ?? 0;
  async function cancel() {
    const ok = await openConfirmModal({
      title: t('valet.cancelTitle'),
      description: t('valet.cancelDescription'),
      confirmLabel: t('valet.cancelDelivery'),
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    const result = await fetchNui('cancelDelivery', { plate: delivery.plate }, { ok: true }).catch(
      () => null
    );
    setBusy(false);
    if (result?.ok) notifyAction('valet', t('valet.title'), t('valet.cancelled'));
  }
  return (
    <Stack className={classes.delivery} gap={u(12)} role="status">
      <Group justify="space-between" wrap="nowrap">
        <Group gap={u(10)} wrap="nowrap" miw={0}>
          <Icon icon="mdi:car-key" className={classes.deliveryIcon} aria-hidden />
          <Stack gap={0} miw={0}>
            <Text fw={600} fz={u(16)} truncate>
              {t('valet.onTheWay')}
            </Text>
            <Text fz={u(13)} opacity={0.7} truncate>
              {vehicle ? vehicle.model + ' · ' : ''}
              {delivery.plate}
            </Text>
          </Stack>
        </Group>
        <Stack gap={0} align="flex-end">
          <Text fw={600} fz={u(18)}>
            {eta >= 60
              ? t('valet.minutes', { count: Math.ceil(eta / 60) })
              : t('valet.seconds', { count: eta })}
          </Text>
          <Text fz={u(12)} opacity={0.7}>
            {t('valet.metres', { count: delivery.distance ?? 0 })}
          </Text>
        </Stack>
      </Group>
      <Progress
        value={Math.min(100, Math.max(4, 100 - ((delivery.distance ?? start) / start) * 100))}
        color="#c2ff3a"
        size={u(6)}
        radius="xl"
        aria-label={t('valet.onTheWay')}
      />
      <Button
        variant="subtle"
        color="red"
        radius="xl"
        size="compact-md"
        loading={busy}
        onClick={cancel}
      >
        {t('valet.cancelDelivery')}
      </Button>
    </Stack>
  );
}

type Props = {
  vehicles: Vehicle[];
  player: string;
  delivery: Delivery | null;
  onChange: (plate: string, mode: PayMode) => void;
};
export default function ValetHome({ vehicles, player, delivery, onChange }: Props) {
  const { t } = useLocales();
  const { valetFavourites } = usePhoneUiConfigStore();
  const [open, setOpen] = useState<string | null>(null);
  const [pay, setPay] = useState<PayMode | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const v = vehicles.find((car) => car.plate === open);
  const isFavourite = (car: Vehicle) => valetFavourites.includes(car.plate);
  const toggleFavourite = (car: Vehicle) =>
    updatePhoneUiConfig({
      valetFavourites: isFavourite(car)
        ? valetFavourites.filter((plate) => plate !== car.plate)
        : [...valetFavourites, car.plate],
    });
  const close = () => {
    setOpen(null);
    setPay(null);
  };
  useNuiEvent('closeUI', close);
  const inFilter = (car: Vehicle, key: string) =>
    key === 'all' || (key === 'favourites' ? isFavourite(car) : status(car) === key);
  const filters = ['all', 'inGarage', 'outside'];
  if (vehicles.some(isFavourite)) filters.splice(1, 0, 'favourites');
  if (vehicles.some((car) => status(car) === 'impounded')) filters.push('impounded');
  const kinds = [...new Set(vehicles.map(kindOf))];
  const needle = query.trim().toLowerCase();
  const matches = vehicles
    .filter(
      (car) =>
        inFilter(car, filters.includes(filter) ? filter : 'all') &&
        (kind === 'all' || kindOf(car) === kind) &&
        [car.make, car.model, car.plate].join(' ').toLowerCase().includes(needle)
    )
    .sort((a, b) => Number(isFavourite(b)) - Number(isFavourite(a)));
  async function startPay(mode: PayMode) {
    if (!v) return;
    if (totals[mode] > 0) return setPay(mode);
    const error = await valetAction(mode, v.plate, t);
    if (!error) {
      onChange(v.plate, mode);
      close();
    }
  }
  return (
    <PhoneAppPage
      className={classes.page}
      header={
        <Stack gap={u(12)} className={classes.head}>
          <Group justify="space-between">
            <Text className={classes.brand}>{t('valet.title')}</Text>
            <Text fz={u(14)} opacity={0.6}>
              {t('valet.count', { count: vehicles.length })}
            </Text>
          </Group>
          <TextInput
            radius="xl"
            placeholder={t('valet.search')}
            aria-label={t('valet.search')}
            leftSection={<Icon icon="solar:magnifer-linear" aria-hidden />}
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
          <OffsetSegmentedControl
            value={filters.includes(filter) ? filter : 'all'}
            onChange={setFilter}
            fullWidth
            data={filters.map((key) => ({
              value: key,
              label:
                key === 'favourites' ? (
                  <Icon icon="solar:star-bold" aria-label={t('valet.favourites')} />
                ) : (
                  <SegmentLabel
                    label={t('valet.' + key)}
                    count={vehicles.filter((car) => inFilter(car, key)).length}
                  />
                ),
            }))}
          />
          {kinds.length > 1 && (
            <PhoneScrollArea drag type="never">
              <Chip.Group value={kind} onChange={(value) => setKind(value as Kind | 'all')}>
                <Group gap={u(8)} wrap="nowrap">
                  {(['all', ...kinds] as const).map((key) => (
                    <Chip key={key} value={key} size="sm" color="dark" className={classes.chip}>
                      {t('valet.kind.' + key)}
                    </Chip>
                  ))}
                </Group>
              </Chip.Group>
            </PhoneScrollArea>
          )}
        </Stack>
      }
    >
      <Stack gap={u(10)} pb={u(30)}>
        {delivery?.state === 'driving' && (
          <DeliveryCard
            delivery={delivery}
            vehicle={vehicles.find((car) => car.plate === delivery.plate)}
          />
        )}
        {matches.map((car) => (
          <Group key={car.plate} className={classes.card} gap={u(10)} wrap="nowrap">
            <UnstyledButton flex={1} miw={0} onClick={() => setOpen(car.plate)}>
              <Group gap={u(12)} wrap="nowrap">
                <KindIcon vehicle={car} size={46} />
                <Stack gap={u(3)} flex={1} miw={0}>
                  <Text className={classes.make} truncate>
                    {car.make}
                  </Text>
                  <Text fw={600} fz={u(17)} lh={1.15} truncate>
                    {car.model}
                  </Text>
                  <Status vehicle={car} />
                </Stack>
                <Plate vehicle={car} small />
              </Group>
            </UnstyledButton>
            <FavouriteButton on={isFavourite(car)} onToggle={() => toggleFavourite(car)} />
          </Group>
        ))}
        {!matches.length && (
          <Text ta="center" mt="lg" opacity={0.7}>
            {t('valet.noResults')}
          </Text>
        )}
      </Stack>
      <PhoneDrawer opened={!!v && !pay} onClose={close}>
        {v && (
          <VehicleSheet
            vehicle={v}
            favourite={isFavourite(v)}
            onFavourite={() => toggleFavourite(v)}
            onPay={startPay}
            delivering={delivery?.state === 'driving'}
          />
        )}
      </PhoneDrawer>
      <PaymentScreen
        mode={pay ?? 'request'}
        opened={!!pay}
        vehicle={v}
        player={player}
        onClose={close}
        onDone={(plate, mode) => {
          onChange(plate, mode);
          close();
        }}
      />
    </PhoneAppPage>
  );
}
