import { Icon } from '@iconify/react';
import { Box, Text, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { lpx } from '../../../theme/theme';

const DELIVERY_FEE = 120;
const VAT = 2;
const TOTAL = DELIVERY_FEE + VAT;

interface PaymentScreenProps {
  playerName: string;
  onClose: () => void;
  onConfirm: () => void;
  loading: boolean;
  error: string | null;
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
  error,
}: PaymentScreenProps) {
  const { t } = useLocales();
  return (
    <>
      <style>{slideUpKeyframes}</style>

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

      <Box
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          background: '#1a1a1a',
          borderRadius: 'calc(24 * var(--lpx)) calc(24 * var(--lpx)) 0 0',
          padding:
            'calc(20 * var(--lpx)) calc(20 * var(--lpx)) calc(32 * var(--lpx)) calc(20 * var(--lpx))',
          zIndex: 11,
          boxShadow: '0 calc(-8 * var(--lpx)) calc(40 * var(--lpx)) rgba(0,0,0,0.5)',
          animation: 'slideUp 0.35s cubic-bezier(0.32, 0.72, 0, 1) forwards',
        }}
      >
        <Box
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: lpx(20),
          }}
        >
          <Text size="18px" fw={800} c="#f0f0f0">
            {t('valet.pay')}
          </Text>
          <UnstyledButton
            onClick={onClose}
            disabled={loading}
            aria-label={t('common.close')}
            style={{
              width: lpx(28),
              height: lpx(28),
              borderRadius: '50%',
              background: '#2a2a2a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <Icon icon="solar:close-circle-bold" style={{ width: lpx(14), height: lpx(14) }} />
          </UnstyledButton>
        </Box>

        <Box
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: lpx(12),
            background: '#242424',
            borderRadius: lpx(12),
            padding: 'calc(12 * var(--lpx)) calc(14 * var(--lpx))',
            marginBottom: lpx(20),
            border: 'calc(1 * var(--lpx)) solid #2e2e2e',
          }}
        >
          <Box
            style={{
              width: lpx(42),
              height: lpx(42),
              borderRadius: lpx(10),
              background: 'linear-gradient(135deg, #1e3a8a, #2563eb)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              gap: lpx(2),
            }}
          >
            <Icon icon="solar:building-bank-bold" style={{ width: lpx(24), height: lpx(24) }} />
            <Text size="6px" fw={900} c="white" style={{ letterSpacing: lpx(1) }}>
              {t('valet.syBank')}
            </Text>
          </Box>

          <Box>
            <Text size="10px" c="#555" fw={600} tt="uppercase" style={{ letterSpacing: lpx(1) }}>
              {t('valet.fromBankAccount')}
            </Text>
            <Text size="14px" c="#f0f0f0" fw={700}>
              {playerName}
            </Text>
            <Text size="10px" c="#2563eb" fw={600}>
              {t('valet.syBank')}
            </Text>
          </Box>
        </Box>

        <Box style={{ marginBottom: lpx(16) }}>
          <Box
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginBottom: lpx(10),
            }}
          >
            <Text size="13px" c="#888">
              {t('valet.deliveryFee')}
            </Text>
            <Text size="13px" c="#f0f0f0">
              ${DELIVERY_FEE}.00
            </Text>
          </Box>
          <Box
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginBottom: lpx(14),
            }}
          >
            <Text size="13px" c="#888">
              {t('valet.vat')}
            </Text>
            <Text size="13px" c="#f0f0f0">
              ${VAT}.00
            </Text>
          </Box>

          <Box style={{ height: lpx(1), background: '#2a2a2a', marginBottom: lpx(14) }} />

          <Box style={{ display: 'flex', justifyContent: 'space-between' }}>
            <Text size="15px" fw={800} c="#f0f0f0">
              {t('valet.total')}
            </Text>
            <Text size="15px" fw={800} c="#f0f0f0">
              ${TOTAL}.00
            </Text>
          </Box>
        </Box>

        {error && (
          <Text size="sm" c="red.4" mb="sm" role="alert">
            {error}
          </Text>
        )}
        <UnstyledButton
          onClick={onConfirm}
          disabled={loading}
          w="100%"
          style={{
            background: loading ? '#1d4ed8' : '#2563eb',
            borderRadius: lpx(14),
            padding: 'calc(15 * var(--lpx)) 0',
            textAlign: 'center',
            cursor: loading ? 'not-allowed' : 'pointer',
            opacity: loading ? 0.7 : 1,
            transition: 'all 0.18s ease',
          }}
        >
          <Text size="15px" fw={700} c="white">
            {loading ? t('valet.processing') : t('valet.confirmAndPay')}
          </Text>
        </UnstyledButton>
      </Box>
    </>
  );
}
