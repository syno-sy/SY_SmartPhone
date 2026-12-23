import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Box, Button, Center, Group, RingProgress, SimpleGrid, Stack, Text } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { fetchNui } from '../../../utils/fetchNui';
import { notifyAction } from '../../../utils/notify';
import { PillButton } from '../../PillButton/PillButton';
import { formatMoney } from '../Message/attachments';
import { totals, type PayMode } from './PaymentScreen';
import type { Vehicle } from './Valet';
import classes from './Valet.module.css';

export function status(v: Vehicle) {
  return v.status === 'Impounded' ? 'impounded' : v.inGarage ? 'inGarage' : 'outside';
}

// GTA vehicle classes (GetVehicleClassFromName) grouped into the app's types.
const KINDS = {
  car: 'mdi:car-sports',
  bike: 'mdi:motorbike',
  truck: 'mdi:truck',
  emergency: 'mdi:car-emergency',
  air: 'mdi:helicopter',
  boat: 'mdi:sail-boat',
} as const;
export type Kind = keyof typeof KINDS;
const CLASS_KIND: Record<number, Kind> = {
  8: 'bike',
  13: 'bike',
  10: 'truck',
  11: 'truck',
  12: 'truck',
  17: 'truck',
  19: 'truck',
  20: 'truck',
  18: 'emergency',
  15: 'air',
  16: 'air',
  14: 'boat',
};
export const kindOf = (v: Vehicle): Kind => CLASS_KIND[v.class ?? 0] ?? 'car';

export function KindIcon({ vehicle, size }: { vehicle: Vehicle; size: number }) {
  return (
    <Center className={classes.kind} style={{ width: u(size), fontSize: u(size * 0.55) }}>
      <Icon icon={KINDS[kindOf(vehicle)]} aria-hidden />
    </Center>
  );
}

export function Plate({ vehicle: v, small = false }: { vehicle: Vehicle; small?: boolean }) {
  return (
    <Stack
      gap={0}
      justify="center"
      align="center"
      className={classes.plate}
      data-small={small || undefined}
    >
      <Text className={classes.state}>{v.state}</Text>
      <Text className={classes.number} truncate>
        {v.plate}
      </Text>
      {!small && (
        <Text className={classes.city} truncate>
          {v.city}
        </Text>
      )}
    </Stack>
  );
}

/** In Garage · garage name, Outside · street, or Impounded. */
export function Status({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useLocales();
  const key = status(vehicle);
  const place = key === 'inGarage' ? vehicle.city : key === 'outside' ? vehicle.street : null;
  return (
    <Group gap={u(7)} wrap="nowrap" data-status={key} className={classes.status}>
      <Box className={classes.dot} />
      <Text inherit truncate>
        {t('valet.' + key)}
        {place ? ' · ' + place : ''}
      </Text>
    </Group>
  );
}

export function FavouriteButton({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const { t } = useLocales();
  return (
    <PillButton
      icon={on ? 'solar:star-bold' : 'solar:star-linear'}
      accent={on}
      aria-label={t(on ? 'valet.unfavourite' : 'valet.favourite')}
      aria-pressed={on}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
    />
  );
}

/** The car sheet: plate, health and what the valet can do with it. */
export default function VehicleSheet({
  vehicle: v,
  favourite,
  onFavourite,
  onPay,
  delivering,
}: {
  vehicle: Vehicle;
  favourite: boolean;
  onFavourite: () => void;
  onPay: (mode: PayMode) => void;
  delivering: boolean;
}) {
  const { t } = useLocales();
  const [lost, setLost] = useState(false);
  const key = status(v);
  async function track() {
    const result = await fetchNui(
      'trackVehicle',
      { plate: v.plate },
      { ok: true, found: true }
    ).catch(() => null);
    setLost(!result?.found);
    if (result?.found) notifyAction('valet', t('valet.title'), t('valet.waypointSet'));
  }
  return (
    <Stack gap={u(18)} className={classes.sheet}>
      <Group justify="space-between" wrap="nowrap" align="flex-start">
        <Group gap={u(12)} wrap="nowrap" miw={0}>
          <KindIcon vehicle={v} size={52} />
          <Stack gap={u(2)} miw={0}>
            <Text className={classes.make} truncate>
              {v.make}
            </Text>
            <Text fw={600} fz={u(24)} lh={1.1} truncate>
              {v.model}
            </Text>
          </Stack>
        </Group>
        <FavouriteButton on={favourite} onToggle={onFavourite} />
      </Group>
      <Status vehicle={v} />
      <Center className={classes.stage}>
        <Plate vehicle={v} />
      </Center>
      <SimpleGrid cols={3} spacing={u(8)}>
        {(['bodyHealth', 'engineHealth', 'fuel'] as const).map((stat) => {
          const value = Math.min(100, Math.max(0, Math.round(v[stat] ?? 0)));
          return (
            <Stack key={stat} align="center" gap={u(5)}>
              <RingProgress
                size={78}
                thickness={6}
                styles={{ root: { '--rp-size': u(78) } }}
                roundCaps
                rootColor="var(--track)"
                sections={[
                  { value, color: value < 25 ? '#ff6b5e' : value < 60 ? '#f5b83d' : '#4fd18b' },
                ]}
                label={
                  <Text ta="center" fw={600} fz={u(20)}>
                    {value}
                    <Text span fz={u(12)}>
                      %
                    </Text>
                  </Text>
                }
              />
              <Text fz={u(13)} opacity={0.7}>
                {t(stat === 'engineHealth' ? 'valet.engine' : 'valet.' + stat)}
              </Text>
            </Stack>
          );
        })}
      </SimpleGrid>
      {lost && (
        <Text role="alert" c="red" ta="center" fz={u(14)}>
          {t('valet.couldNotLocate')}
        </Text>
      )}
      {key === 'impounded' ? (
        <Text ta="center" opacity={0.7} fz={u(14)}>
          {t('valet.impoundedHint')}
        </Text>
      ) : key === 'inGarage' ? (
        <Button
          className={classes.action}
          data-request
          disabled={delivering}
          justify="space-between"
          leftSection={<Icon icon="mdi:car-key" />}
          rightSection={formatMoney(totals.request)}
          onClick={() => onPay('request')}
        >
          {t(delivering ? 'valet.onTheWay' : 'valet.requestVehicle')}
        </Button>
      ) : (
        <SimpleGrid cols={2} spacing={u(10)}>
          <Button
            className={classes.action}
            leftSection={<Icon icon="solar:map-point-bold" />}
            onClick={track}
          >
            {t('valet.trackVehicle')}
          </Button>
          <Button
            className={classes.action}
            data-request
            leftSection={<Icon icon="mdi:garage" />}
            onClick={() => onPay('return')}
          >
            {t('valet.sendBack')}
          </Button>
        </SimpleGrid>
      )}
    </Stack>
  );
}
