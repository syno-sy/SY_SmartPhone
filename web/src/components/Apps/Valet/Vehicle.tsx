import { Icon } from '@iconify/react';
import { Box, Button, Center, Group, RingProgress, SimpleGrid, Stack, Text } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { formatMoney } from '../Message/attachments';
import { total } from './PaymentScreen';
import type { Vehicle } from './Valet';
import classes from './Valet.module.css';

export function status(v: Vehicle) {
  return v.status === 'Impounded' ? 'impounded' : v.inGarage ? 'inGarage' : 'outside';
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
      <Text className={classes.city} truncate>
        {v.city}
      </Text>
    </Stack>
  );
}
export function Status({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useLocales();
  const key = status(vehicle);
  return (
    <Group gap={u(7)} data-status={key} className={classes.status}>
      <Box className={classes.dot} />
      {t('valet.' + key)}
    </Group>
  );
}
export default function VehicleSlide({
  vehicle: v,
  onAction,
}: {
  vehicle: Vehicle;
  onAction: () => void;
}) {
  const { t } = useLocales();
  const impounded = status(v) === 'impounded';
  return (
    <Stack gap={0} className={classes.slide}>
      <Text truncate className={classes.make}>
        {v.make}
      </Text>
      <Text lineClamp={2} className={classes.model}>
        {v.model}
      </Text>
      <Status vehicle={v} />
      <Center className={classes.stage}>
        <Plate vehicle={v} />
      </Center>
      <SimpleGrid cols={3} spacing={u(8)}>
        {(['bodyHealth', 'engineHealth', 'fuel'] as const).map((key) => {
          const value = Math.min(100, Math.max(0, Math.round(v[key] ?? 0)));
          return (
            <Stack key={key} align="center" gap={u(5)}>
              <RingProgress
                size={92}
                thickness={6}
                styles={{ root: { '--rp-size': u(92) } }}
                roundCaps
                rootColor="var(--track)"
                sections={[
                  { value, color: value < 25 ? '#ff6b5e' : value < 60 ? '#f5b83d' : '#4fd18b' },
                ]}
                label={
                  <Text ta="center" fw={600} fz={u(24)}>
                    {value}
                    <Text span fz={u(13)}>
                      %
                    </Text>
                  </Text>
                }
              />
              <Text fz={u(14)} opacity={0.7}>
                {t(key === 'engineHealth' ? 'valet.engine' : 'valet.' + key)}
              </Text>
            </Stack>
          );
        })}
      </SimpleGrid>
      <Button
        variant="default"
        disabled={impounded}
        onClick={onAction}
        className={classes.action}
        data-request={v.inGarage || undefined}
        leftSection={<Icon icon={v.inGarage ? 'solar:car-bold' : 'solar:map-point-bold'} />}
        rightSection={v.inGarage && !impounded ? formatMoney(total) : null}
        justify={v.inGarage ? 'space-between' : 'flex-start'}
      >
        {t(
          impounded ? 'valet.impounded' : v.inGarage ? 'valet.requestVehicle' : 'valet.trackVehicle'
        )}
      </Button>
    </Stack>
  );
}
