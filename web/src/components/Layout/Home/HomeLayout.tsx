import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  closestCenter,
  CollisionDetection,
  DndContext,
  DragCancelEvent,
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
import { Box } from '@mantine/core';
import { useStatusBarStyle } from '../../../hooks/useStatusBarStyle';
import { useLocales } from '../../../providers/LocaleProvider';
import { APP_LIST } from '../../Apps/registry';
import { Dock } from './components/Dock';
import { HomePager } from './components/HomePager';
import { PageGrid } from './components/PageGrid';
import { TilePreview } from './components/TilePreview';
import {
  defaultState,
  findPlacement,
  moveToSlotSwapToward,
  normalizeWithRegistry,
  removePlacement,
  repackContainer,
} from './engine/homeEngine';
import { loadLayoutFromDB, saveLayoutDebounced } from './engine/homePersistence';
import type { HomeLayoutState, RegistryItem } from './engine/homeTypes';
import { parseSlotId } from './engine/slotIds';
import classes from './HomeLayout.module.css';

const GRID_PADDING = 18;
const GRID_GAP = 14;
const GRID_ROW_HEIGHT = 86;
const PAGES_TOP_PADDING = 18;
const HOLD_TO_EDIT_DELAY_MS = 5000;
const HOLD_TO_EDIT_TOLERANCE = 36;
const EDIT_TOUCH_DELAY_MS = 220;
const APP_TRANSITION_MS = 240;
type OpenAppIntentDetail = {
  appId?: string | null;
};

const DEFAULT_DOCK_APP_IDS = APP_LIST.slice(0, 4).map((app) => app.id);

function buildRegistry(t: (key: string) => string): RegistryItem[] {
  return [
    {
      id: 'widget:weather',
      title: t('settings.weather'),
      kind: 'widget',
      icon: (
        <img
          src="./img/app_details/widget1.png"
          alt={t('settings.weather')}
          style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
        />
      ),
      defaultSize: { w: 4, h: 2 },
    },
    ...APP_LIST.map((app) => {
      const name = t('apps.' + app.id);
      return {
        id: app.id,
        title: name,
        icon: <img src={app.icon} alt={name} style={{ width: 46, height: 46, borderRadius: 12 }} />,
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

  return validDockIds.reduce(
    (next, id, x) => moveToSlotSwapToward(next, id, { type: 'dock' }, x, 0),
    state
  );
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
  isEditMode,
  onEditModeChange,
  forcedOpenAppId,
  onForcedOpenHandled,
}: {
  isEditMode: boolean;
  onEditModeChange: (next: boolean) => void;
  forcedOpenAppId?: string | null;
  onForcedOpenHandled?: (opened: boolean) => void;
}) {
  const { t } = useLocales();
  const REGISTRY = useMemo(() => buildRegistry(t), [t]);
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

  const appMap = useMemo(() => new Map(APP_LIST.map((app) => [app.id, app])), []);

  const [state, setState] = useState(defaultState);
  const [page, setPage] = useState(0);
  const [renderedAppId, setRenderedAppId] = useState<string | null>(null);
  const [appTransitionState, setAppTransitionState] = useState<
    'closed' | 'opening' | 'open' | 'closing'
  >('closed');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const pagesRef = useRef<HTMLDivElement | null>(null);
  const pageRef = useRef(0);
  const swipeRef = useRef<{ startX: number; startY: number; moved: boolean } | null>(null);
  const blockOpenUntilRef = useRef(0);
  const lastAutoPageTurnRef = useRef(0);
  const dragStartPointerRef = useRef<{ x: number; y: number } | null>(null);
  const dragPointerRef = useRef<{ x: number; y: number } | null>(null);
  const appTransitionTimerRef = useRef<number | null>(null);

  useEffect(() => {
    (async () => {
      const loaded = await loadLayoutFromDB();
      let normalized = normalizeWithRegistry(loaded, REGISTRY);
      if (loaded.placements.length === 0) {
        normalized = withDefaultDockApps(normalized);
      }
      setState(normalized);
      setPage(0);
    })();
  }, [REGISTRY]);

  useEffect(() => {
    saveLayoutDebounced(state);
  }, [state]);

  useEffect(() => {
    return () => {
      if (appTransitionTimerRef.current) {
        window.clearTimeout(appTransitionTimerRef.current);
        appTransitionTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  useEffect(() => {
    setPage((prev) => Math.min(prev, Math.max(0, state.pages - 1)));
  }, [state.pages]);

  useEffect(() => {
    if (isEditMode) return;
    if (!dragging && !activeId) return;

    blockOpenUntilRef.current = performance.now() + 120;
    dragStartPointerRef.current = null;
    dragPointerRef.current = null;
    setDragging(false);
    setActiveId(null);
  }, [isEditMode, dragging, activeId]);

  function onDragStart(e: DragStartEvent) {
    if (!isEditMode) {
      onEditModeChange(true);
    }

    blockOpenUntilRef.current = performance.now() + 250;
    lastAutoPageTurnRef.current = 0;

    const dragStartPoint = getPointFromEvent(e.activatorEvent);
    dragStartPointerRef.current = dragStartPoint;
    dragPointerRef.current = dragStartPoint;

    setActiveId(String(e.active.id));
    setDragging(true);
  }

  function onDragCancel(_: DragCancelEvent) {
    blockOpenUntilRef.current = performance.now() + 120;
    dragStartPointerRef.current = null;
    dragPointerRef.current = null;
    setDragging(false);
    setActiveId(null);
  }

  function getGridSlotFromPointer(pointerX: number, pointerY: number) {
    const pagesEl = pagesRef.current;
    if (!pagesEl) return null;

    const rect = pagesEl.getBoundingClientRect();
    const gridLeft = rect.left + GRID_PADDING;
    const gridRight = rect.right - GRID_PADDING;
    const gridTop = rect.top + PAGES_TOP_PADDING + GRID_PADDING;
    const gridBottom = gridTop + state.rows * GRID_ROW_HEIGHT + (state.rows - 1) * GRID_GAP;

    if (
      pointerX < gridLeft ||
      pointerX > gridRight ||
      pointerY < gridTop ||
      pointerY > gridBottom
    ) {
      return null;
    }

    const gridWidth = gridRight - gridLeft;
    const cellWidth = (gridWidth - GRID_GAP * (state.cols - 1)) / state.cols;
    const rawX = (pointerX - gridLeft) / (cellWidth + GRID_GAP);
    const rawY = (pointerY - gridTop) / (GRID_ROW_HEIGHT + GRID_GAP);
    const x = Math.max(0, Math.min(state.cols - 1, Math.floor(rawX)));
    const y = Math.max(0, Math.min(state.rows - 1, Math.floor(rawY)));
    return { x, y };
  }

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    blockOpenUntilRef.current = performance.now() + 120;
    setDragging(false);

    const activeId = String(active.id);

    setState((prev) => {
      const pointer = dragPointerRef.current;
      const pointerSlot = pointer ? getGridSlotFromPointer(pointer.x, pointer.y) : null;

      if (!over) {
        if (!pointerSlot) return prev;
        return moveToSlotSwapToward(
          prev,
          activeId,
          { type: 'page', pageIndex: pageRef.current },
          pointerSlot.x,
          pointerSlot.y
        );
      }

      const overId = String(over.id);
      const slot = parseSlotId(overId);

      if (slot) {
        if (slot.type === 'dock') {
          return moveToSlotSwapToward(prev, activeId, { type: 'dock' }, slot.x, 0);
        }

        if (pointerSlot) {
          return moveToSlotSwapToward(
            prev,
            activeId,
            { type: 'page', pageIndex: pageRef.current },
            pointerSlot.x,
            pointerSlot.y
          );
        }

        return moveToSlotSwapToward(
          prev,
          activeId,
          { type: 'page', pageIndex: slot.pageIndex },
          slot.x,
          slot.y
        );
      }

      const overPlacement = findPlacement(prev, overId);
      if (!overPlacement) return prev;

      if (overPlacement.container === 'dock') {
        return moveToSlotSwapToward(prev, activeId, { type: 'dock' }, overPlacement.x, 0);
      }

      if (pointerSlot) {
        return moveToSlotSwapToward(
          prev,
          activeId,
          { type: 'page', pageIndex: pageRef.current },
          pointerSlot.x,
          pointerSlot.y
        );
      }

      return moveToSlotSwapToward(
        prev,
        activeId,
        { type: 'page', pageIndex: overPlacement.pageIndex ?? 0 },
        overPlacement.x,
        overPlacement.y
      );
    });

    dragStartPointerRef.current = null;
    dragPointerRef.current = null;
    setActiveId(null);
  }

  function onDragMove(e: DragMoveEvent) {
    if (!dragging) return;
    const pagesEl = pagesRef.current;
    if (!pagesEl) return;
    const pageRect = pagesEl.getBoundingClientRect();

    const startPointer = dragStartPointerRef.current;
    if (startPointer) {
      dragPointerRef.current = {
        x: startPointer.x + e.delta.x,
        y: startPointer.y + e.delta.y,
      };
    } else {
      const activeRect = e.active.rect.current.translated ?? e.active.rect.current.initial;
      if (activeRect) {
        dragPointerRef.current = {
          x: activeRect.left + activeRect.width / 2,
          y: activeRect.top + activeRect.height / 2,
        };
      }
    }

    const now = performance.now();
    if (now - lastAutoPageTurnRef.current < 260) return;

    const pointerX = dragPointerRef.current?.x;
    if (pointerX === undefined) return;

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

  const clearAppTransitionTimer = () => {
    if (!appTransitionTimerRef.current) return;
    window.clearTimeout(appTransitionTimerRef.current);
    appTransitionTimerRef.current = null;
  };

  const startOpenApp = (id: string) => {
    if (!appMap.has(id)) return false;

    clearAppTransitionTimer();
    setRenderedAppId(id);
    setAppTransitionState('opening');

    appTransitionTimerRef.current = window.setTimeout(() => {
      setAppTransitionState('open');
      appTransitionTimerRef.current = null;
    }, APP_TRANSITION_MS);

    return true;
  };

  const hasAppOverlay = renderedAppId !== null;

  function handleOpen(id: string) {
    if (performance.now() < blockOpenUntilRef.current) return;
    if (isEditMode) return;
    if (hasAppOverlay) return;
    if (dragging || activeId) return;
    startOpenApp(id);
  }

  function handleHoldToEdit() {
    if (isEditMode) return;
    blockOpenUntilRef.current = performance.now() + 320;
    onEditModeChange(true);
  }

  function closeOpenedApp() {
    if (!renderedAppId) return;

    clearAppTransitionTimer();
    setAppTransitionState('closing');
    appTransitionTimerRef.current = window.setTimeout(() => {
      setRenderedAppId(null);
      setAppTransitionState('closed');
      appTransitionTimerRef.current = null;
    }, APP_TRANSITION_MS);
  }

  function deleteApp(id: string) {
    if (!isEditMode) return;

    setState((prev) => {
      const placement = findPlacement(prev, id);
      if (!placement || placement.kind !== 'app') return prev;

      const next = removePlacement(prev, id);
      const hidden = new Set(next.hiddenAppIds ?? []);
      hidden.add(id);
      next.hiddenAppIds = Array.from(hidden);

      if (placement.container === 'dock') {
        return repackContainer(next, { type: 'dock' });
      }

      return repackContainer(next, { type: 'page', pageIndex: placement.pageIndex ?? 0 });
    });
  }

  function onPointerDown(ev: React.PointerEvent) {
    if (dragging || hasAppOverlay) return;
    swipeRef.current = { startX: ev.clientX, startY: ev.clientY, moved: false };
  }

  function onPointerMove(ev: React.PointerEvent) {
    if (dragging || hasAppOverlay) return;
    if (!swipeRef.current) return;

    const dx = ev.clientX - swipeRef.current.startX;
    const dy = ev.clientY - swipeRef.current.startY;

    if (Math.abs(dy) > 18 && Math.abs(dy) > Math.abs(dx)) {
      swipeRef.current = null;
      return;
    }

    if (Math.abs(dx) > 12) swipeRef.current.moved = true;
  }

  function onPointerUp(ev: React.PointerEvent) {
    if (dragging || hasAppOverlay) return;
    if (!swipeRef.current) return;

    const dx = ev.clientX - swipeRef.current.startX;
    const moved = swipeRef.current.moved;
    swipeRef.current = null;
    if (!moved) return;

    const threshold = 60;
    if (dx <= -threshold) {
      setPage((p) => {
        const next = Math.min(p + 1, state.pages - 1);
        pageRef.current = next;
        return next;
      });
    } else if (dx >= threshold) {
      setPage((p) => {
        const next = Math.max(p - 1, 0);
        pageRef.current = next;
        return next;
      });
    }
  }

  const translateX = `translateX(-${page * 100}%)`;
  const overlayItem = activeId ? registryMap.get(activeId) : null;
  const renderedApp = renderedAppId ? appMap.get(renderedAppId) : null;
  const RenderedAppComponent = renderedApp?.component;

  const collisionDetection: CollisionDetection = (args) => {
    const currentPage = pageRef.current;

    const filteredDroppables = args.droppableContainers.filter((c) => {
      const id = String(c.id);
      const slot = parseSlotId(id);

      // Allow sortable tiles (non-slot ids) to still work
      if (!slot) return true;

      if (slot.type === 'dock') return true;
      if (slot.type === 'page') return slot.pageIndex === currentPage;

      return true;
    });

    const filteredArgs = { ...args, droppableContainers: filteredDroppables };

    const pointer = pointerWithin(filteredArgs);
    if (pointer?.length) return pointer;

    return closestCenter(filteredArgs);
  };

  const statusBarStyle = useStatusBarStyle();

  useEffect(() => {
    if (!forcedOpenAppId) return;

    const opened = startOpenApp(forcedOpenAppId);
    onForcedOpenHandled?.(opened);
  }, [forcedOpenAppId, onForcedOpenHandled]);

  useEffect(() => {
    const onOpenAppIntent = (event: Event) => {
      const detail = (event as CustomEvent<OpenAppIntentDetail>).detail;
      if (!detail || typeof detail !== 'object') return;

      const rawAppId = typeof detail.appId === 'string' ? detail.appId : '';
      const appId = rawAppId.trim().toLowerCase();
      if (!appId) return;

      startOpenApp(appId);
    };

    window.addEventListener('syphone:open-app', onOpenAppIntent as EventListener);
    return () => window.removeEventListener('syphone:open-app', onOpenAppIntent as EventListener);
  }, [startOpenApp]);

  const appScreenClassName = `${classes.appScreen} ${
    appTransitionState === 'opening'
      ? classes.appScreenOpening
      : appTransitionState === 'closing'
        ? classes.appScreenClosing
        : ''
  }`.trim();

  return (
    <Box className={classes.root}>
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        onDragStart={onDragStart}
        onDragMove={onDragMove}
        onDragCancel={onDragCancel}
        onDragEnd={onDragEnd}
      >
        <Box
          ref={pagesRef}
          className={classes.pages}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
        >
          <Box
            className={`${classes.pagesInner} ${dragging ? classes.pagesInnerDragging : ''}`}
            style={{ transform: translateX }}
          >
            {Array.from({ length: state.pages }).map((_, i) => (
              <div key={i} className={classes.pageSlide}>
                <PageGrid
                  state={state}
                  registryMap={registryMap}
                  pageIndex={i}
                  showSlots={dragging && page === i}
                  onOpen={handleOpen}
                  editMode={isEditMode}
                  onDeleteApp={deleteApp}
                  onHoldToEdit={handleHoldToEdit}
                />
              </div>
            ))}
          </Box>

          <HomePager page={page} pages={state.pages} onChange={setPage} />
        </Box>

        <Dock
          state={state}
          registryMap={registryMap}
          showSlots={dragging}
          onOpen={handleOpen}
          editMode={isEditMode}
          onDeleteApp={deleteApp}
          onHoldToEdit={handleHoldToEdit}
        />

        <DragOverlay dropAnimation={null} adjustScale={false} modifiers={[snapCenterToCursor]}>
          {overlayItem ? (
            <Box className={classes.dragOverlay}>
              <TilePreview item={overlayItem} />
            </Box>
          ) : null}
        </DragOverlay>
      </DndContext>

      {RenderedAppComponent ? (
        <Box className={appScreenClassName}>
          <div
            className={classes.homeButton}
            style={{
              backgroundColor: statusBarStyle === 'dark' ? '#000' : '#fff',
              left: '50%',
            }}
            onClick={() => closeOpenedApp()}
          />

          <Box className={classes.appContent}>
            <Suspense fallback={null}>
              <RenderedAppComponent />
            </Suspense>
          </Box>
        </Box>
      ) : null}
    </Box>
  );
}
