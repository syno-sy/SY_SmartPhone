import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Carousel, type CarouselProps } from '@mantine/carousel';

import '@mantine/carousel/styles.layer.css';

import {
  ActionIcon,
  Box,
  Group,
  Indicator,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { GlassDock } from '../../Glass/GlassDock';
import OffsetSegmentedControl, {
  SegmentLabel,
} from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PhoneDrawer } from '../../PhoneDrawer/PhoneDrawer';
import PaymentScreen from './PaymentScreen';
import TrackScreen from './TrackScreen';
import type { Vehicle } from './Valet';
import VehicleSlide, { Plate, Status, status } from './Vehicle';
import classes from './Valet.module.css';

type Api = Parameters<NonNullable<CarouselProps['getEmblaApi']>>[0];
type Props = { vehicles: Vehicle[]; player: string; onDelivered: (plate: string) => void };
export default function ValetHome({ vehicles, player, onDelivered }: Props) {
  const { t } = useLocales();
  const [api, setApi] = useState<Api>();
  const [index, setIndex] = useState(0);
  const [sheet, setSheet] = useState<'garage' | 'pay' | 'track' | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const current = Math.min(index, vehicles.length - 1);
  const v = vehicles[current];
  const close = () => setSheet(null);
  useNuiEvent('closeUI', close);
  const filters = ['all', 'inGarage', 'outside'];
  if (vehicles.some((car) => status(car) === 'impounded')) filters.push('impounded');
  const matches = vehicles.filter(
    (car) =>
      (filter === 'all' || status(car) === filter) &&
      [car.make, car.model, car.plate].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  );
  function openGarage() {
    setQuery('');
    setFilter('all');
    setSheet('garage');
  }
  return (
    <>
      <Group className={classes.head} justify="space-between">
        <Text className={classes.brand}>{t('valet.title')}</Text>
        <Text fz={u(16)}>
          {current + 1}{' '}
          <Text span inherit opacity={0.55}>
            / {vehicles.length}
          </Text>
        </Text>
      </Group>
      <Carousel
        styles={{ viewport: { overflow: 'clip' }, slide: { minWidth: 0 } }}
        height="100%"
        className={classes.carousel}
        getEmblaApi={setApi}
        onSlideChange={setIndex}
        withControls={false}
        withKeyboardEvents={!sheet}
      >
        {vehicles.map((car) => (
          <Carousel.Slide key={car.plate} aria-hidden={v !== car} inert={v !== car}>
            <VehicleSlide vehicle={car} onAction={() => setSheet(car.inGarage ? 'pay' : 'track')} />
          </Carousel.Slide>
        ))}
      </Carousel>
      <Box className={classes.dock}>
        <GlassDock
          action={{
            label: t('valet.yourVehicles'),
            icon: (
              <Indicator label={vehicles.length} color="orange" size={u(18)} offset={-3}>
                <Icon icon="solar:widget-bold" />
              </Indicator>
            ),
            onClick: openGarage,
          }}
        >
          <ActionIcon
            variant="transparent"
            color="inherit"
            size={u(44)}
            disabled={!current}
            aria-label={t('valet.previous')}
            onClick={() => api?.scrollPrev()}
          >
            <Icon icon="solar:alt-arrow-left-linear" />
          </ActionIcon>
          <UnstyledButton flex={1} miw={0} ta="center" onClick={openGarage}>
            <Text truncate fw={600} fz={u(15)}>
              {v.model}
            </Text>
            <Text truncate opacity={0.65} fz={u(12)}>
              {v.plate}
            </Text>
          </UnstyledButton>
          <ActionIcon
            variant="transparent"
            color="inherit"
            size={u(44)}
            disabled={current === vehicles.length - 1}
            aria-label={t('valet.next')}
            onClick={() => api?.scrollNext()}
          >
            <Icon icon="solar:alt-arrow-right-linear" />
          </ActionIcon>
        </GlassDock>
      </Box>
      <PhoneDrawer
        opened={sheet === 'garage'}
        onClose={close}
        title={t('valet.yourVehicles')}
        height={u(756)}
        styles={{ body: { overflow: 'hidden' } }}
      >
        <Stack h="100%" gap={u(14)}>
          <TextInput
            variant="filled"
            size="xs"
            radius="md"
            placeholder={t('valet.search')}
            aria-label={t('valet.search')}
            leftSection={<Icon icon="solar:magnifer-linear" width={18} height={18} />}
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
          <OffsetSegmentedControl
            value={filter}
            onChange={setFilter}
            fullWidth
            data={filters.map((key) => ({
              value: key,
              label: (
                <SegmentLabel
                  label={t('valet.' + key)}
                  count={vehicles.filter((car) => key === 'all' || status(car) === key).length}
                />
              ),
            }))}
          />
          <PhoneScrollArea flex={1} mih={0}>
            <SimpleGrid cols={2} spacing={u(10)}>
              {matches.map((car) => (
                <UnstyledButton
                  key={car.plate}
                  className={classes.tile}
                  aria-pressed={v === car}
                  onClick={() => {
                    api?.scrollTo(vehicles.indexOf(car));
                    close();
                  }}
                >
                  <Text className={classes.make} truncate>
                    {car.make}
                  </Text>
                  <Text fw={600} truncate fz={u(18)}>
                    {car.model}
                  </Text>
                  <Plate vehicle={car} small />
                  <Status vehicle={car} />
                </UnstyledButton>
              ))}
            </SimpleGrid>
            {!matches.length && (
              <Text ta="center" mt="lg">
                {t('valet.noResults')}
              </Text>
            )}
          </PhoneScrollArea>
        </Stack>
      </PhoneDrawer>
      <PaymentScreen
        opened={sheet === 'pay'}
        vehicle={v}
        player={player}
        onClose={close}
        onDelivered={onDelivered}
      />
      <TrackScreen opened={sheet === 'track'} vehicle={v} onClose={close} />
    </>
  );
}
