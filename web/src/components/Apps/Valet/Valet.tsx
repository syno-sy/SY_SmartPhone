import { useEffect, useState } from 'react';
import { Center, Loader, Text, useComputedColorScheme } from '@mantine/core';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { useLocales } from '../../../providers/LocaleProvider';
import { fetchNui } from '../../../utils/fetchNui';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { useAppStatusBar } from '../appActive';
import ValetHome from './ValetHome';
import classes from './Valet.module.css';

export interface Vehicle {
  status?: string;
  /** GTA vehicle class (GetVehicleClassFromName). */
  class?: number;
  /** Where a car that is out stands. */
  street?: string;
  make: string;
  model: string;
  plate: string;
  state: string;
  city: string;
  inGarage: boolean;
  bodyHealth?: number;
  engineHealth?: number;
  fuel?: number;
}

export type Delivery = {
  plate: string;
  state: 'driving' | 'arrived' | 'failed' | 'cancelled';
  /** Metres from the player, and seconds to go. */
  distance?: number;
  eta?: number;
};

const preview: Vehicle[] = [
  {
    make: 'Pfister',
    model: 'Comet S2',
    plate: 'VALET 1',
    state: 'San Andreas',
    city: 'Los Santos',
    street: 'Alta Street',
    inGarage: false,
    bodyHealth: 72,
    engineHealth: 88,
    fuel: 42,
  },
  {
    make: 'Annis',
    model: 'ZR350',
    plate: 'SPEED 99',
    state: 'San Andreas',
    city: 'Vinewood',
    inGarage: true,
    bodyHealth: 100,
    engineHealth: 95,
    fuel: 100,
  },
  {
    make: 'Shitzu',
    model: 'Hakuchou',
    class: 8,
    plate: 'PARK 456',
    state: 'San Andreas',
    city: 'Rockford Hills',
    street: 'Vespucci Blvd',
    inGarage: false,
    bodyHealth: 55,
    engineHealth: 60,
    fuel: 12,
  },
  {
    make: 'Obey',
    model: 'Tailgater S',
    plate: 'BANK 789',
    state: 'San Andreas',
    city: 'Downtown',
    inGarage: true,
    bodyHealth: 90,
    engineHealth: 92,
    fuel: 67,
  },
];

export default function Valet() {
  const { t } = useLocales();
  const [vehicles, setVehicles] = useState<Vehicle[] | null>(null);
  const [player, setPlayer] = useState('');
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  useAppStatusBar(useComputedColorScheme() === 'dark' ? 'light' : 'dark');
  const move = (plate: string, inGarage: boolean) =>
    setVehicles((list) => list?.map((v) => (v.plate === plate ? { ...v, inGarage } : v)) ?? []);
  useNuiEvent<Vehicle[]>('setVehicles', (data) => setVehicles(Array.isArray(data) ? data : []));
  useNuiEvent<Delivery | false>('valetDelivery', (data) => {
    if (!data || data.state === 'driving') return setDelivery(data || null);
    setDelivery(null);
    if (data.state === 'cancelled') move(data.plate, true);
  });
  useEffect(() => {
    const timeout = setTimeout(() => setVehicles((list) => list ?? []), 10000);
    fetchNui<Vehicle[] | { ok: boolean }>('getVehicles', {}, preview)
      .then((result) => {
        if (Array.isArray(result)) setVehicles(result);
        else if (!result?.ok) setVehicles([]);
      })
      .catch(() => setVehicles([]));
    fetchNui<{ name: string }>('getPlayerName', {}, { name: '' })
      .then((data) => setPlayer(data?.name ?? ''))
      .catch(() => null);
    return () => clearTimeout(timeout);
  }, []);
  if (vehicles?.length)
    return (
      <ValetHome
        vehicles={vehicles}
        player={player || t('valet.bankAccountFallback')}
        delivery={delivery}
        onChange={(plate, mode) => move(plate, mode === 'return')}
      />
    );
  return (
    <PhoneAppPage className={classes.page} scrollable={false}>
      <Center h="100%">
        {vehicles ? (
          <Text>{t('valet.noVehicles')}</Text>
        ) : (
          <Loader color="orange" aria-label={t('common.loading')} />
        )}
      </Center>
    </PhoneAppPage>
  );
}
