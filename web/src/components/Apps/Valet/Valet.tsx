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

const preview: Vehicle[] = [
  {
    make: 'Pfister',
    model: 'Comet S2',
    plate: 'VALET 1',
    state: 'San Andreas',
    city: 'Los Santos',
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
    make: 'Lampadati',
    model: 'Komoda',
    plate: 'PARK 456',
    state: 'San Andreas',
    city: 'Rockford Hills',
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
  useAppStatusBar(useComputedColorScheme() === 'dark' ? 'light' : 'dark');
  useNuiEvent<Vehicle[]>('setVehicles', (data) => setVehicles(Array.isArray(data) ? data : []));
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
  return (
    <PhoneAppPage className={classes.page} inlinePadding={0} bottomInset={0} scrollable={false}>
      {vehicles?.length ? (
        <ValetHome
          vehicles={vehicles}
          player={player || t('valet.bankAccountFallback')}
          onDelivered={(plate) =>
            setVehicles(
              (list) => list?.map((v) => (v.plate === plate ? { ...v, inGarage: false } : v)) ?? []
            )
          }
        />
      ) : (
        <Center h="100%">
          {vehicles ? (
            <Text>{t('valet.noVehicles')}</Text>
          ) : (
            <Loader color="orange" aria-label={t('common.loading')} />
          )}
        </Center>
      )}
    </PhoneAppPage>
  );
}
