import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CollisionDetection,
  DndContext,
  DragEndEvent,
  DragMoveEvent,
  DragOverlay,
  DragStartEvent,
  MeasuringStrategy,
  PointerSensor,
  pointerWithin,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { snapCenterToCursor } from '@dnd-kit/modifiers';
import { createPortal } from 'react-dom';
import { Box, useComputedColorScheme } from '@mantine/core';
import { useReducedMotion } from '@mantine/hooks';
import { resolveAppId } from '../../../appConfig';
import { useLocales } from '../../../providers/LocaleProvider';
import { useVisibility } from '../../../providers/VisibilityProvider';
import { usePhoneUiConfigStore, type PhoneUiConfig } from '../../../stores/phoneUiConfig';
import { setStatusBarApp, useHomeBarStyle } from '../../../stores/statusBar';
import { PHONE_LAYOUT_HEIGHT } from '../../../theme/theme';
import { AppActiveContext } from '../../Apps/appActive';
import { appIcon, DEFAULT_DOCK_APP_IDS, installedApps } from '../../Apps/registry';
import { HomeWidget } from '../../Widgets/HomeWidget';
import { WIDGETS } from '../../Widgets/widgetCatalog';
import { WidgetDataProvider } from '../../Widgets/WidgetData';
import { phoneUnitVars } from '../phoneUnits';
import { Dock } from './components/Dock';
import { HomePager } from './components/HomePager';
import { PageGrid } from './components/PageGrid';
import { TilePreview } from './components/TilePreview';
import {
  defaultState,
  moveToSlotSwapToward,
  normalizeWithRegistry,
  repackAll,
} from './engine/homeEngine';
import { loadLayoutFromDB, saveLayoutDebounced } from './engine/homePersistence';
import type { HomeLayoutState, RegistryItem } from './engine/homeTypes';
import { parseSlotId } from './engine/slotIds';
import classes from './HomeLayout.module.css';

const KEEP_APPS = 4;
/** Camera drives the game camera while mounted. */
const NOT_KEPT = new Set(['camera']);

const HOLD_TO_EDIT_DELAY_MS = 5000;
const HOLD_TO_EDIT_TOLERANCE = 36;
const EDIT_TOUCH_DELAY_MS = 220;
const APP_WINDOW_BLEED = 1;
type OpenAppIntentDetail = {
  path?: string;
  appId?: string | null;
};

// The app window scales from the icon's centre over 0.25 s when opening or closing.
const APP_WINDOW_MS = 250;
const APP_WINDOW_EASE = 'ease-in-out';

type AppScreen = {
  id: string;
  /** from = mounted at scale 0, open = growing, shown = fully open with no transform, closing = shrinking into the icon. */
  phase: 'from' | 'open' | 'shown' | 'closing';
  opened: boolean;
  /** transform-origin: the icon's centre, as a percentage of the app window. */
  origin: string;
};

function buildRegistry(t: (key: string) => string, config: PhoneUiConfig): RegistryItem[] {
  return [
    ...WIDGETS.filter(({ id }) => config.widgets[id]).map(({ id, label, size }) => ({
      id: `widget:${id}`,
      title: t(label),
      kind: 'widget' as const,
      icon: <HomeWidget id={id} />,
      defaultSize: size,
    })),
    ...installedApps(config.storeApps).map((app) => {
      const name = t(app.label);
      return {
        id: app.id,
        title: name,
        icon: <img src={appIcon(app.id, config)} alt={name} />,
        kind: 'app' as const,
        defaultSize: { w: 1 as const, h: 1 as const },
      };
    }),
  ];
}

function withDefaultDockApps(state: HomeLayoutState): HomeLayoutState {
  const hasDockApps = state.placements.some((p) => p.container === 'dock');
  if (hasDockApps) return state;

  const validDockIds = DEFAULT_DOCK_APP_IDS.filter((id) =>
    state.placements.some((p) => p.id === id && p.kind === 'app')
  ).slice(0, state.dockCols);

  const withDock = validDockIds.reduce(
    (next, id, x) => moveToSlotSwapToward(next, id, { type: 'dock' }, x, 0),
    state
  );
  return repackAll(withDock);
}

function getPointFromEvent(event: Event | null): { x: number; y: number } | null {
  if (!event) return null;

  if ('clientX' in event && 'clientY' in event) {
    const pointerEvent = event as MouseEvent;
    return { x: pointerEvent.clientX, y: pointerEvent.clientY };
  }

  if ('touches' in event || 'changedTouches' in event) {
    const touchEvent = event as TouchEvent;
    const touch = touchEvent.touches[0] ?? touchEvent.changedTouches[0];
    if (!touch) return null;
    return { x: touch.clientX, y: touch.clientY };
  }

  return null;
}

export default function HomeLayout({
  layoutScale,
  isEditMode,
  onEditModeChange,
  forcedOpenAppId,
  onForcedOpenHandled,
}: {
  layoutScale: number;
  isEditMode: boolean;
  onEditModeChange: (next: boolean) => void;
  forcedOpenAppId?: string | null;
  onForcedOpenHandled?: (opened: boolean) => void;
}) {
  const { t } = useLocales();
  const { visible } = useVisibility();
  // The phone is laid out in real pixels now (no scale transform), so the bleed is used as-is.
  const appInset = APP_WINDOW_BLEED;
  // The drag preview is portaled to <body>, outside the phone root: give it the phone units.
  const dragOverlayStyle = useMemo(
    () => phoneUnitVars(layoutScale * PHONE_LAYOUT_HEIGHT),
    [layoutScale]
  );
  const phoneUiConfig = usePhoneUiConfigStore();
  const { iconSet, customIcons, storeApps } = phoneUiConfig;
  const enabledWidgets = WIDGETS.filter(({ id }) => phoneUiConfig.widgets[id])
    .map(({ id }) => id)
    .join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- these choices are the registry's only config inputs
  const REGISTRY = useMemo(
    () => buildRegistry(t, phoneUiConfig),
    [t, iconSet, customIcons, enabledWidgets, storeApps]
  );
  const registryMap = useMemo(() => new Map(REGISTRY.map((r) => [r.id, r])), [REGISTRY]);

  const sensors = useSensors(
    useSensor(TouchSensor, {
      activationConstraint: isEditMode
        ? { delay: EDIT_TOUCH_DELAY_MS, tolerance: 8 }
        : { delay: HOLD_TO_EDIT_DELAY_MS, tolerance: HOLD_TO_EDIT_TOLERANCE },
    }),
    useSensor(PointerSensor, {
      activationConstraint: isEditMode
        ? { distance: 8 }
        : { delay: HOLD_TO_EDIT_DELAY_MS, tolerance: HOLD_TO_EDIT_TOLERANCE },
    })
  );

  const appMap = useMemo(
    () => new Map(installedApps(storeApps).map((app) => [app.id, app])),
    [storeApps]
  );

  const [state, setState] = useState(defaultState);
  const [layoutReady, setLayoutReady] = useState(false);
  const [page, setPage] = useState(0);
  const [appScreen, setAppScreen] = useState<AppScreen | null>(null);
  /** Apps kept mounted after closing, most recent first, so they reopen where they were left. */
  const [keptApps, setKeptApps] = useState<string[]>([]);
  const reduceMotion = useReducedMotion();
  const [drag, setDrag] = useState<{ id: string; scale: number } | null>(null);
  const dragging = drag !== null;

  const homeRef = useRef<HTMLDivElement>(null);
  const pagesRef = useRef<HTMLDivElement | null>(null);
  const pageRef = useRef(0);
  const pagesInnerRef = useRef<HTMLDivElement | null>(null);
  const swipeRef = useRef<{ startX: number; startY: number; at: number; moved: boolean } | null>(
    null
  );
  const blockOpenUntilRef = useRef(0);
  const lastAutoPageTurnRef = useRef(0);

  useEffect(() => {
    let active = true;
    (async () => {
      const loaded = await loadLayoutFromDB();
      if (!active) return;
      let normalized = normalizeWithRegistry(loaded, REGISTRY);
      if (loaded.placements.length === 0) {
        normalized = withDefaultDockApps(normalized);
      }
      setState(normalized);
      setLayoutReady(true);
      setPage(0);
    })();
    return () => {
      active = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (layoutReady) setState((current) => normalizeWithRegistry(current, REGISTRY));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- icons and locale do not change placements
  }, [enabledWidgets, layoutReady, storeApps]);

  useEffect(() => {
    if (layoutReady) saveLayoutDebounced(state);
  }, [layoutReady, state]);

  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  // Empty pages at the end only show while editing, so an icon can be dragged onto one.
  const shownPages = isEditMode
    ? state.pages
    : 1 +
      Math.max(
        0,
        ...state.placements.map((p) => (p.container === 'page' ? (p.pageIndex ?? 0) : 0))
      );

  useEffect(() => {
    setPage((prev) => Math.min(prev, shownPages - 1));
  }, [shownPages]);

  useEffect(() => {
    if (!isEditMode && dragging) finishDrag();
  }, [isEditMode, dragging]);

  function onDragStart(e: DragStartEvent) {
    if (!isEditMode) {
      onEditModeChange(true);
    }

    blockOpenUntilRef.current = performance.now() + 250;
    lastAutoPageTurnRef.current = 0;

    const pagesEl = pagesRef.current;
    const scale = pagesEl?.offsetWidth
      ? pagesEl.getBoundingClientRect().width / pagesEl.offsetWidth
      : 1;
    setDrag({ id: String(e.active.id), scale });
  }

  function finishDrag() {
    blockOpenUntilRef.current = performance.now() + 120;
    setDrag(null);
  }

  function onDragEnd(e: DragEndEvent) {
    finishDrag();
    const slot = e.over ? parseSlotId(String(e.over.id)) : null;
    if (!slot) return;
    setState((prev) => moveToSlotSwapToward(prev, String(e.active.id), slot, slot.x, slot.y));
  }

  function onDragMove(e: DragMoveEvent) {
    if (!dragging) return;
    const pagesEl = pagesRef.current;
    if (!pagesEl) return;
    const pageRect = pagesEl.getBoundingClientRect();

    const startPointer = getPointFromEvent(e.activatorEvent);
    if (!startPointer) return;

    const now = performance.now();
    // One page per hold: the slide (0.45 s) ends before the next turn.
    if (now - lastAutoPageTurnRef.current < 700) return;

    const pointerX = startPointer.x + e.delta.x;

    const edgeThreshold = Math.max(28, Math.min(56, pageRect.width * 0.14));

    if (pointerX >= pageRect.right - edgeThreshold) {
      if (pageRef.current < state.pages - 1) {
        lastAutoPageTurnRef.current = now;
        setPage((p) => {
          const next = Math.min(p + 1, state.pages - 1);
          pageRef.current = next;
          return next;
        });
      }
      return;
    }

    if (pointerX <= pageRect.left + edgeThreshold) {
      if (pageRef.current > 0) {
        lastAutoPageTurnRef.current = now;
        setPage((p) => {
          const next = Math.max(p - 1, 0);
          pageRef.current = next;
          return next;
        });
      }
    }
  }

  const startOpenApp = useCallback(
    (target: string, icon?: DOMRect) => {
      const id = resolveAppId(target);
      if (!id || !appMap.has(id)) return false;
      if (!NOT_KEPT.has(id)) {
        setKeptApps((list) =>
          list[0] === id ? list : [id, ...list.filter((k) => k !== id)].slice(0, KEEP_APPS)
        );
      }

      // Opened without a tap (notification, intent): use the app's icon if it is on screen.
      const rect =
        icon ??
        homeRef.current
          ?.querySelector<HTMLElement>(`[data-app-icon="${CSS.escape(id)}"]`)
          ?.getBoundingClientRect();
      const home = homeRef.current?.getBoundingClientRect();
      let origin = '50% 50%';
      if (rect && rect.width > 0 && home?.width && home.height) {
        const width = home.width + 2 * APP_WINDOW_BLEED;
        const height = home.height + 2 * APP_WINDOW_BLEED;
        const x = ((rect.left + rect.width / 2 - home.left + APP_WINDOW_BLEED) / width) * 100;
        const y = ((rect.top + rect.height / 2 - home.top + APP_WINDOW_BLEED) / height) * 100;
        origin = `${Math.round(x * 10) / 10}% ${Math.round(y * 10) / 10}%`;
      }

      setAppScreen((current) =>
        current?.id === id && current.opened ? current : { id, phase: 'from', opened: true, origin }
      );
      return true;
    },
    [appMap]
  );

  const hasAppOverlay = appScreen !== null;

  function handleOpen(id: string, icon: DOMRect) {
    if (performance.now() < blockOpenUntilRef.current) return;
    if (isEditMode) return;
    if (hasAppOverlay) return;
    if (dragging) return;
    startOpenApp(id, icon);
  }

  function handleHoldToEdit() {
    if (isEditMode) return;
    blockOpenUntilRef.current = performance.now() + 320;
    onEditModeChange(true);
  }

  function closeOpenedApp() {
    setAppScreen((current) =>
      current?.opened ? { ...current, phase: 'closing', opened: false } : current
    );
  }

  // Start growing right after the window is mounted at scale 0: reading its size
  // makes the browser apply the scale-0 style first, so the change animates.
  const appWindowRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (appScreen?.phase !== 'from') return;
    void appWindowRef.current?.offsetWidth;
    setAppScreen((current) =>
      current?.phase === 'from' ? { ...current, phase: 'open' } : current
    );
  }, [appScreen?.phase]);

  // After the grow, drop the transform; after the shrink, unmount (the timer covers a missed transitionend).
  const transitionDone = useCallback(() => {
    setAppScreen((current) => {
      if (current?.phase === 'open') return { ...current, phase: 'shown' };
      return current?.phase === 'closing' ? null : current;
    });
  }, []);
  useEffect(() => {
    if (appScreen?.phase !== 'open' && appScreen?.phase !== 'closing') return;
    const id = window.setTimeout(transitionDone, reduceMotion ? 0 : APP_WINDOW_MS + 500);
    return () => window.clearTimeout(id);
  }, [appScreen?.phase, transitionDone, reduceMotion]);

  function onPointerDown(ev: React.PointerEvent) {
    if (dragging || hasAppOverlay) return;
    swipeRef.current = { startX: ev.clientX, startY: ev.clientY, at: ev.timeStamp, moved: false };
  }

  /** The pages' size on screen over their CSS size: the phone is scaled. */
  function screenScale() {
    const el = pagesRef.current;
    return el && el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1;
  }

  /** Slides the pages straight to `page`, offset by `px` (CSS px); no transition while dragging. */
  function placePages(page: number, px = 0, follow = false) {
    const el = pagesInnerRef.current;
    if (!el) return;
    el.style.transition = follow ? 'none' : '';
    el.style.transform = `translateX(calc(-${page * 100}% + ${px}px))`;
  }

  function onPointerMove(ev: React.PointerEvent) {
    if (dragging || hasAppOverlay) return;
    const swipe = swipeRef.current;
    if (!swipe) return;

    const dx = ev.clientX - swipe.startX;
    const dy = ev.clientY - swipe.startY;

    if (!swipe.moved) {
      if (Math.abs(dy) > 18 && Math.abs(dy) > Math.abs(dx)) {
        swipeRef.current = null;
        return;
      }
      if (Math.abs(dx) <= 12) return;
      swipe.moved = true;
      // Keep the moves (and the release) on the pages, not the icon under the finger.
      ev.currentTarget.setPointerCapture(ev.pointerId);
    }

    let px = dx / screenScale();
    const p = pageRef.current;
    // Past the first or last page the drag gives way, then springs back.
    if ((px > 0 && p === 0) || (px < 0 && p === shownPages - 1)) px /= 3;
    placePages(p, px, true);
  }

  function onPointerUp(ev: React.PointerEvent) {
    if (dragging || hasAppOverlay) return;
    const swipe = swipeRef.current;
    if (!swipe) return;
    swipeRef.current = null;
    if (!swipe.moved) return;
    blockOpenUntilRef.current = performance.now() + 250;

    const dx = ev.clientX - swipe.startX;
    const width = pagesRef.current?.getBoundingClientRect().width ?? 1;
    // A page turns past a fifth of the width, or on a quick flick.
    const flick = Math.abs(dx) / Math.max(1, ev.timeStamp - swipe.at) > 0.5 && Math.abs(dx) > 30;
    const step = Math.abs(dx) > width / 5 || flick ? -Math.sign(dx) : 0;
    const next = Math.min(Math.max(pageRef.current + step, 0), shownPages - 1);
    pageRef.current = next;
    placePages(next);
    setPage(next);
  }

  const translateX = `translateX(-${page * 100}%)`;
  const overlayItem = drag ? registryMap.get(drag.id) : null;
  // Sorted, not most-recent-first: moving a kept app's node would reset its scroll positions.
  const mountedApps = [...new Set([...(appScreen ? [appScreen.id] : []), ...keptApps])].sort();

  const collisionDetection: CollisionDetection = (args) => {
    const isWidget = registryMap.get(String(args.active.id))?.kind === 'widget';
    const droppableContainers = args.droppableContainers.filter((container) => {
      const slot = parseSlotId(String(container.id));
      return slot?.type === 'dock' ? !isWidget : slot?.pageIndex === pageRef.current;
    });
    // Measured now: the rects dnd-kit keeps are from when the page turn began, mid-slide.
    const droppableRects = new Map(args.droppableRects);
    for (const container of droppableContainers) {
      const node = container.node.current;
      if (node) droppableRects.set(container.id, node.getBoundingClientRect());
    }
    return pointerWithin({ ...args, droppableContainers, droppableRects });
  };

  const homeBarStyle = useHomeBarStyle();
  const colorScheme = useComputedColorScheme('light');
  const appOpen = !!appScreen?.opened;

  // An open app covers the wallpaper: follow the theme until the app sets its own style.
  useEffect(() => {
    setStatusBarApp(appOpen ? (colorScheme === 'dark' ? 'light' : 'dark') : null);
    return () => setStatusBarApp(null);
  }, [appOpen, colorScheme]);

  useEffect(() => {
    if (!forcedOpenAppId) return;

    const opened = startOpenApp(forcedOpenAppId);
    onForcedOpenHandled?.(opened);
  }, [forcedOpenAppId, onForcedOpenHandled, startOpenApp]);

  useEffect(() => {
    const onOpenAppIntent = (event: Event) => {
      const detail = (event as CustomEvent<OpenAppIntentDetail>).detail;
      if (!detail || typeof detail !== 'object') return;

      startOpenApp(detail.path ?? detail.appId ?? '');
    };

    window.addEventListener('syphone:open-app', onOpenAppIntent as EventListener);
    return () => window.removeEventListener('syphone:open-app', onOpenAppIntent as EventListener);
  }, [startOpenApp]);

  return (
    <Box ref={homeRef} className={classes.root}>
      <WidgetDataProvider active={visible && !hasAppOverlay}>
        <DndContext
          sensors={sensors}
          collisionDetection={collisionDetection}
          measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
          onDragStart={onDragStart}
          onDragMove={onDragMove}
          onDragCancel={finishDrag}
          onDragEnd={onDragEnd}
        >
          <Box
            ref={pagesRef}
            className={classes.pages}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <Box
              ref={pagesInnerRef}
              className={`${classes.pagesInner} ${dragging ? classes.pagesInnerDragging : ''}`}
              style={{ transform: translateX }}
            >
              {Array.from({ length: shownPages }).map((_, i) => (
                <div key={i} className={classes.pageSlide}>
                  <PageGrid
                    state={state}
                    registryMap={registryMap}
                    pageIndex={i}
                    showSlots={dragging && page === i}
                    onOpen={handleOpen}
                    editMode={isEditMode}
                    onHoldToEdit={handleHoldToEdit}
                  />
                </div>
              ))}
            </Box>

            <HomePager page={page} pages={shownPages} onChange={setPage} />
          </Box>

          <Dock
            state={state}
            registryMap={registryMap}
            showSlots={dragging}
            onOpen={handleOpen}
            editMode={isEditMode}
            onHoldToEdit={handleHoldToEdit}
          />

          {createPortal(
            <DragOverlay
              className={classes.dragOverlay}
              style={dragOverlayStyle}
              dropAnimation={null}
              adjustScale={false}
              modifiers={[snapCenterToCursor]}
            >
              {overlayItem && drag ? <TilePreview item={overlayItem} scale={drag.scale} /> : null}
            </DragOverlay>,
            document.body
          )}
        </DndContext>
      </WidgetDataProvider>

      {mountedApps.map((id) => {
        const App = appMap.get(id)?.component;
        if (!App) return null;
        if (appScreen?.id !== id) {
          return (
            <Box
              key={id}
              className={classes.appKept}
              style={{ inset: -appInset, padding: appInset }}
            >
              <Box className={classes.appContent}>
                <AppActiveContext value={false}>
                  <Suspense fallback={null}>
                    <App />
                  </Suspense>
                </AppActiveContext>
              </Box>
            </Box>
          );
        }
        return (
          <Box
            key={id}
            ref={appWindowRef}
            className={classes.appScreen}
            data-closing={appScreen.phase === 'closing' || undefined}
            style={{
              inset: -appInset,
              padding: appInset,
              pointerEvents: appScreen.opened ? undefined : 'none',
              transformOrigin: appScreen.origin,
              // A layer kept for the animation is drawn at the small size and blurs text, so only keep it while moving.
              transform:
                appScreen.phase === 'shown'
                  ? 'none'
                  : appScreen.phase === 'open'
                    ? 'scale(1)'
                    : 'scale(0)',
              willChange: appScreen.phase === 'shown' ? 'auto' : 'transform, opacity',
              opacity: appScreen.phase === 'from' ? 0 : 1,
              transition:
                reduceMotion || appScreen.phase === 'from'
                  ? 'none'
                  : `transform ${APP_WINDOW_MS}ms ${APP_WINDOW_EASE}, opacity ${APP_WINDOW_MS}ms ${APP_WINDOW_EASE}`,
            }}
            onTransitionEnd={(event) => {
              if (event.target === event.currentTarget && event.propertyName === 'transform') {
                transitionDone();
              }
            }}
          >
            <Box className={classes.appContent}>
              <AppActiveContext value={appScreen.opened}>
                <Suspense fallback={null}>
                  <App />
                </Suspense>
              </AppActiveContext>
            </Box>
          </Box>
        );
      })}
      <button
        type="button"
        className={classes.homeButton}
        aria-label={t('common.close')}
        aria-hidden={!appScreen?.opened}
        disabled={!appScreen?.opened}
        data-dark={homeBarStyle === 'dark' || undefined}
        onClick={closeOpenedApp}
      />
    </Box>
  );
}
