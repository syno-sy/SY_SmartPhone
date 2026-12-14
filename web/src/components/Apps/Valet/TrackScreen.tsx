import { useState } from 'react';
import { Button, Stack, Text } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { fetchNui } from '../../../utils/fetchNui';
import { notifyAction } from '../../../utils/notify';
import { PhoneDrawer } from '../../PhoneDrawer/PhoneDrawer';
import type { Vehicle } from './Valet';
import { Plate } from './Vehicle';

export default function TrackScreen({
  vehicle,
  opened,
  onClose,
}: {
  vehicle: Vehicle;
  opened: boolean;
  onClose: () => void;
}) {
  const { t } = useLocales();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function locate() {
    setBusy(true);
    const result = await fetchNui(
      'trackVehicle',
      { plate: vehicle.plate },
      { ok: true, found: true }
    ).catch(() => null);
    setBusy(false);
    if (!result?.found) {
      setFailed(true);
      return;
    }
    setFailed(false);
    notifyAction('valet', t('valet.title'), t('valet.waypointSet'));
    onClose();
  }
  return (
    <PhoneDrawer
      opened={opened}
      onClose={() => {
        setFailed(false);
        onClose();
      }}
      title={t('valet.trackingVehicle')}
      description={vehicle.make + ' ' + vehicle.model}
    >
      <Stack align="center">
        <Plate vehicle={vehicle} />
        {failed && (
          <Text role="alert" c="red">
            {t('valet.couldNotLocate')}
          </Text>
        )}
        <Button
          variant="gradient"
          gradient={{ from: '#3894ff', to: '#0965dc', deg: 180 }}
          radius="xl"
          fullWidth
          loading={busy}
          onClick={locate}
        >
          {t('valet.setWaypoint')}
        </Button>
      </Stack>
    </PhoneDrawer>
  );
}
