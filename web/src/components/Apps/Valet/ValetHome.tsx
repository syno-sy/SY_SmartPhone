import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Box, Text } from '@mantine/core';

// import { IconArrowRight, IconCar } from '@tabler/icons-react';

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
        border: '1.5px solid rgba(37,99,235,0.3)',
        borderRadius: 10,
        padding: '4px 12px',
        textAlign: 'center',
        minWidth: 90,
        flexShrink: 0,
        position: 'relative',
        boxShadow: '0 0 10px rgba(37,99,235,0.06)',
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
            width: 4,
            height: 4,
            borderRadius: '50%',
            background: 'white',
            boxShadow: '0 0 4px rgba(255,255,255,0.6)',
            ...pos,
          }}
        />
      ))}
      <Text
        ff={mono}
        size="6px"
        c="rgba(255,255,255,0.4)"
        tt="uppercase"
        style={{ letterSpacing: 2, lineHeight: 1.4 }}
      >
        {state}
      </Text>
      <Text ff={mono} fw={900} size="14px" c="white" style={{ letterSpacing: 2, lineHeight: 1.1 }}>
        {plate}
      </Text>
      <Text
        ff={mono}
        size="5px"
        c="rgba(255,255,255,0.4)"
        tt="uppercase"
        style={{ letterSpacing: 2, lineHeight: 1.4 }}
      >
        {city}
      </Text>
    </Box>
  );
}

function Badge({ inGarage }: { inGarage: boolean }) {
  const color = inGarage ? '#22c55e' : '#f59e0b';
  return (
    <Box
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        background: `${color}15`,
        borderRadius: 20,
        padding: '5px 10px',
        border: `1px solid ${color}35`,
      }}
    >
      <Box
        style={{
          width: 5,
          height: 5,
          borderRadius: '50%',
          background: color,
          boxShadow: `0 0 5px ${color}`,
        }}
      />
      <Text size="11px" fw={600} c={color}>
        {inGarage ? 'In Garage' : 'Outside'}
      </Text>
    </Box>
  );
}

function VehicleCard({
  vehicle,
  onSelect,
  index,
}: {
  vehicle: Vehicle;
  onSelect: (v: Vehicle) => void;
  index: number;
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
        borderRadius: 20,
        padding: '16px',
        border: `1.5px solid ${hovered ? '#2563eb' : 'rgba(37,99,235,0.25)'}`,
        transform: hovered ? 'translateY(-2px)' : 'translateY(0)',
        boxShadow: hovered ? '0 0 20px rgba(37,99,235,0.12)' : 'none',
        transition: 'all 0.2s ease',
        flexShrink: 0,
        animation: `fadeSlideUp 0.${3 + index}s ease forwards`,
      }}
    >
      {/* Top row — make/model + plate */}
      <Box
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 14,
        }}
      >
        <Box style={{ flex: 1, paddingRight: 10 }}>
          <Text
            size="10px"
            fw={600}
            c="#444"
            tt="uppercase"
            style={{ letterSpacing: 2, marginBottom: 4 }}
          >
            {vehicle.make}
          </Text>
          <Text size="18px" fw={800} c="#f0f0f0" style={{ whiteSpace: 'nowrap', lineHeight: 1.1 }}>
            {vehicle.model}
          </Text>
        </Box>
        <Plate plate={vehicle.plate} state={vehicle.state} city={vehicle.city} />
      </Box>

      {/* Bottom row — badge + arrow button */}
      <Box style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Badge inGarage={vehicle.inGarage} />
        <Box
          onMouseDown={() => setPressed(true)}
          onMouseUp={() => setPressed(false)}
          onMouseLeave={() => setPressed(false)}
          onClick={() => onSelect(vehicle)}
          style={{
            width: 36,
            height: 36,
            borderRadius: '50%',
            background: pressed ? '#1d4ed8' : hovered ? '#2563eb' : 'rgba(37,99,235,0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transform: pressed ? 'scale(0.9)' : hovered ? 'scale(1.08)' : 'scale(1)',
            boxShadow: hovered ? '0 4px 18px rgba(37,99,235,0.5)' : 'none',
            transition: 'all 0.15s ease',
            border: '1px solid rgba(37,99,235,0.5)',
          }}
        >
          <Icon
            icon="solar:arrow-right-bold"
            width={16}
            height={16}
            style={{ color: 'white' }}
          ></Icon>
        </Box>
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
  return (
    <Box
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#0f0f0f',
        paddingTop: 10,
      }}
    >
      <style>{fadeSlideUp}</style>

      {/* Header */}
      <Box style={{ textAlign: 'center', paddingBottom: 16, flexShrink: 0 }}>
        <Box
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            marginBottom: 4,
          }}
        >
          <Box
            style={{
              width: 32,
              height: 32,
              borderRadius: 10,
              background: 'linear-gradient(135deg, #1d4ed8, #2563eb)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 12px rgba(37,99,235,0.4)',
            }}
          >
            <Icon
              icon="fluent-emoji-high-contrast:banana"
              width={20}
              height={20}
              color="white"
            ></Icon>
            {/* <IconCar size={17} color="white" /> */}
          </Box>
          <Text size="24px" fw={900} c="#f0f0f0" style={{ lineHeight: 1 }}>
            Valet
          </Text>
        </Box>
        <Text size="12px" c="#444">
          Your Vehicles
        </Text>
      </Box>

      {/* Vehicle list */}
      <div
        style={{
          flex: 1,
          overflowY: 'scroll',
          padding: '2px 16px 30px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          scrollbarWidth: 'thin',
          scrollbarColor: '#2a2a2a transparent',
        }}
      >
        {vehicles.length === 0 ? (
          <Box
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              marginTop: 150,
              gap: 12,
              paddingLeft: 20,
            }}
          >
            <Box
              style={{
                width: 52,
                height: 52,
                borderRadius: 16,
                background: 'rgba(37,99,235,0.08)',
                border: '1px solid rgba(37,99,235,0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon icon="solar:car-line" width={24} height={24} color="rgba(37,99,235,0.5)"></Icon>
              {/* <IconCar size={24} color="rgba(37,99,235,0.5)" /> */}
            </Box>
            <Text size="13px" c="#444" style={{ textAlign: 'center' }}>
              No vehicles found.
            </Text>
          </Box>
        ) : (
          vehicles.map((v, i) => (
            <VehicleCard key={v.id} vehicle={v} onSelect={onSelectVehicle} index={i} />
          ))
        )}
      </div>
    </Box>
  );
}
