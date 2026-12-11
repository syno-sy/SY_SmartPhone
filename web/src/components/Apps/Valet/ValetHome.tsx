import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Box, Text, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { lpx } from '../../../theme/theme';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';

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

const fadeSlideUp = `
  @keyframes fadeSlideUp {
    from { opacity: 0; transform: translateY(16px); }
    to   { opacity: 1; transform: translateY(0); }
  }
`;

function Plate({ plate, state, city }: { plate: string; state: string; city: string }) {
  return (
    <Box
      style={{
        background: 'rgba(37,99,235,0.08)',
        border: 'calc(1.5 * var(--lpx)) solid rgba(37,99,235,0.3)',
        borderRadius: lpx(10),
        padding: 'calc(4 * var(--lpx)) calc(12 * var(--lpx))',
        textAlign: 'center',
        minWidth: lpx(90),
        flexShrink: 0,
        position: 'relative',
        boxShadow: '0 0 calc(10 * var(--lpx)) rgba(37,99,235,0.06)',
      }}
    >
      {[
        { top: 5, left: 5 },
        { top: 5, right: 5 },
        { bottom: 5, left: 5 },
        { bottom: 5, right: 5 },
      ].map((pos, i) => (
        <Box
          key={i}
          style={{
            position: 'absolute',
            width: lpx(4),
            height: lpx(4),
            borderRadius: '50%',
            background: 'white',
            boxShadow: '0 0 calc(4 * var(--lpx)) rgba(255,255,255,0.6)',
            ...pos,
          }}
        />
      ))}
      <Text
        ff={mono}
        size="6px"
        c="rgba(255,255,255,0.4)"
        tt="uppercase"
        style={{ letterSpacing: lpx(2), lineHeight: 1.4 }}
      >
        {state}
      </Text>
      <Text
        ff={mono}
        fw={900}
        size="14px"
        c="white"
        style={{ letterSpacing: lpx(2), lineHeight: 1.1 }}
      >
        {plate}
      </Text>
      <Text
        ff={mono}
        size="5px"
        c="rgba(255,255,255,0.4)"
        tt="uppercase"
        style={{ letterSpacing: lpx(2), lineHeight: 1.4 }}
      >
        {city}
      </Text>
    </Box>
  );
}

function Badge({ inGarage, t }: { inGarage: boolean; t: (k: string) => string }) {
  const color = inGarage ? '#22c55e' : '#f59e0b';
  return (
    <Box
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: lpx(5),
        background: `${color}15`,
        borderRadius: lpx(20),
        padding: 'calc(5 * var(--lpx)) calc(10 * var(--lpx))',
        border: `calc(1 * var(--lpx)) solid ${color}35`,
      }}
    >
      <Box
        style={{
          width: lpx(5),
          height: lpx(5),
          borderRadius: '50%',
          background: color,
          boxShadow: `0 0 calc(5 * var(--lpx)) ${color}`,
        }}
      />
      <Text size="11px" fw={600} c={color}>
        {inGarage ? t('valet.inGarage') : t('valet.outside')}
      </Text>
    </Box>
  );
}

function VehicleCard({
  vehicle,
  onSelect,
  index,
  t,
}: {
  vehicle: Vehicle;
  onSelect: (v: Vehicle) => void;
  index: number;
  t: (k: string) => string;
}) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  return (
    <Box
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setPressed(false);
      }}
      style={{
        background: hovered ? '#111d3a' : '#161616',
        borderRadius: lpx(20),
        padding: 'calc(16 * var(--lpx))',
        border: `calc(1.5 * var(--lpx)) solid ${hovered ? '#2563eb' : 'rgba(37,99,235,0.25)'}`,
        transform: hovered ? 'translateY(-2px)' : 'translateY(0)',
        boxShadow: hovered ? '0 0 20px rgba(37,99,235,0.12)' : 'none',
        transition: 'all 0.2s ease',
        flexShrink: 0,
        animation: `fadeSlideUp 0.${3 + index}s ease forwards`,
      }}
    >
      <Box
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: lpx(14),
        }}
      >
        <Box style={{ flex: 1, paddingRight: lpx(10) }}>
          <Text
            size="10px"
            fw={600}
            c="#444"
            tt="uppercase"
            style={{ letterSpacing: lpx(2), marginBottom: lpx(4) }}
          >
            {vehicle.make}
          </Text>
          <Text size="18px" fw={800} c="#f0f0f0" style={{ whiteSpace: 'nowrap', lineHeight: 1.1 }}>
            {vehicle.model}
          </Text>
        </Box>
        <Plate plate={vehicle.plate} state={vehicle.state} city={vehicle.city} />
      </Box>

      <Box style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Badge inGarage={vehicle.inGarage} t={t} />
        <UnstyledButton
          aria-label={`${t('valet.vehicleDetails')}: ${vehicle.model}`}
          onMouseDown={() => setPressed(true)}
          onMouseUp={() => setPressed(false)}
          onMouseLeave={() => setPressed(false)}
          onClick={() => onSelect(vehicle)}
          style={{
            width: lpx(36),
            height: lpx(36),
            borderRadius: '50%',
            background: pressed ? '#1d4ed8' : hovered ? '#2563eb' : 'rgba(37,99,235,0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transform: pressed ? 'scale(0.9)' : hovered ? 'scale(1.08)' : 'scale(1)',
            boxShadow: hovered ? '0 4px 18px rgba(37,99,235,0.5)' : 'none',
            transition: 'all 0.15s ease',
            border: 'calc(1 * var(--lpx)) solid rgba(37,99,235,0.5)',
          }}
        >
          <Icon icon="solar:arrow-right-bold" style={{ width: lpx(16), height: lpx(16) }} />
        </UnstyledButton>
      </Box>
    </Box>
  );
}

export default function ValetHome({
  vehicles,
  onSelectVehicle,
}: {
  vehicles: Vehicle[];
  onSelectVehicle: (v: Vehicle) => void;
}) {
  const { t } = useLocales();
  return (
    <Box
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#0f0f0f',
        paddingTop: lpx(10),
      }}
    >
      <style>{fadeSlideUp}</style>

      <Box style={{ textAlign: 'center', paddingBottom: lpx(16), flexShrink: 0 }}>
        <Box
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: lpx(8),
            marginBottom: lpx(4),
          }}
        >
          <Box
            style={{
              width: lpx(32),
              height: lpx(32),
              borderRadius: lpx(10),
              background: 'linear-gradient(135deg, #1d4ed8, #2563eb)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 calc(4 * var(--lpx)) calc(12 * var(--lpx)) rgba(37,99,235,0.4)',
            }}
          >
            <Icon icon="fluent:vehicle-car-20-filled" style={{ width: lpx(17), height: lpx(17) }} />
          </Box>
          <Text size="24px" fw={900} c="#f0f0f0" style={{ lineHeight: 1 }}>
            {t('valet.title')}
          </Text>
        </Box>
        <Text size="12px" c="#444">
          {t('valet.yourVehicles')}
        </Text>
      </Box>

      <PhoneScrollArea style={{ flex: 1, minHeight: 0 }}>
        <div
          style={{
            padding:
              'calc(2 * var(--lpx)) calc(16 * var(--lpx)) calc(30 * var(--lpx)) calc(16 * var(--lpx))',
            display: 'flex',
            flexDirection: 'column',
            gap: lpx(12),
          }}
        >
          {vehicles.length === 0 ? (
            <Box
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: lpx(150),
                gap: lpx(12),
                paddingLeft: lpx(20),
              }}
            >
              <Box
                style={{
                  width: lpx(52),
                  height: lpx(52),
                  borderRadius: lpx(16),
                  background: 'rgba(37,99,235,0.08)',
                  border: 'calc(1 * var(--lpx)) solid rgba(37,99,235,0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon icon="solar:car-bold" style={{ width: lpx(24), height: lpx(24) }} />
              </Box>
              <Text size="13px" c="#444" style={{ textAlign: 'center' }}>
                {t('valet.noVehicles')}
              </Text>
            </Box>
          ) : (
            vehicles.map((v, i) => (
              <VehicleCard key={v.id} vehicle={v} onSelect={onSelectVehicle} index={i} t={t} />
            ))
          )}
        </div>
      </PhoneScrollArea>
    </Box>
  );
}
