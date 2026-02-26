import { useEffect, useState } from 'react';
import { Box, useMantineColorScheme } from '@mantine/core';
import { setStatusBarOverride } from '../../../stores/statusBar';
import ValetHome from './ValetHome';
import VehicleDetail from './Vehicle';
import { fetchNui } from '../../../utils/fetchNui';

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

function Valet() {
  const { colorScheme } = useMantineColorScheme();
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [playerName, setPlayerName] = useState<string>('Bank Account');

  useEffect(() => {
    setStatusBarOverride(colorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, [colorScheme]);

  useEffect(() => {
    fetchNui('getVehicles', {}, []).catch(() => null);
    fetchNui<{ name: string }>('getPlayerName', {}, { name: 'Bank Account' })
      .then((res) => { if (res?.name) setPlayerName(res.name); })
      .catch(() => null);
  }, []);

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (event.data?.action === 'setVehicles') {
        setVehicles(event.data.vehicles ?? []);
      }
      if (event.data?.action === 'closeUI') {
        setSelectedVehicle(null);
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  return (
    <Box
      style={{
        height: '100%',
        width: '100%',
        background: '#0f0f0f',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        paddingTop: 35,
      }}
    >
      {selectedVehicle ? (
        <VehicleDetail
          vehicle={selectedVehicle}
          onBack={() => setSelectedVehicle(null)}
          playerName={playerName}
        />
      ) : (
        <ValetHome
          vehicles={vehicles}
          onSelectVehicle={setSelectedVehicle}
        />
      )}
    </Box>
  );
}

export default Valet;
