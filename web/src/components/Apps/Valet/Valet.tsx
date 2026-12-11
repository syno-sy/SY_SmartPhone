import { useEffect, useState } from 'react';
import { useMantineColorScheme, type MantineStyleProp } from '@mantine/core';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { useLocales } from '../../../providers/LocaleProvider';
import { debugData } from '../../../utils/debugData';
import { fetchNui } from '../../../utils/fetchNui';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { useAppStatusBar } from '../appActive';
import ValetHome from './ValetHome';
import VehicleDetail from './Vehicle';

/** Lists end above the home indicator while scrolling under it (full-height content). */
const SCROLL_END_SAFE = { '--phone-scroll-end': 'var(--phone-safe-bottom)' } as MantineStyleProp;

interface Vehicle {
  id: number;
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

debugData([
  {
    action: 'setVehicles',
    data: [
      {
        id: 2,
        make: 'Pfister',
        model: 'Comet S2',
        plate: 'VALET 1',
        state: 'LS',
        city: 'Los Santos',
        inGarage: false,
        bodyHealth: 72,
        engineHealth: 88,
        fuel: 42,
      },
      {
        id: 3,
        make: 'Annis',
        model: 'ZR350',
        plate: 'SPEED 99',
        state: 'LS',
        city: 'Vinewood',
        inGarage: true,
        bodyHealth: 100,
        engineHealth: 95,
        fuel: 100,
      },
      {
        id: 4,
        make: 'Lampadati',
        model: 'Komoda',
        plate: 'PARK 456',
        state: 'LS',
        city: 'Rockford Hills',
        inGarage: false,
        bodyHealth: 55,
        engineHealth: 60,
        fuel: 12,
      },
      {
        id: 5,
        make: 'Obey',
        model: 'Tailgater S',
        plate: 'BANK 789',
        state: 'LS',
        city: 'Downtown',
        inGarage: true,
        bodyHealth: 90,
        engineHealth: 92,
        fuel: 67,
      },
    ],
  },
]);

function Valet() {
  const { colorScheme } = useMantineColorScheme();
  const { t } = useLocales();
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [playerName, setPlayerName] = useState<string>(t('valet.bankAccountFallback'));

  useAppStatusBar(colorScheme === 'dark' ? 'light' : 'dark');

  useNuiEvent<Vehicle[]>('setVehicles', (data) => setVehicles(data ?? []));
  useNuiEvent('closeUI', () => setSelectedVehicle(null));

  useEffect(() => {
    fetchNui('getVehicles', {}, []).catch(() => null);
    fetchNui<{ name: string }>('getPlayerName', {}, { name: t('valet.bankAccountFallback') })
      .then((res) => {
        if (res?.name) setPlayerName(res.name);
      })
      .catch(() => null);
  }, [t]);

  return (
    <PhoneAppPage
      background="#0f0f0f"
      scrollable={false}
      inlinePadding={0}
      bottomInset={0}
      style={SCROLL_END_SAFE}
    >
      {selectedVehicle ? (
        <VehicleDetail
          vehicle={selectedVehicle}
          onBack={() => setSelectedVehicle(null)}
          playerName={playerName}
        />
      ) : (
        <ValetHome vehicles={vehicles} onSelectVehicle={setSelectedVehicle} />
      )}
    </PhoneAppPage>
  );
}

export default Valet;
