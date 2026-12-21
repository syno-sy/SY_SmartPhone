import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { restrictToWindowEdges } from '@dnd-kit/modifiers';
import { Button, Transition } from '@mantine/core';
import { resolveAppId } from '../../appConfig';
import { useNuiEvent } from '../../hooks/useNuiEvent';
import { useLocales } from '../../providers/LocaleProvider';
import { PhoneDrawerProvider } from '../../providers/PhoneDrawerProvider';
import { PhoneModalProvider } from '../../providers/PhoneModalProvider';
import { useVisibility } from '../../providers/VisibilityProvider';
import { settings as phoneSettings } from '../../publicConfig';
import { useBattery } from '../../stores/battery';
import { useBrightnessStore } from '../../stores/brightness';
import { subscribeLockScreen } from '../../stores/lockScreen';
import { setMessageUnreadFromChannels, setMessageUnreadTotal } from '../../stores/messageUnread';
import { removePhoneNotification } from '../../stores/notifications';
import { usePhoneCase } from '../../stores/phoneCase';
import { usePhoneRotation } from '../../stores/phoneRotation';
import {
  setPhonePositionEditing,
  updatePhoneUiConfig,
  usePhonePositionEditing,
  usePhoneUiConfigStore,
} from '../../stores/phoneUiConfig';
import { networkBlock, useSignalLevel } from '../../stores/signal';
import { setStatusBarWallpaper } from '../../stores/statusBar';
import { useWallpaperStore } from '../../stores/wallpaper';
import { PHONE_LAYOUT_HEIGHT, PHONE_REFERENCE_HEIGHT } from '../../theme/theme';
import { fetchNui } from '../../utils/fetchNui';
import { isEnvBrowser } from '../../utils/misc';
import { measureWallpaper } from '../../utils/wallpaperTone';
import { CalendarRunner } from '../Apps/Calendar/events';
import { ClockRunner } from '../Apps/Clock/ClockRunner';
import { RingScreen } from '../Apps/Clock/RingScreen';
import CallScreen from '../Apps/Phone/Call/CallScreen';
import type { LiveCallState, VoicemailOffer } from '../Apps/Phone/phone.types';
import PhoneNotification from '../Notifications/PhoneNotification';
import BatteryScreen from './BatteryScreen';
import HomeLayout from './Home/HomeLayout';
import Island from './Island/Island';
import LockScreen from './LockScreen/LockScreen';
import PhoneHeader from './PhoneHeader/PhoneHeader';
import { PHONE_ROOT_ATTR, phoneUnitVars, usePhoneMantineScale } from './phoneUnits';
import { ActionButtonRunner, SideButtons, VolumeIndicator } from './SideButtons/SideButtons';
import classes from './PhoneLayout.module.css';

const SetupFlow = lazy(() => import('../Setup/SetupFlow'));
const MusicVideo = lazy(() => import('../Apps/Music/MusicVideo'));
const CardShown = lazy(() => import('../Apps/Cards/CardShown'));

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

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

// Mantine's useViewportSize reports 0x0 on the first render, which mounted the phone at scale(0)
// and let Chromium (FiveM CEF) keep a low-resolution raster of it until the size changed again.
function useWindowSize() {
  const [size, setSize] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));
  useEffect(() => {
    const update = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    update();
    window.addEventListener('resize', update, { passive: true });
    return () => window.removeEventListener('resize', update);
  }, []);
  return size;
}
// The phone sits 24 reference px (at 1080p) from the screen edges.
const VIEWPORT_EDGE_OFFSET = 24;
const PHONE_REFERENCE_WIDTH = 460;
const PHONE_ASPECT_RATIO = PHONE_REFERENCE_WIDTH / PHONE_REFERENCE_HEIGHT;
const PHONE_VIEWPORT_HEIGHT_RATIO = PHONE_REFERENCE_HEIGHT / 1080;
// Clock, date and the newest Notification Center card (the card starts at 212u of the 956u display).
const PHONE_PEEK_HEIGHT_RATIO = 0.36;

function DraggablePhone({
  position,
  isVisible,
  isPeekMode,
  peekExiting,
  width,
  height,
  onSavePosition,
  needsSetup,
  onSetupCompleted,
  isLocked,
  hasPassword,
  pinLength,
  onFacePass,
  onUnlockWithoutPassword,
  onUnlockWithPassword,
  isHomeEditMode,
  onHomeEditModeChange,
  onBannerNotificationOpen,
  onLockScreenNotificationOpen,
  onOpenCameraFromLockScreen,
  forcedOpenAppId,
  onForcedOpenHandled,
  liveCall,
  callUiExpanded,
  callMinimized,
  voicemail,
  onMinimizeCall,
  onVoicemailClose,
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
  width: number;
  height: number;
  onSavePosition: () => void;
  needsSetup: boolean;
  onSetupCompleted: () => void;
  isLocked: boolean;
  hasPassword: boolean;
  pinLength: number;
  onFacePass: () => void;
  onUnlockWithoutPassword: () => void;
  onUnlockWithPassword: (password: string) => boolean;
  isHomeEditMode: boolean;
  onHomeEditModeChange: (next: boolean) => void;
  onBannerNotificationOpen: (intent: NotificationOpenIntent) => void;
  onLockScreenNotificationOpen: (intent: { notificationId: string; appId: string }) => void;
  onOpenCameraFromLockScreen: () => void;
  forcedOpenAppId: string | null;
  onForcedOpenHandled: (opened: boolean) => void;
  liveCall: LiveCallState;
  callUiExpanded: boolean;
  callMinimized: boolean;
  voicemail: VoicemailOffer | null;
  onMinimizeCall: () => void;
  onVoicemailClose: () => void;
  onExpandCall: () => void;
  onAnswerCall: () => void;
  onDeclineCall: () => void;
  onCancelOutgoingCall: () => void;
  onEndOngoingCall: () => void;
}) {
  const { streamerMode } = usePhoneUiConfigStore().quickControls;
  const { phoneCase } = usePhoneCase();
  const { t } = useLocales();
  const canSetPhonePosition = usePhonePositionEditing();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging } =
    useDraggable({
      id: 'phone-layout',
      disabled: !canSetPhonePosition,
    });
  const { height: viewportH } = useWindowSize();
  const rotation = usePhoneRotation();
  const visibleHeight = isPeekMode ? height * PHONE_PEEK_HEIGHT_RATIO : height;
  const anchorPeekToBottom = isPeekMode && position.y + height / 2 > viewportH / 2;
  // Whole-pixel position: a fractional offset makes Chromium resample the phone (blurry text).
  const wrapperStyle = {
    left: Math.round(position.x),
    // A low phone peeks up from the screen's bottom edge, with no gap under it.
    top: Math.round(anchorPeekToBottom ? viewportH - visibleHeight : position.y),
    width,
    height: visibleHeight,
  };
  const wrapperClassName = `${classes.phoneWrapper} ${
    isPeekMode && peekExiting
      ? classes.phonePeekOut
      : isPeekMode
        ? classes.phonePeek
        : isVisible
          ? classes.phonePopIn
          : classes.phonePopOut
  }`.trim();
  const layoutScale = height / PHONE_LAYOUT_HEIGHT;
  usePhoneMantineScale();
  // Laid out at its real on-screen size (no scale transform). Every length inside
  // the phone is derived from these unit variables, so text is rasterized sharp at any size.
  // Sideways (camera): turned about its centre, then moved so its right and bottom edges stay put.
  const shift = rotation && !isEnvBrowser() ? (height - width) / 2 : 0;
  const style: React.CSSProperties = {
    ...phoneUnitVars(height),
    width,
    height,
    transformOrigin: rotation ? '50% 50%' : undefined,
    transform:
      [
        transform && `translate(${transform.x}px, ${transform.y}px)`,
        rotation && `translate(${-shift}px, ${shift}px) rotate(${rotation}deg)`,
      ]
        .filter(Boolean)
        .join(' ') || undefined,
    transition: isDragging ? undefined : 'transform 350ms cubic-bezier(0.22, 1, 0.36, 1)',
    cursor: canSetPhonePosition ? (isDragging ? 'grabbing' : 'grab') : 'default',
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
            setPhonePositionEditing(false);
          }}
        >
          {t('settings.setPosition')}
        </Button>
      )}

      <div ref={setNodeRef} className={wrapperClassName} style={wrapperStyle}>
        <div
          ref={setActivatorNodeRef}
          className={classes.container}
          {...{ [PHONE_ROOT_ATTR]: '' }}
          data-streamer={streamerMode || undefined}
          style={style}
          {...listeners}
          {...(canSetPhonePosition ? attributes : undefined)}
        >
          <div className={classes.devicePlate} aria-hidden="true" />
          <img className={classes.phoneFrame} src={`./img/frames/${phoneCase}.png`} alt="frame" />
          <SideButtons />
          <div
            className={classes.phoneContainer}
            style={{ backgroundImage: `url(${wallpaperSrc})` }}
          >
            {brightness < 100 && (
              <div
                className={classes.dim}
                style={{ opacity: 1 - brightness / 100 }}
                data-screenshot-exclude
                aria-hidden
              />
            )}
            <Island
              hideCallAlert={
                callUiExpanded || liveCall.mode === 'ongoing' || liveCall.mode === 'outgoing'
              }
              onExpandCall={onExpandCall}
              minimizedCall={
                callMinimized && (liveCall.mode === 'ongoing' || liveCall.mode === 'outgoing')
                  ? liveCall
                  : null
              }
            />
            <PhoneNotification onNotificationOpen={onBannerNotificationOpen} />
            <VolumeIndicator />
            <PhoneModalProvider>
              <PhoneDrawerProvider className={classes.appLayer}>
                {!needsSetup && <ActionButtonRunner onOpenCamera={onOpenCameraFromLockScreen} />}
                {!needsSetup && <CalendarRunner />}
                {!needsSetup && <ClockRunner />}
                {/* On unlock, the lock screen slides up over the home screen. */}
                <Transition
                  mounted={isLocked}
                  duration={0}
                  exitDuration={450}
                  timingFunction="cubic-bezier(0.32, 0.72, 0, 1)"
                  transition={{
                    in: { transform: 'translateY(0)' },
                    out: { transform: 'translateY(-100%)' },
                    transitionProperty: 'transform',
                  }}
                >
                  {(style) => (
                    <div
                      className={classes.lockLayer}
                      style={{ ...style, backgroundImage: `url(${wallpaperSrc})` }}
                    >
                      <PhoneHeader locked />
                      <LockScreen
                        isVisible={isVisible}
                        hasPassword={hasPassword}
                        pinLength={pinLength}
                        onFacePass={onFacePass}
                        onUnlockWithoutPassword={onUnlockWithoutPassword}
                        onUnlockWithPassword={onUnlockWithPassword}
                        onNotificationOpen={onLockScreenNotificationOpen}
                        onOpenCamera={onOpenCameraFromLockScreen}
                      />
                    </div>
                  )}
                </Transition>
                {!isLocked && (
                  <div className={classes.unlockedWrap}>
                    {needsSetup ? (
                      <Suspense fallback={null}>
                        <SetupFlow onCompleted={onSetupCompleted} />
                      </Suspense>
                    ) : (
                      <>
                        <PhoneHeader
                          isHomeEditMode={isHomeEditMode}
                          onDoneHomeEdit={() => onHomeEditModeChange(false)}
                        />
                        <HomeLayout
                          layoutScale={layoutScale}
                          isEditMode={isHomeEditMode}
                          onEditModeChange={onHomeEditModeChange}
                          forcedOpenAppId={forcedOpenAppId}
                          onForcedOpenHandled={onForcedOpenHandled}
                        />
                      </>
                    )}
                  </div>
                )}
                {!needsSetup && (
                  <Suspense fallback={null}>
                    <MusicVideo />
                    <CardShown />
                  </Suspense>
                )}
              </PhoneDrawerProvider>
            </PhoneModalProvider>
            {voicemail ||
            (liveCall.mode !== 'idle' &&
              !callMinimized &&
              // Phone open: ring full screen. Peeking: the island shows the call until tapped.
              (liveCall.mode !== 'incoming' || callUiExpanded || !isPeekMode)) ? (
              <CallScreen
                call={liveCall}
                voicemail={voicemail}
                onAnswer={onAnswerCall}
                onDecline={onDeclineCall}
                onEnd={liveCall.mode === 'outgoing' ? onCancelOutgoingCall : onEndOngoingCall}
                onMinimize={onMinimizeCall}
                onVoicemailClose={onVoicemailClose}
              />
            ) : null}
            {/* A peeking phone shows the ring in the island instead. */}
            {!needsSetup && !isPeekMode && <RingScreen />}
            <BatteryScreen />
          </div>
        </div>
      </div>
    </>
  );
}
export default function PhoneLayout() {
  const { visible, displayVisible, isPeekMode, peekExiting } = useVisibility();
  const positionSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor)
  );
  const {
    phonePosition: persistedPhonePosition,
    phoneScale,
    homePassword,
    setupFinished,
    wallpaperSrc,
  } = usePhoneUiConfigStore();
  const { width: viewportW, height: viewportH } = useWindowSize();
  const viewportPadding = (viewportH * VIEWPORT_EDGE_OFFSET) / 1080;
  // The phone uses 956 reference px at 1080p times the size setting, never capped to the
  // viewport. A phone larger than the screen keeps its anchor edge and overflows the other way.
  const phoneHeight = Math.max(0, viewportH * PHONE_VIEWPORT_HEIGHT_RATIO * phoneScale);
  const phoneWidth = phoneHeight * PHONE_ASPECT_RATIO;
  // Negative when the phone is larger than the viewport, so that position 1 (bottom/right)
  // still pins the phone 24px from the bottom/right edge.
  const positionRangeX = viewportW - 2 * viewportPadding - phoneWidth;
  const positionRangeY = viewportH - 2 * viewportPadding - phoneHeight;
  const clampToRange = (v: number, range: number) =>
    clamp(v, viewportPadding + Math.min(0, range), viewportPadding + Math.max(0, range));
  const [phonePosition, setPhonePosition] = useState<DragPosition>({ x: 0, y: 0 });
  const [isHomeEditMode, setIsHomeEditMode] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [liveCall, setLiveCall] = useState<LiveCallState>(IDLE_CALL_STATE);
  const [callUiExpanded, setCallUiExpanded] = useState(false);
  const [callMinimized, setCallMinimized] = useState(false);
  const [voicemail, setVoicemail] = useState<VoicemailOffer | null>(null);
  const [pendingQuickOpenAppId, setPendingQuickOpenAppId] = useState<string | null>(null);
  const [pendingNotificationOpen, setPendingNotificationOpen] = useState<{
    notificationId: string;
    appId: string;
  } | null>(null);
  const requiredPassword = homePassword.trim();
  // Config.AdminBypassLock: an admin opens any phone without its passcode.
  const isPasswordEnabled = requiredPassword.length > 0 && !phoneSettings.adminBypassLock;
  const pinLength = requiredPassword.length > 0 ? requiredPassword.length : 6;
  const needsSetup = !setupFinished;
  const isLocked = !needsSetup && !isUnlocked;
  const { level: musicBattery } = useBattery();
  const signal = useSignalLevel();
  const airplane = usePhoneUiConfigStore().quickControls.airplaneMode;
  useEffect(() => {
    void import('../Apps/Music/player').then(({ interrupt }) =>
      interrupt(
        musicBattery <= 0 || airplane || liveCall.mode !== 'idle' || !!networkBlock('music:request')
      )
    );
  }, [musicBattery, airplane, liveCall.mode, signal]);
  useNuiEvent<import('../Apps/Music/nearby').Nearby>('music:nearby', (data) => {
    void import('../Apps/Music/nearby').then(({ mix }) => mix(data));
  });

  useEffect(() => {
    setPhonePosition({
      x: viewportPadding + persistedPhonePosition.x * positionRangeX,
      y: viewportPadding + persistedPhonePosition.y * positionRangeY,
    });
  }, [
    persistedPhonePosition.x,
    persistedPhonePosition.y,
    positionRangeX,
    positionRangeY,
    viewportPadding,
  ]);

  const handleDragEnd = ({ active, delta }: DragEndEvent) => {
    if (active.id !== 'phone-layout') return;
    setPhonePosition((prev) => ({
      x: clampToRange(prev.x + delta.x, positionRangeX),
      y: clampToRange(prev.y + delta.y, positionRangeY),
    }));
  };
  useEffect(() => {
    if (!visible) {
      setPhonePositionEditing(false);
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

  useEffect(() => {
    if (liveCall.mode === 'idle' || liveCall.mode === 'incoming') setCallMinimized(false);
    if (liveCall.mode !== 'idle') setVoicemail(null);
  }, [liveCall.mode]);

  useNuiEvent<VoicemailOffer>('phone:voicemailOffer', (offer) => {
    if (offer && typeof offer.number === 'string' && offer.number) setVoicemail(offer);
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
    updatePhoneUiConfig({
      phonePosition: {
        x: positionRangeX
          ? (phonePosition.x - viewportPadding) / positionRangeX
          : persistedPhonePosition.x,
        y: positionRangeY
          ? (phonePosition.y - viewportPadding) / positionRangeY
          : persistedPhonePosition.y,
      },
    });
  };
  // Home and lock screen: black or white icons to suit the wallpaper.
  useEffect(() => {
    let current = true;
    void measureWallpaper(wallpaperSrc).then((tone) => {
      if (current) setStatusBarWallpaper(tone.top, tone.bottom);
    });
    return () => {
      current = false;
    };
  }, [wallpaperSrc]);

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

  const queueNotificationOpen = useCallback((notificationId: string, appId: string | null) => {
    const normalizedAppId = resolveAppId(appId);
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
    setCallMinimized(false);
  }, []);

  return (
    <div className={classes.overflowWrapper} data-locale="en">
      <DndContext
        sensors={positionSensors}
        modifiers={[restrictToWindowEdges]}
        onDragEnd={handleDragEnd}
      >
        <DraggablePhone
          position={phonePosition}
          isVisible={displayVisible}
          isPeekMode={isPeekMode}
          peekExiting={peekExiting}
          width={phoneWidth}
          height={phoneHeight}
          onSavePosition={savePosition}
          needsSetup={needsSetup}
          onSetupCompleted={handleSetupCompleted}
          isLocked={isLocked}
          hasPassword={isPasswordEnabled}
          pinLength={pinLength}
          onFacePass={() => setIsUnlocked(true)}
          onUnlockWithoutPassword={unlockWithoutPassword}
          onUnlockWithPassword={unlockWithPassword}
          isHomeEditMode={isHomeEditMode}
          onHomeEditModeChange={setIsHomeEditMode}
          onBannerNotificationOpen={handleBannerNotificationOpen}
          onLockScreenNotificationOpen={handleLockScreenNotificationOpen}
          onOpenCameraFromLockScreen={handleOpenCameraFromLockScreen}
          forcedOpenAppId={pendingQuickOpenAppId ?? pendingNotificationOpen?.appId ?? null}
          onForcedOpenHandled={handleForcedOpenHandled}
          liveCall={liveCall}
          callUiExpanded={callUiExpanded}
          callMinimized={callMinimized}
          voicemail={voicemail}
          onMinimizeCall={() => setCallMinimized(true)}
          onVoicemailClose={() => setVoicemail(null)}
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
