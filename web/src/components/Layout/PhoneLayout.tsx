import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DndContext, DragEndEvent, useDraggable } from '@dnd-kit/core';
import { restrictToWindowEdges } from '@dnd-kit/modifiers';
import { Button, Paper, Slider, useComputedColorScheme } from '@mantine/core';
import { useViewportSize } from '@mantine/hooks';
import PhoneCallingPage from '../Apps/Phone/UI/PhoneCallingPage';
import type { LiveCallState } from '../Apps/Phone/phone.types';
import { useNuiEvent } from '../../hooks/useNuiEvent';
import { useLocales } from '../../providers/LocaleProvider';
import { PhoneDrawerProvider } from '../../providers/PhoneDrawerProvider';
import { PhoneModalProvider } from '../../providers/PhoneModalProvider';
import { useVisibility } from '../../providers/VisibilityProvider';
import { useBrightnessStore } from '../../stores/brightness';
import { subscribeLockScreen } from '../../stores/lockScreen';
import { setMessageUnreadFromChannels, setMessageUnreadTotal } from '../../stores/messageUnread';
import { removePhoneNotification } from '../../stores/notifications';
import { updatePhoneUiConfig, usePhoneUiConfigStore } from '../../stores/phoneUiConfig';
import { setStatusBarStyle } from '../../stores/statusBar';
import { useWallpaperStore } from '../../stores/wallpaper';
// import { debugData } from '../../utils/debugData';
import { fetchNui } from '../../utils/fetchNui';
import { isEnvBrowser } from '../../utils/misc';
import PhoneNotification from '../Notifications/PhoneNotification';
import HomeLayout from './Home/HomeLayout';
import Island from './Island/Island';
import LockScreen from './LockScreen/LockScreen';
import PhoneHeader from './PhoneHeader/PhoneHeader';
import SetupFlow from '../Setup/SetupFlow';
import classes from './PhoneLayout.module.css';

type DragPosition = {
  x: number;
  y: number;
};

type NotificationOpenIntent = {
  notificationId: string;
  appId: string | null;
};

type CallTargetData = {
  name?: string;
  number?: string;
  anonymous?: boolean;
};

type CallDataPayload = {
  InCall?: boolean;
  CallType?: 'incoming' | 'outgoing' | 'ongoing' | null;
  AnsweredCall?: boolean;
  TargetData?: CallTargetData;
};

type IncomingAlertPayload = {
  CallData?: CallTargetData;
  Canceled?: boolean;
  AnonymousCall?: boolean;
};

type MessageUnreadPayload = {
  total?: unknown;
  channels?: unknown;
};

const IDLE_CALL_STATE: LiveCallState = {
  mode: 'idle',
  name: '',
  number: '',
  time: 0,
  anonymous: false,
};

function getDisplayName(name: string | undefined, number: string, anonymous: boolean) {
  if (anonymous) return 'Anonymous';
  if (typeof name === 'string' && name.trim().length > 0) return name.trim();
  return number;
}

function toLiveStateFromCallData(payload: CallDataPayload): LiveCallState {
  const target = payload.TargetData ?? {};
  const number = typeof target.number === 'string' ? target.number : '';
  const anonymous = target.anonymous === true;
  const name = getDisplayName(
    typeof target.name === 'string' ? target.name : undefined,
    number,
    anonymous
  );

  if (payload.InCall !== true) {
    return IDLE_CALL_STATE;
  }

  if (payload.AnsweredCall === true || payload.CallType === 'ongoing') {
    return { mode: 'ongoing', name, number, time: 0, anonymous };
  }

  if (payload.CallType === 'incoming') {
    return { mode: 'incoming', name, number, time: 0, anonymous };
  }

  return { mode: 'outgoing', name, number, time: 0, anonymous };
}

// debugData([{ action: 'setPhonePosition', data: { isDraggable: true } }]);
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
const ViewPort_Padding = 2;
function DraggablePhone({
  position,
  isVisible,
  scale,
  onSavePosition,
  needsSetup,
  onSetupCompleted,
  isLocked,
  hasPassword,
  pinLength,
  onUnlockWithoutPassword,
  onUnlockWithPassword,
  isHomeEditMode,
  onHomeEditModeChange,
  onBannerNotificationOpen,
  onLockScreenNotificationOpen,
  onOpenCameraFromLockScreen,
  onToggleTorchFromLockScreen,
  forcedOpenAppId,
  onForcedOpenHandled,
  liveCall,
  onAnswerCall,
  onDeclineCall,
  onCancelOutgoingCall,
  onEndOngoingCall,
}: {
  position: DragPosition;
  isVisible: boolean;
  scale: number;
  onSavePosition: () => void;
  needsSetup: boolean;
  onSetupCompleted: () => void;
  isLocked: boolean;
  hasPassword: boolean;
  pinLength: number;
  onUnlockWithoutPassword: () => void;
  onUnlockWithPassword: (password: string) => boolean;
  isHomeEditMode: boolean;
  onHomeEditModeChange: (next: boolean) => void;
  onBannerNotificationOpen: (intent: NotificationOpenIntent) => void;
  onLockScreenNotificationOpen: (intent: { notificationId: string; appId: string }) => void;
  onOpenCameraFromLockScreen: () => void;
  onToggleTorchFromLockScreen: () => Promise<boolean>;
  forcedOpenAppId: string | null;
  onForcedOpenHandled: (opened: boolean) => void;
  liveCall: LiveCallState;
  onAnswerCall: () => void;
  onDeclineCall: () => void;
  onCancelOutgoingCall: () => void;
  onEndOngoingCall: () => void;
}) {
  const [canSetPhonePosition, setCanSetPhonePosition] = useState(false);
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: 'phone-layout',
    disabled: !canSetPhonePosition,
  });
  useNuiEvent<boolean>('setPhonePosition', (payload) => setCanSetPhonePosition(payload));
  const wrapperClassName =
    `${classes.phoneWrapper} ${isVisible ? classes.phonePopIn : classes.phonePopOut}`.trim();
  const style: React.CSSProperties = {
    transform: `translate3d(${transform?.x ?? 0}px, ${transform?.y ?? 0}px, 0) scale(${scale})`,
    cursor: canSetPhonePosition ? (isDragging ? 'grabbing' : 'grab') : 'default',
    transformOrigin: '50% 100%',
  };

  const { wallpaperSrc } = useWallpaperStore();
  const { brightness } = useBrightnessStore();
  return (
    <>
      {canSetPhonePosition && (
        <Button
          m={10}
          style={{ position: 'fixed', top: 0, right: 0, zIndex: 999999 }}
          onClick={() => {
            onSavePosition();
            setCanSetPhonePosition(false);
          }}
        >
          Set Position
        </Button>
      )}

      <div className={wrapperClassName} style={{ left: position.x, top: position.y }}>
        <div
          ref={setNodeRef}
          className={classes.container}
          style={style}
          {...listeners}
          {...attributes}
        >
          <img className={classes.phoneFrame} src="./img/white_frame.png" alt="frame" />
          <div
            className={classes.phoneContainer}
            style={{
              backgroundImage: `url(${wallpaperSrc})`,
              filter: `brightness(${brightness / 100})`,
            }}
          >
            <Island />
            <PhoneNotification onNotificationOpen={onBannerNotificationOpen} />
            <PhoneDrawerProvider className={classes.appLayer}>
              <PhoneModalProvider>
                {isLocked ? (
                  <>
                    <PhoneHeader />
                    <LockScreen
                      isVisible={isVisible}
                      hasPassword={hasPassword}
                      pinLength={pinLength}
                      onUnlockWithoutPassword={onUnlockWithoutPassword}
                      onUnlockWithPassword={onUnlockWithPassword}
                      onNotificationOpen={onLockScreenNotificationOpen}
                      onOpenCamera={onOpenCameraFromLockScreen}
                      onToggleTorch={onToggleTorchFromLockScreen}
                    />
                  </>
                ) : needsSetup ? (
                  <SetupFlow onCompleted={onSetupCompleted} />
                ) : (
                  <>
                    <PhoneHeader
                      isHomeEditMode={isHomeEditMode}
                      onDoneHomeEdit={() => onHomeEditModeChange(false)}
                    />
                    <HomeLayout
                      isEditMode={isHomeEditMode}
                      onEditModeChange={onHomeEditModeChange}
                      forcedOpenAppId={forcedOpenAppId}
                      onForcedOpenHandled={onForcedOpenHandled}
                    />
                  </>
                )}
              </PhoneModalProvider>
            </PhoneDrawerProvider>
            {liveCall.mode !== 'idle' ? (
              <PhoneCallingPage
                call={liveCall}
                onAnswer={onAnswerCall}
                onDecline={onDeclineCall}
                onCancel={onCancelOutgoingCall}
                onEnd={onEndOngoingCall}
              />
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}
export default function PhoneLayout() {
  const { locale } = useLocales();
  const { visible, setVisible, displayVisible } = useVisibility();
  const { phonePosition: persistedPhonePosition, homePassword, setupFinished } =
    usePhoneUiConfigStore();
  const { width: viewportW, height: viewportH } = useViewportSize();
  const [phonePosition, setPhonePosition] = useState<DragPosition>(persistedPhonePosition);
  const [size, setSize] = useState({ w: 329, h: 680 });
  const [phoneScale, setPhoneScale] = useState(1.1);
  const [isHomeEditMode, setIsHomeEditMode] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [liveCall, setLiveCall] = useState<LiveCallState>(IDLE_CALL_STATE);
  const [pendingQuickOpenAppId, setPendingQuickOpenAppId] = useState<string | null>(null);
  const [pendingNotificationOpen, setPendingNotificationOpen] = useState<{
    notificationId: string;
    appId: string;
  } | null>(null);
  const measureRef = useRef<HTMLDivElement | null>(null);
  const torchEnabledRef = useRef(false);
  const requiredPassword = homePassword.trim();
  const isPasswordEnabled = requiredPassword.length > 0;
  const pinLength = requiredPassword.length > 0 ? requiredPassword.length : 6;
  const needsSetup = !setupFinished;
  const isLocked = !needsSetup && !isUnlocked;

  useEffect(() => {
    setPhonePosition(persistedPhonePosition);
  }, [persistedPhonePosition.x, persistedPhonePosition.y]);

  useLayoutEffect(() => {
    const el = measureRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize({ w: r.width, h: r.height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
  const handleDragEnd = ({ active, delta }: DragEndEvent) => {
    if (active.id !== 'phone-layout') return;
    const scaledW = size.w * phoneScale;
    const scaledH = size.h * phoneScale;
    setPhonePosition((prev) => ({
      x: clamp(prev.x + delta.x, ViewPort_Padding, viewportW - scaledW - ViewPort_Padding),
      y: clamp(prev.y + delta.y, ViewPort_Padding, viewportH - scaledH - ViewPort_Padding),
    }));
  };
  useEffect(() => {
    if (!visible) {
      setIsHomeEditMode(false);
      setIsUnlocked(false);
      setPendingQuickOpenAppId(null);
      setPendingNotificationOpen(null);
    }
  }, [visible]);

  useEffect(() => {
    return subscribeLockScreen(() => {
      setIsHomeEditMode(false);
      setIsUnlocked(false);
      setPendingQuickOpenAppId(null);
      setPendingNotificationOpen(null);
    });
  }, []);

  useEffect(() => {
    if (isLocked) {
      setIsHomeEditMode(false);
    }
  }, [isLocked]);

  useNuiEvent<CallDataPayload>('SetupHomeCall', (payload) => {
    if (!payload || typeof payload !== 'object') {
      setLiveCall(IDLE_CALL_STATE);
      return;
    }

    const next = toLiveStateFromCallData(payload);
    setLiveCall((current) => {
      if (next.mode === 'ongoing' && current.mode === 'ongoing') {
        return { ...next, time: current.time };
      }
      return next;
    });
  });

  useNuiEvent<CallDataPayload>('AnswerCall', (payload) => {
    if (!payload || typeof payload !== 'object') {
      return;
    }

    setLiveCall((current) => {
      const next = toLiveStateFromCallData(payload);
      return { ...next, mode: 'ongoing', time: current.time };
    });
  });

  useNuiEvent<{ Time?: number; Name?: string }>('UpdateCallTime', (payload) => {
    if (!payload || typeof payload !== 'object') return;
    const time = Number(payload.Time);

    setLiveCall((current) => {
      if (current.mode === 'idle') return current;

      return {
        ...current,
        mode: 'ongoing',
        time: Number.isFinite(time) && time >= 0 ? time : current.time,
        name:
          typeof payload.Name === 'string' && payload.Name.trim().length > 0
            ? payload.Name
            : current.name,
      };
    });
  });

  useNuiEvent<IncomingAlertPayload>('IncomingCallAlert', (payload) => {
    if (!payload || typeof payload !== 'object') return;

    if (payload.Canceled === true) {
      setLiveCall((current) => {
        if (current.mode === 'incoming' || current.mode === 'outgoing') {
          return IDLE_CALL_STATE;
        }

        return current;
      });
      return;
    }

    const callData = payload.CallData ?? {};
    const number = typeof callData.number === 'string' ? callData.number : '';
    const anonymous = payload.AnonymousCall === true || callData.anonymous === true;
    const name = getDisplayName(
      typeof callData.name === 'string' ? callData.name : undefined,
      number,
      anonymous
    );

    setLiveCall({
      mode: 'incoming',
      name,
      number,
      time: 0,
      anonymous,
    });
  });

  useNuiEvent('CancelOutgoingCall', () => {
    setLiveCall(IDLE_CALL_STATE);
  });

  useNuiEvent('CancelOngoingCall', () => {
    setLiveCall(IDLE_CALL_STATE);
  });

  useNuiEvent<MessageUnreadPayload>('message:unreadUpdate', (payload) => {
    if (!payload || typeof payload !== 'object') return;

    if (Array.isArray(payload.channels)) {
      setMessageUnreadFromChannels(payload.channels as any);
      return;
    }

    if (payload.total !== undefined) {
      setMessageUnreadTotal(payload.total);
    }
  });

  const savePosition = () => {
    updatePhoneUiConfig({
      phonePosition: {
        x: phonePosition.x,
        y: phonePosition.y,
      },
    });
  };
  const computedColorScheme = useComputedColorScheme('light', { getInitialValueInEffect: true });
  useEffect(() => {
    setStatusBarStyle(computedColorScheme === 'dark' ? 'dark' : 'light');
  }, [computedColorScheme]);

  const unlockWithoutPassword = () => {
    if (isPasswordEnabled) return;
    setIsUnlocked(true);
  };

  const unlockWithPassword = (attempt: string) => {
    const ok = isPasswordEnabled && attempt === requiredPassword;
    if (ok) {
      setIsUnlocked(true);
    }
    return ok;
  };

  const normalizeAppId = (appId: string | null): string | null => {
    if (typeof appId !== 'string') return null;
    const normalized = appId.trim().toLowerCase();
    return normalized.length > 0 ? normalized : null;
  };

  const queueNotificationOpen = useCallback((notificationId: string, appId: string | null) => {
    const normalizedAppId = normalizeAppId(appId);
    if (!normalizedAppId) return;

    setPendingNotificationOpen({
      notificationId,
      appId: normalizedAppId,
    });
  }, []);

  const handleBannerNotificationOpen = useCallback(
    (intent: NotificationOpenIntent) => {
      if (isLocked && isPasswordEnabled) return;

      queueNotificationOpen(intent.notificationId, intent.appId);

      if (isLocked && !isPasswordEnabled) {
        setIsUnlocked(true);
      }
    },
    [isLocked, isPasswordEnabled, queueNotificationOpen]
  );

  const handleLockScreenNotificationOpen = useCallback(
    (intent: { notificationId: string; appId: string }) => {
      queueNotificationOpen(intent.notificationId, intent.appId);
    },
    [queueNotificationOpen]
  );

  const handleForcedOpenHandled = useCallback((opened: boolean) => {
    setPendingQuickOpenAppId(null);
    setPendingNotificationOpen((prev) => {
      if (prev && opened) {
        removePhoneNotification(prev.notificationId);
      }
      return null;
    });
  }, []);

  const handleOpenCameraFromLockScreen = useCallback(() => {
    setPendingQuickOpenAppId('camera');
    setIsUnlocked(true);
  }, []);

  const handleSetupCompleted = useCallback(() => {
    setIsUnlocked(true);
    setPendingQuickOpenAppId(null);
    setPendingNotificationOpen(null);
  }, []);

  const handleToggleTorchFromLockScreen = useCallback(async () => {
    const desired = !torchEnabledRef.current;
    try {
      const response = await fetchNui<{ ok?: boolean; enabled?: boolean }>(
        'lockScreen:toggleTorch',
        { enabled: desired },
        { ok: true, enabled: desired }
      );
      torchEnabledRef.current = !!response?.enabled;
      return torchEnabledRef.current;
    } catch {
      torchEnabledRef.current = desired;
      return torchEnabledRef.current;
    }
  }, []);

  const answerIncomingCall = useCallback(async () => {
    await fetchNui('AnswerCall', {}, 'ok').catch(() => null);
    setLiveCall((current) => (current.mode === 'idle' ? current : { ...current, mode: 'ongoing' }));
  }, []);

  const declineIncomingCall = useCallback(async () => {
    await fetchNui('DenyIncomingCall', {}, 'ok').catch(() => null);
    setLiveCall(IDLE_CALL_STATE);
  }, []);

  const cancelOutgoingCall = useCallback(async () => {
    await fetchNui('CancelOutgoingCall', {}, 'ok').catch(() => null);
    setLiveCall(IDLE_CALL_STATE);
  }, []);

  const endOngoingCall = useCallback(async () => {
    await fetchNui('CancelOngoingCall', {}, 'ok').catch(() => null);
    setLiveCall(IDLE_CALL_STATE);
  }, []);

  return (
    <div className={classes.overflowWrapper} data-locale={locale}>
      {isEnvBrowser() && (
        <>
          <Button
            size="xs"
            style={{ position: 'fixed', top: 10, left: 10, zIndex: 999999 }}
            onClick={() => setVisible(!visible)}
          >
            {visible ? 'Hide Phone' : 'Show Phone'}
          </Button>

          <div style={{ position: 'absolute', top: 50, left: 10, zIndex: 999999, width: 220 }}>
            <Paper withBorder p="md" shadow="lg">
              <Slider
                value={Math.round(phoneScale * 100)}
                onChange={(v) => setPhoneScale(v / 100)}
                min={80}
                max={110}
                label={(v) => `${v}%`}
                marks={[{ value: 80 }, { value: 90 }, { value: 100 }, { value: 110 }]}
              />
            </Paper>
          </div>
        </>
      )}

      <DndContext modifiers={[restrictToWindowEdges]} onDragEnd={handleDragEnd}>
        <div
          ref={measureRef}
          className={classes.container}
          style={{ position: 'fixed', pointerEvents: 'none', opacity: 0 }}
        >
          <img className={classes.phoneFrame} src="./img/white_frame.png" alt="" />
          <div className={classes.phoneContainer} />
        </div>

        <DraggablePhone
          position={phonePosition}
          isVisible={displayVisible}
          scale={phoneScale}
          onSavePosition={savePosition}
          needsSetup={needsSetup}
          onSetupCompleted={handleSetupCompleted}
          isLocked={isLocked}
          hasPassword={isPasswordEnabled}
          pinLength={pinLength}
          onUnlockWithoutPassword={unlockWithoutPassword}
          onUnlockWithPassword={unlockWithPassword}
          isHomeEditMode={isHomeEditMode}
          onHomeEditModeChange={setIsHomeEditMode}
          onBannerNotificationOpen={handleBannerNotificationOpen}
          onLockScreenNotificationOpen={handleLockScreenNotificationOpen}
          onOpenCameraFromLockScreen={handleOpenCameraFromLockScreen}
          onToggleTorchFromLockScreen={handleToggleTorchFromLockScreen}
          forcedOpenAppId={pendingQuickOpenAppId ?? pendingNotificationOpen?.appId ?? null}
          onForcedOpenHandled={handleForcedOpenHandled}
          liveCall={liveCall}
          onAnswerCall={() => void answerIncomingCall()}
          onDeclineCall={() => void declineIncomingCall()}
          onCancelOutgoingCall={() => void cancelOutgoingCall()}
          onEndOngoingCall={() => void endOngoingCall()}
        />
      </DndContext>
    </div>
  );
}
