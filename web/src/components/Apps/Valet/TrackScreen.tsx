// import { IconX, IconMapPin } from '@tabler/icons-react';
import { Icon } from '@iconify/react';
import { Box, Button, Text } from '@mantine/core';
import { fetchNui } from '../../../utils/fetchNui';

const slideUpKeyframes = `
  @keyframes slideUp {
    from { transform: translateY(100%); opacity: 0; }
    to   { transform: translateY(0%);   opacity: 1; }
  }
  @keyframes fadeIn {
    from { opacity: 0; }
    to   { opacity: 1; }
  }
`;

interface TrackScreenProps {
  plate: string;
  model: string;
  onClose: () => void;
}

export default function TrackScreen({ plate, model, onClose }: TrackScreenProps) {
  const handleSetWaypoint = async () => {
    await fetchNui('trackVehicle', { plate }, {}).catch(() => null);
    onClose();
  };

  return (
    <>
      <style>{slideUpKeyframes}</style>

      {/* Backdrop */}
      <Box
        onClick={onClose}
        style={{
          position: 'absolute',
          inset: 0,
          background: 'rgba(0,0,0,0.5)',
          zIndex: 10,
          animation: 'fadeIn 0.25s ease forwards',
        }}
      />

      {/* Drawer */}
      <Box
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          background: '#1a1a1a',
          borderRadius: '24px 24px 0 0',
          padding: '20px 20px 32px 20px',
          zIndex: 11,
          boxShadow: '0 -8px 40px rgba(0,0,0,0.5)',
          animation: 'slideUp 0.35s cubic-bezier(0.32, 0.72, 0, 1) forwards',
        }}
      >
        {/* Header */}
        <Box
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 20,
          }}
        >
          <Text size="18px" fw={800} c="#f0f0f0">
            📍 Track Vehicle
          </Text>
          <Box
            onClick={onClose}
            style={{
              width: 28,
              height: 28,
              borderRadius: '50%',
              background: '#2a2a2a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <Icon icon="material-symbols:close-rounded" width={14} height={14} color="#888"></Icon>
            {/* <IconX size={14} color="#888" /> */}
          </Box>
        </Box>

        {/* Vehicle info row */}
        <Box
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            background: '#242424',
            borderRadius: 12,
            padding: '12px 14px',
            marginBottom: 20,
            border: '1px solid #2e2e2e',
          }}
        >
          <Box
            style={{
              width: 42,
              height: 42,
              borderRadius: 10,
              background: 'linear-gradient(135deg, #1e3a8a, #2563eb)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              gap: 2,
            }}
          >
            <Icon
              icon="material-symbols:location-on-rounded"
              width={16}
              height={16}
              color="white"
            ></Icon>
            {/* <IconMapPin size={16} color="white" /> */}
            <Text size="6px" fw={900} c="white" style={{ letterSpacing: 1 }}>
              LOCATE
            </Text>
          </Box>
          <Box>
            <Text size="10px" c="#555" fw={600} tt="uppercase" style={{ letterSpacing: 1 }}>
              Tracking Vehicle
            </Text>
            <Text size="14px" c="#f0f0f0" fw={700}>
              {model}
            </Text>
            <Text size="10px" c="#2563eb" fw={600}>
              {plate}
            </Text>
          </Box>
        </Box>

        {/* Fee-style info rows */}
        <Box style={{ marginBottom: 16 }}>
          <Box style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
            <Text size="13px" c="#888">
              Status
            </Text>
            <Text size="13px" c="#f0f0f0">
              Outside Garage
            </Text>
          </Box>
          <Box style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
            <Text size="13px" c="#888">
              Plate
            </Text>
            <Text size="13px" c="#f0f0f0">
              {plate}
            </Text>
          </Box>

          {/* Divider */}
          <Box style={{ height: 1, background: '#2a2a2a', marginBottom: 14 }} />

          <Box style={{ display: 'flex', justifyContent: 'space-between' }}>
            <Text size="15px" fw={800} c="#f0f0f0">
              Vehicle
            </Text>
            <Text size="15px" fw={800} c="#f0f0f0">
              {model}
            </Text>
          </Box>
        </Box>

        {/* Set Waypoint Button */}
        <Button
          fullWidth
          onClick={handleSetWaypoint}
          leftSection={
            <Icon icon="material-symbols:location-on-rounded" width={16} height={16}></Icon>
            // <IconMapPin size={16} />
          }
          style={{
            background: '#2563eb',
            borderRadius: 14,
            height: 50,
            fontSize: 15,
            fontWeight: 700,
            border: 'none',
            boxShadow: '0 4px 20px rgba(37,99,235,0.35)',
          }}
        >
          Set Waypoint
        </Button>
      </Box>
    </>
  );
}
