import { useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { Box, Button, Text } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { lpx } from '../../../theme/theme';
import { fetchNui } from '../../../utils/fetchNui';
import { notifyAction } from '../../../utils/notify';
import { BackButton } from '../../PillButton/PillButton';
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
        border: 'calc(1.5 * var(--lpx)) solid rgba(37,99,235,0.3)',
        borderRadius: lpx(16),
        padding: 'calc(12 * var(--lpx)) calc(32 * var(--lpx))',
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
            width: lpx(7),
            height: lpx(7),
            borderRadius: '50%',
            background: 'white',
            boxShadow: '0 0 calc(6 * var(--lpx)) rgba(255,255,255,0.6)',
            ...pos,
          }}
        />
      ))}
      <Text
        ff={mono}
        size="9px"
        c="rgba(255,255,255,0.4)"
        style={{ letterSpacing: lpx(3), lineHeight: 1.4, fontStyle: 'italic' }}
      >
        {state}
      </Text>
      <Text
        ff={mono}
        fw={900}
        size="26px"
        c="white"
        style={{ letterSpacing: lpx(4), lineHeight: 1.15 }}
      >
        {plate}
      </Text>
      <Text
        ff={mono}
        size="8px"
        c="rgba(255,255,255,0.4)"
        style={{ letterSpacing: lpx(2), lineHeight: 1.4, fontStyle: 'italic' }}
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
    <Box style={{ display: 'flex', flexDirection: 'column', gap: lpx(6) }}>
      <Box style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Box style={{ display: 'flex', alignItems: 'center', gap: lpx(7) }}>
          <Box
            style={{
              width: lpx(24),
              height: lpx(24),
              borderRadius: lpx(7),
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
      <Box
        style={{ height: lpx(3), background: '#222', borderRadius: lpx(99), overflow: 'hidden' }}
      >
        <Box
          style={{
            height: '100%',
            width: `${barValue}%`,
            background: color,
            borderRadius: lpx(99),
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
  const { t } = useLocales();
  const [showPayment, setShowPayment] = useState(false);
  const [showTrack, setShowTrack] = useState(false);
  const [loading, setLoading] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const pendingPayment = useRef(false);

  const bodyHealth = vehicle.bodyHealth ?? 0;
  const engineHealth = vehicle.engineHealth ?? 0;
  const fuel = vehicle.fuel ?? 0;

  const handleConfirmPay = async () => {
    if (pendingPayment.current) return;
    pendingPayment.current = true;
    setLoading(true);
    setPaymentError(null);
    try {
      const response = await fetchNui<{ ok: boolean; error?: string }>(
        'requestVehicle',
        { plate: vehicle.plate },
        { ok: true }
      );
      if (response?.ok === true) {
        notifyAction('valet', t('valet.title'), t('valet.requested'));
        setShowPayment(false);
      } else {
        setPaymentError(t(response?.error || 'valet.requestFailed'));
      }
    } catch {
      setPaymentError(t('valet.requestFailed'));
    } finally {
      pendingPayment.current = false;
      setLoading(false);
    }
  };

  return (
    <Box
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        padding: '0 0 calc(24 * var(--lpx)) 0',
        boxSizing: 'border-box',
        position: 'relative',
        overflow: 'hidden',
        background: '#0f0f0f',
      }}
    >
      <Box
        style={{
          display: 'flex',
          alignItems: 'center',
          padding: '0 calc(16 * var(--lpx))',
          marginBottom: lpx(20),
          position: 'relative',
        }}
      >
        <BackButton onClick={() => onBack()} />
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
            {t('valet.vehicleDetails')}
          </Text>
        </Box>
      </Box>

      <Box
        style={{
          margin: '0 calc(16 * var(--lpx)) calc(14 * var(--lpx)) calc(16 * var(--lpx))',
          background: '#161616',
          borderRadius: lpx(20),
          padding: 'calc(18 * var(--lpx))',
          border: 'calc(1.5 * var(--lpx)) solid rgba(37,99,235,0.25)',
        }}
      >
        <Box style={{ marginBottom: lpx(14) }}>
          <Text
            size="10px"
            fw={600}
            c="#444"
            tt="uppercase"
            style={{ letterSpacing: lpx(2), marginBottom: lpx(3) }}
          >
            {vehicle.make}
          </Text>
          <Text size="22px" fw={800} c="#f0f0f0" style={{ lineHeight: 1.1 }}>
            {vehicle.model}
          </Text>
        </Box>

        <Box style={{ display: 'flex', justifyContent: 'center', marginBottom: lpx(14) }}>
          <Plate plate={vehicle.plate} state={vehicle.state} city={vehicle.city} />
        </Box>

        <Box style={{ display: 'flex', justifyContent: 'center' }}>
          <Box
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: lpx(6),
              background: 'rgba(37,99,235,0.08)',
              borderRadius: lpx(20),
              padding: 'calc(5 * var(--lpx)) calc(14 * var(--lpx))',
              border: 'calc(1 * var(--lpx)) solid rgba(37,99,235,0.25)',
            }}
          >
            <Box
              style={{
                width: lpx(6),
                height: lpx(6),
                borderRadius: '50%',
                background: 'white',
                boxShadow: '0 0 calc(5 * var(--lpx)) rgba(255,255,255,0.7)',
              }}
            />
            <Text size="12px" fw={600} c="white">
              {vehicle.inGarage ? t('valet.inGarage') : t('valet.outside')}
            </Text>
          </Box>
        </Box>
      </Box>

      <Box
        style={{
          margin: '0 calc(16 * var(--lpx)) calc(14 * var(--lpx)) calc(16 * var(--lpx))',
          background: '#161616',
          borderRadius: lpx(20),
          padding: 'calc(18 * var(--lpx))',
          border: 'calc(1.5 * var(--lpx)) solid rgba(37,99,235,0.25)',
          display: 'flex',
          flexDirection: 'column',
          gap: lpx(14),
        }}
      >
        <Text size="11px" fw={600} c="#444" tt="uppercase" style={{ letterSpacing: lpx(2) }}>
          {t('valet.vehicleStats')}
        </Text>
        <StatRow
          icon={<Icon icon="solar:shield-bold" style={{ width: lpx(12), height: lpx(12) }} />}
          label={t('valet.bodyHealth')}
          value={`${bodyHealth}%`}
          color="#e74c3c"
          barValue={bodyHealth}
        />
        <StatRow
          icon={<Icon icon="tabler:engine-filled" style={{ width: lpx(12), height: lpx(12) }} />}
          label={t('valet.engine')}
          value={`${engineHealth}%`}
          color="#f59e0b"
          barValue={engineHealth}
        />
        <StatRow
          icon={<Icon icon="maki:fuel" style={{ width: lpx(12), height: lpx(12) }} />}
          label={t('valet.fuel')}
          value={`${fuel}%`}
          color="#22c55e"
          barValue={fuel}
        />
      </Box>

      <Box style={{ padding: '0 calc(16 * var(--lpx))', marginTop: 'auto' }}>
        <Button
          fullWidth
          onClick={() => {
            if (vehicle.inGarage) {
              setPaymentError(null);
              setShowPayment(true);
            } else setShowTrack(true);
          }}
          leftSection={
            vehicle.inGarage ? (
              <Icon icon="solar:car-bold" style={{ width: lpx(16), height: lpx(16) }} />
            ) : (
              <Icon icon="solar:map-point-add-bold" style={{ width: lpx(16), height: lpx(16) }} />
            )
          }
          style={{
            background: 'linear-gradient(135deg, #1d4ed8, #2563eb)',
            borderRadius: lpx(14),
            height: lpx(50),
            fontSize: lpx(15),
            fontWeight: 700,
            border: 'none',
            boxShadow: '0 calc(4 * var(--lpx)) calc(20 * var(--lpx)) rgba(37,99,235,0.35)',
          }}
        >
          {vehicle.inGarage ? t('valet.requestVehicle') : t('valet.trackVehicle')}
        </Button>
      </Box>

      {showPayment && (
        <PaymentScreen
          playerName={playerName}
          onClose={() => {
            if (!pendingPayment.current) setShowPayment(false);
          }}
          onConfirm={() => void handleConfirmPay()}
          loading={loading}
          error={paymentError}
        />
      )}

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
