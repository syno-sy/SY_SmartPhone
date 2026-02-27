// import { IconX, IconBuildingBank } from '@tabler/icons-react';
import { Icon } from '@iconify/react';
import { Box, Text } from '@mantine/core';

const DELIVERY_FEE = 120;
const VAT = 2;
const TOTAL = DELIVERY_FEE + VAT;

interface PaymentScreenProps {
  playerName: string;
  onClose: () => void;
  onConfirm: () => void;
  loading: boolean;
}

const slideUpKeyframes = `
  @keyframes slideUp {
    from {
      transform: translateY(100%);
      opacity: 0;
    }
    to {
      transform: translateY(0%);
      opacity: 1;
    }
  }

  @keyframes fadeIn {
    from { opacity: 0; }
    to   { opacity: 1; }
  }
`;

export default function PaymentScreen({
  playerName,
  onClose,
  onConfirm,
  loading,
}: PaymentScreenProps) {
  return (
    <>
      {/* Inject keyframes */}
      <style>{slideUpKeyframes}</style>

      {/* Backdrop — fades in */}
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

      {/* Drawer — slides up */}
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
            💳 Pay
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
            <Icon icon={'material-symbols:close-rounded'} width={16} height={16}></Icon>
            {/* <IconX size={14} color="#888" /> */}
          </Box>
        </Box>

        {/* Bank Account Row */}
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
          {/* SY-Bank Logo Box */}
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
            <Icon icon="material-symbols:bank-rounded" width={16} height={16}></Icon>
            {/* <IconBuildingBank size={16} color="white" /> */}
            <Text size="6px" fw={900} c="white" style={{ letterSpacing: 1 }}>
              SY-BANK
            </Text>
          </Box>

          <Box>
            <Text size="10px" c="#555" fw={600} tt="uppercase" style={{ letterSpacing: 1 }}>
              From Your Bank Account
            </Text>
            <Text size="14px" c="#f0f0f0" fw={700}>
              {playerName}
            </Text>
            <Text size="10px" c="#2563eb" fw={600}>
              SY-Bank
            </Text>
          </Box>
        </Box>

        {/* Fee Breakdown */}
        <Box style={{ marginBottom: 16 }}>
          <Box
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginBottom: 10,
            }}
          >
            <Text size="13px" c="#888">
              Delivery Fee
            </Text>
            <Text size="13px" c="#f0f0f0">
              ${DELIVERY_FEE}.00
            </Text>
          </Box>
          <Box
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginBottom: 14,
            }}
          >
            <Text size="13px" c="#888">
              VAT
            </Text>
            <Text size="13px" c="#f0f0f0">
              ${VAT}.00
            </Text>
          </Box>

          {/* Divider */}
          <Box style={{ height: 1, background: '#2a2a2a', marginBottom: 14 }} />

          <Box style={{ display: 'flex', justifyContent: 'space-between' }}>
            <Text size="15px" fw={800} c="#f0f0f0">
              Total
            </Text>
            <Text size="15px" fw={800} c="#f0f0f0">
              ${TOTAL}.00
            </Text>
          </Box>
        </Box>

        {/* Confirm & Pay Button */}
        <Box
          onClick={loading ? undefined : onConfirm}
          style={{
            background: loading ? '#1d4ed8' : '#2563eb',
            borderRadius: 14,
            padding: '15px 0',
            textAlign: 'center',
            cursor: loading ? 'not-allowed' : 'pointer',
            opacity: loading ? 0.7 : 1,
            transition: 'all 0.18s ease',
          }}
        >
          <Text size="15px" fw={700} c="white">
            {loading ? 'Processing...' : 'Confirm & Pay'}
          </Text>
        </Box>
      </Box>
    </>
  );
}
