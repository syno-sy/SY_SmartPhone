import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DndContext, DragEndEvent, useDraggable } from '@dnd-kit/core';
import { restrictToWindowEdges } from '@dnd-kit/modifiers';
import { Button, Paper, Slider, useComputedColorScheme } from '@mantine/core';
import { useViewportSize } from '@mantine/hooks';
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
import type { LiveCallState } from '../Apps/Phone/phone.types';
import PhoneCallingPage from '../Apps/Phone/UI/PhoneCallingPage';
import PhoneNotification from '../Notifications/PhoneNotification';
import SetupFlow from '../Setup/SetupFlow';
import HomeLayout from './Home/HomeLayout';
import Island from './Island/Island';
import LockScreen from './LockScreen/LockScreen';
import PhoneHeader from './PhoneHeader/PhoneHeader';
import classes from './PhoneLayout.module.css';

type DragPosition = {
  x: number;
  y: number;
};

/** Normalized position 0–1 (0=left/top, 1=right/bottom) */
type NormalizedPosition = { x: number; y: number };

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
const VIEWPORT_PADDING = 2;

/**
 * Convert normalized (0–1) to pixel position.
 * 0 = left/top edge, 1 = right/bottom edge of available area.
 */
function normalizedToPixels(
  norm: NormalizedPosition,
  size: { w: number; h: number },
  scale: number,
  viewportW: number,
  viewportH: number,
  padding: number
): DragPosition {
  const scaledW = size.w * scale;
  const scaledH = size.h * scale;
  const rangeX = Math.max(0, viewportW - 2 * padding - scaledW);
  const rangeY = Math.max(0, viewportH - 2 * padding - scaledH);
  const visualLeft = padding + norm.x * rangeX;
  const visualTop = padding + norm.y * rangeY;
  return {
    x: visualLeft - (size.w - scaledW) / 2,
    y: visualTop - size.h + scaledH,
  };
}

/**
 * Convert pixel position to normalized (0–1).
 */
function pixelsToNormalized(
  pos: DragPosition,
  size: { w: number; h: number },
  scale: number,
  viewportW: number,
  viewportH: number,
  padding: number
): NormalizedPosition {
  const scaledW = size.w * scale;
  const scaledH = size.h * scale;
  const rangeX = Math.max(1, viewportW - 2 * padding - scaledW);
  const rangeY = Math.max(1, viewportH - 2 * padding - scaledH);
  const visualLeft = pos.x + (size.w - scaledW) / 2;
  const visualTop = pos.y + size.h - scaledH;
  return {
    x: clamp((visualLeft - padding) / rangeX, 0, 1),
    y: clamp((visualTop - padding) / rangeY, 0, 1),
  };
}

/**
 * With transform-origin 50% 100%, the phone scales from bottom-center.
 * Visual top-left = (position.x + (size.w - scaledW)/2, position.y + size.h - scaledH)
 * Visual size = (scaledW, scaledH)
 */
function clampPhonePosition(
  position: DragPosition,
  delta: { x: number; y: number },
  size: { w: number; h: number },
  scale: number,
  viewportW: number,
  viewportH: number,
  padding: number
): DragPosition {
  const scaledW = size.w * scale;
  const scaledH = size.h * scale;
  const minX = padding - (size.w - scaledW) / 2;
  const maxX = viewportW - padding - (size.w + scaledW) / 2;
  const minY = padding - size.h + scaledH;
  const maxY = viewportH - padding - size.h;

  return {
    x: clamp(position.x + delta.x, minX, maxX),
    y: clamp(position.y + delta.y, minY, maxY),
  };
}
function DraggablePhone({
  position,
  isVisible,
  isPeekMode,
  peekExiting,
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
  callUiExpanded,
  onExpandCall,
  onAnswerCall,
  onDeclineCall,
  onCancelOutgoingCall,
  onEndOngoingCall,
}: {
  position: DragPosition;
  isVisible: boolean;
  isPeekMode: boolean;
  peekExiting: boolean;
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
  callUiExpanded: boolean;
  onExpandCall: () => void;
  onAnswerCall: () => void;
  onDeclineCall: () => void;
  onCancelOutgoingCall: () => void;
  onEndOngoingCall: () => void;
}) {
  const { t } = useLocales();
  const [canSetPhonePosition, setCanSetPhonePosition] = useState(false);
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: 'phone-layout',
    disabled: !canSetPhonePosition,
  });
  useNuiEvent<boolean>('setPhonePosition', (payload) => setCanSetPhonePosition(payload));
  const { height: viewportH } = useViewportSize();
  const phoneFrameHeight = 680;
  const scaledHeight = phoneFrameHeight * scale;
  const useBottomAnchor = position.y + scaledHeight / 2 > viewportH / 2;
  const wrapperPositionStyle: React.CSSProperties = useBottomAnchor
    ? { left: position.x, bottom: viewportH - position.y - scaledHeight }
    : { left: position.x, top: position.y };
  const wrapperClassName = `${classes.phoneWrapper} ${
    isPeekMode && peekExiting
      ? classes.phonePeekOut
      : isPeekMode
        ? classes.phonePeek
        : isVisible
          ? classes.phonePopIn
          : classes.phonePopOut
  }`.trim();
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
          type="button"
          variant="filled"
          m={10}
          style={{ position: 'fixed', top: 0, right: 0, zIndex: 999999 }}
          onClick={() => {
            onSavePosition();
            setCanSetPhonePosition(false);
          }}
        >
          {t('settings.setPosition')}
        </Button>
      )}

      <div className={wrapperClassName} style={wrapperPositionStyle}>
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
            <Island
              hideCallAlert={
                callUiExpanded || liveCall.mode === 'ongoing' || liveCall.mode === 'outgoing'
              }
              onExpandCall={onExpandCall}
            />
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
                ) : (
                  <div className={classes.unlockedWrap}>
                    {needsSetup ? (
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
                  </div>
                )}
              </PhoneModalProvider>
            </PhoneDrawerProvider>
            {liveCall.mode !== 'idle' && (liveCall.mode !== 'incoming' || callUiExpanded) ? (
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
  const { visible, displayVisible, isPeekMode, peekExiting } = useVisibility();
  const {
    phonePosition: persistedPhonePosition,
    phoneScale,
    homePassword,
    setupFinished,
  } = usePhoneUiConfigStore();
  const { width: viewportW, height: viewportH } = useViewportSize();
  const [phonePosition, setPhonePosition] = useState<DragPosition>({ x: 0, y: 0 });
  const [size, setSize] = useState({ w: 329, h: 680 });
  const [isHomeEditMode, setIsHomeEditMode] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [liveCall, setLiveCall] = useState<LiveCallState>(IDLE_CALL_STATE);
  const [callUiExpanded, setCallUiExpanded] = useState(false);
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

  // Convert normalized (0–1) to pixels when persisted config or viewport/size/scale changes
  useEffect(() => {
    if (size.w <= 0 || size.h <= 0) return;
    const pixels = normalizedToPixels(
      persistedPhonePosition,
      size,
      phoneScale,
      viewportW,
      viewportH,
      VIEWPORT_PADDING
    );
    setPhonePosition(pixels);
  }, [
    persistedPhonePosition.x,
    persistedPhonePosition.y,
    viewportW,
    viewportH,
    size.w,
    size.h,
    phoneScale,
  ]);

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
    setPhonePosition((prev) =>
      clampPhonePosition(prev, delta, size, phoneScale, viewportW, viewportH, VIEWPORT_PADDING)
    );
  };
  useEffect(() => {
    if (!visible) {
      setIsHomeEditMode(false);
      setIsUnlocked(false);
      setPendingQuickOpenAppId(null);
      setPendingNotificationOpen(null);
      setCallUiExpanded(false);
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
      setCallUiExpanded(false);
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
    setCallUiExpanded(false);
  });

  useNuiEvent('CancelOngoingCall', () => {
    setLiveCall(IDLE_CALL_STATE);
    setCallUiExpanded(false);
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
    const normalized = pixelsToNormalized(
      phonePosition,
      size,
      phoneScale,
      viewportW,
      viewportH,
      VIEWPORT_PADDING
    );
    updatePhoneUiConfig({ phonePosition: normalized });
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
    setCallUiExpanded(true);
  }, []);

  const declineIncomingCall = useCallback(async () => {
    await fetchNui('DenyIncomingCall', {}, 'ok').catch(() => null);
    setLiveCall(IDLE_CALL_STATE);
    setCallUiExpanded(false);
  }, []);

  const cancelOutgoingCall = useCallback(async () => {
    await fetchNui('CancelOutgoingCall', {}, 'ok').catch(() => null);
    setLiveCall(IDLE_CALL_STATE);
    setCallUiExpanded(false);
  }, []);

  const endOngoingCall = useCallback(async () => {
    await fetchNui('CancelOngoingCall', {}, 'ok').catch(() => null);
    setLiveCall(IDLE_CALL_STATE);
    setCallUiExpanded(false);
  }, []);

  const expandCallUi = useCallback(() => {
    setCallUiExpanded(true);
  }, []);

  return (
    <div className={classes.overflowWrapper} data-locale="en">
      {isEnvBrowser() && (
        <div style={{ position: 'absolute', top: 140, left: 10, zIndex: 999999, width: 220 }}>
          <Paper withBorder p="md" shadow="lg">
            <Slider
              value={Math.round(phoneScale * 100)}
              onChange={(v) => updatePhoneUiConfig({ phoneScale: v / 100 })}
              min={80}
              max={110}
              label={(val) => `${val}%`}
              marks={[{ value: 80 }, { value: 90 }, { value: 100 }, { value: 110 }]}
            />
          </Paper>
        </div>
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
          isPeekMode={isPeekMode}
          peekExiting={peekExiting}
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
          callUiExpanded={callUiExpanded}
          onExpandCall={expandCallUi}
          onAnswerCall={() => void answerIncomingCall()}
          onDeclineCall={() => void declineIncomingCall()}
          onCancelOutgoingCall={() => void cancelOutgoingCall()}
          onEndOngoingCall={() => void endOngoingCall()}
        />
      </DndContext>
    </div>
  );
}
