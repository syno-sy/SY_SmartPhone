import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Box, Button, Text } from '@mantine/core';
import { fetchNui } from '../../../utils/fetchNui';
import PaymentScreen from './PaymentScreen';
import TrackScreen from './TrackScreen';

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

const mono = "'DM Mono', monospace";

function Plate({ plate, state, city }: { plate: string; state: string; city: string }) {
  return (
    <Box
      style={{
        background: 'rgba(37,99,235,0.08)',
        border: '1.5px solid rgba(37,99,235,0.3)',
        borderRadius: 16,
        padding: '12px 32px',
        textAlign: 'center',
        position: 'relative',
      }}
    >
      {[
        { top: 10, left: 12 },
        { top: 10, right: 12 },
        { bottom: 10, left: 12 },
        { bottom: 10, right: 12 },
      ].map((pos, i) => (
        <Box
          key={i}
          style={{
            position: 'absolute',
            width: 7,
            height: 7,
            borderRadius: '50%',
            background: 'white',
            boxShadow: '0 0 6px rgba(255,255,255,0.6)',
            ...pos,
          }}
        />
      ))}
      <Text
        ff={mono}
        size="9px"
        c="rgba(255,255,255,0.4)"
        style={{ letterSpacing: 3, lineHeight: 1.4, fontStyle: 'italic' }}
      >
        {state}
      </Text>
      <Text ff={mono} fw={900} size="26px" c="white" style={{ letterSpacing: 4, lineHeight: 1.15 }}>
        {plate}
      </Text>
      <Text
        ff={mono}
        size="8px"
        c="rgba(255,255,255,0.4)"
        style={{ letterSpacing: 2, lineHeight: 1.4, fontStyle: 'italic' }}
      >
        {city}
      </Text>
    </Box>
  );
}

function StatRow({
  icon,
  label,
  value,
  color,
  barValue,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  color: string;
  barValue: number;
}) {
  return (
    <Box style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <Box style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Box style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <Box
            style={{
              width: 24,
              height: 24,
              borderRadius: 7,
              background: `${color}15`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {icon}
          </Box>
          <Text size="12px" c="#666" fw={500}>
            {label}
          </Text>
        </Box>
        <Text size="12px" fw={700} c={color}>
          {value}
        </Text>
      </Box>
      <Box style={{ height: 3, background: '#222', borderRadius: 99, overflow: 'hidden' }}>
        <Box
          style={{
            height: '100%',
            width: `${barValue}%`,
            background: color,
            borderRadius: 99,
            transition: 'width 0.6s ease',
          }}
        />
      </Box>
    </Box>
  );
}

export default function VehicleDetail({
  vehicle,
  onBack,
  playerName,
}: {
  vehicle: Vehicle;
  onBack: () => void;
  playerName: string;
}) {
  const [showPayment, setShowPayment] = useState(false);
  const [showTrack, setShowTrack] = useState(false);
  const [loading, setLoading] = useState(false);

  const bodyHealth = vehicle.bodyHealth ?? 0;
  const engineHealth = vehicle.engineHealth ?? 0;
  const fuel = vehicle.fuel ?? 0;

  const handleConfirmPay = async () => {
    setLoading(true);
    try {
      await fetchNui('requestVehicle', { plate: vehicle.plate }, {});
    } catch {
      // server side will notify player
    } finally {
      setLoading(false);
      setShowPayment(false);
    }
  };

  return (
    <Box
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        padding: '0 0 24px 0',
        boxSizing: 'border-box',
        position: 'relative',
        overflow: 'hidden',
        background: '#0f0f0f',
      }}
    >
      {/* Header */}
      <Box
        style={{
          display: 'flex',
          alignItems: 'center',
          padding: '0 16px',
          marginBottom: 20,
          position: 'relative',
        }}
      >
        <Button
          onClick={() => onBack()}
          variant="subtle"
          style={{
            width: 34,
            height: 34,
            borderRadius: '50%',
            background: '#1e1e1e',
            border: '1px solid #2a2a2a',
            padding: 0,
            minWidth: 'unset',
          }}
        >
          <Icon icon="material-symbols:arrow-back-rounded" width="20" height="20"></Icon>
          {/* <IconArrowLeft size={15} color="#888" /> */}
        </Button>
        <Box
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            textAlign: 'center',
            pointerEvents: 'none',
          }}
        >
          <Text size="16px" fw={700} c="#f0f0f0">
            Vehicle Details
          </Text>
        </Box>
      </Box>

      {/* Identity card */}
      <Box
        style={{
          margin: '0 16px 14px 16px',
          background: '#161616',
          borderRadius: 20,
          padding: '18px',
          border: '1.5px solid rgba(37,99,235,0.25)',
        }}
      >
        <Box style={{ marginBottom: 14 }}>
          <Text
            size="10px"
            fw={600}
            c="#444"
            tt="uppercase"
            style={{ letterSpacing: 2, marginBottom: 3 }}
          >
            {vehicle.make}
          </Text>
          <Text size="22px" fw={800} c="#f0f0f0" style={{ lineHeight: 1.1 }}>
            {vehicle.model}
          </Text>
        </Box>

        <Box style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
          <Plate plate={vehicle.plate} state={vehicle.state} city={vehicle.city} />
        </Box>

        <Box style={{ display: 'flex', justifyContent: 'center' }}>
          <Box
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: 'rgba(37,99,235,0.08)',
              borderRadius: 20,
              padding: '5px 14px',
              border: '1px solid rgba(37,99,235,0.25)',
            }}
          >
            <Box
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: 'white',
                boxShadow: '0 0 5px rgba(255,255,255,0.7)',
              }}
            />
            <Text size="12px" fw={600} c="white">
              {vehicle.inGarage ? 'In Garage' : 'Outside'}
            </Text>
          </Box>
        </Box>
      </Box>

      {/* Stats card */}
      <Box
        style={{
          margin: '0 16px 14px 16px',
          background: '#161616',
          borderRadius: 20,
          padding: '18px',
          border: '1.5px solid rgba(37,99,235,0.25)',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <Text size="11px" fw={600} c="#444" tt="uppercase" style={{ letterSpacing: 2 }}>
          Vehicle Stats
        </Text>
        <StatRow
          icon={
            <Icon icon="material-symbols:health-and-safety-rounded" width="12" height="12"></Icon>
          }
          label="Body Health"
          value={`${bodyHealth}%`}
          color="#e74c3c"
          barValue={bodyHealth}
        />
        <StatRow
          icon={<Icon icon="material-symbols:engine-rounded" width="12" height="12"></Icon>}
          label="Engine"
          value={`${engineHealth}%`}
          color="#f59e0b"
          barValue={engineHealth}
        />
        <StatRow
          icon={<Icon icon="material-symbols:gas-station-rounded" width="12" height="12"></Icon>}
          label="Fuel"
          value={`${fuel}%`}
          color="#22c55e"
          barValue={fuel}
        />
      </Box>

      {/* Action button */}
      <Box style={{ padding: '0 16px', marginTop: 'auto' }}>
        <Button
          fullWidth
          onClick={() => {
            if (vehicle.inGarage) setShowPayment(true);
            else setShowTrack(true);
          }}
          leftSection={
            vehicle.inGarage ? (
              <Icon icon="material-symbols:directions-car-rounded"></Icon>
            ) : (
              <Icon icon="material-symbols:track-changes-rounded"></Icon>
            )
          }
          style={{
            background: 'linear-gradient(135deg, #1d4ed8, #2563eb)',
            borderRadius: 14,
            height: 50,
            fontSize: 15,
            fontWeight: 700,
            border: 'none',
            boxShadow: '0 4px 20px rgba(37,99,235,0.35)',
          }}
        >
          {vehicle.inGarage ? 'Request Vehicle' : 'Track Vehicle'}
        </Button>
      </Box>

      {/* Payment Screen */}
      {showPayment && (
        <PaymentScreen
          playerName={playerName}
          onClose={() => setShowPayment(false)}
          onConfirm={handleConfirmPay}
          loading={loading}
        />
      )}

      {/* Track Screen */}
      {showTrack && (
        <TrackScreen
          plate={vehicle.plate}
          model={vehicle.model}
          onClose={() => setShowTrack(false)}
        />
      )}
    </Box>
  );
}
