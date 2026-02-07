import type { AppId, ContainerKey, HomeLayoutState, Placement, RegistryItem } from './homeTypes';
function sameContainer(a: Placement, c: ContainerKey) {
    if (c.type === 'dock')
        return a.container === 'dock';
    return a.container === 'page' && a.pageIndex === c.pageIndex;
}
function containerCapacity(state: HomeLayoutState, c: ContainerKey) {
    if (c.type === 'dock')
        return { cols: state.dockCols, rows: 1 };
    return { cols: state.cols, rows: state.rows };
}
function cloneState(state: HomeLayoutState): HomeLayoutState {
    return {
        ...state,
        placements: state.placements.map((p) => ({ ...p })),
    };
}
export function defaultState(): HomeLayoutState {
    return {
        version: 1,
        cols: 4,
        rows: 5,
        dockCols: 4,
        pages: 2,
        placements: [],
    };
}
export function normalizeWithRegistry(state: HomeLayoutState, registry: RegistryItem[]): HomeLayoutState {
    const next = cloneState(state);
    const regIds = new Set(registry.map((r) => r.id));
    next.placements = next.placements.filter((p) => regIds.has(p.id));
    if (next.pages < 1)
        next.pages = 1;
    const existing = new Set(next.placements.map((p) => p.id));
    const missing = registry.filter((r) => !existing.has(r.id));
    for (const item of missing) {
        const kind = item.kind ?? 'app';
        const size = item.defaultSize ?? { w: 1, h: 1 };
        next.placements.push(placeAuto(next, {
            id: item.id,
            kind,
            w: size.w,
            h: size.h,
        }));
    }
    return repackAll(next);
}
export function getContainerPlacements(state: HomeLayoutState, c: ContainerKey) {
    return state.placements.filter((p) => sameContainer(p, c));
}
export function removePlacement(state: HomeLayoutState, id: AppId): HomeLayoutState {
    const next = cloneState(state);
    next.placements = next.placements.filter((p) => p.id !== id);
    return next;
}
export function findPlacement(state: HomeLayoutState, id: AppId) {
    return state.placements.find((p) => p.id === id);
}
type OccupyCell = `${number},${number}`;
function buildOccupancy(placements: Placement[]) {
    const occ = new Set<OccupyCell>();
    for (const p of placements) {
        for (let dy = 0; dy < p.h; dy++) {
            for (let dx = 0; dx < p.w; dx++) {
                occ.add(`${p.x + dx},${p.y + dy}`);
            }
        }
    }
    return occ;
}
function fits(occ: Set<OccupyCell>, cols: number, rows: number, x: number, y: number, w: number, h: number) {
    if (x < 0 || y < 0)
        return false;
    if (x + w > cols)
        return false;
    if (y + h > rows)
        return false;
    for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
            if (occ.has(`${x + dx},${y + dy}`))
                return false;
        }
    }
    return true;
}
function firstFitSlot(occ: Set<OccupyCell>, cols: number, rows: number, w: number, h: number) {
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            if (fits(occ, cols, rows, x, y, w, h))
                return { x, y };
        }
    }
    return null;
}
function ensurePageCount(state: HomeLayoutState, pageIndex: number) {
    const next = cloneState(state);
    if (pageIndex >= next.pages)
        next.pages = pageIndex + 1;
    return next;
}
function placeAuto(state: HomeLayoutState, partial: Pick<Placement, 'id' | 'kind' | 'w' | 'h'>): Placement {
    for (let pageIndex = 0; pageIndex < state.pages; pageIndex++) {
        const c: ContainerKey = { type: 'page', pageIndex };
        const { cols, rows } = containerCapacity(state, c);
        const items = getContainerPlacements(state, c);
        const occ = buildOccupancy(items);
        const slot = firstFitSlot(occ, cols, rows, partial.w, partial.h);
        if (slot) {
            return {
                ...partial,
                container: 'page',
                pageIndex,
                x: slot.x,
                y: slot.y,
            };
        }
    }
    const newPage = state.pages;
    const c: ContainerKey = { type: 'page', pageIndex: newPage };
    const { cols, rows } = containerCapacity(state, c);
    const occ = new Set<OccupyCell>();
    const slot = firstFitSlot(occ, cols, rows, partial.w, partial.h) ?? { x: 0, y: 0 };
    return {
        ...partial,
        container: 'page',
        pageIndex: newPage,
        x: slot.x,
        y: slot.y,
    };
}
export function repackContainer(state: HomeLayoutState, c: ContainerKey): HomeLayoutState {
    const next = cloneState(state);
    const { cols, rows } = containerCapacity(next, c);
    const items = getContainerPlacements(next, c)
        .slice()
        .sort((a, b) => (a.y - b.y) || (a.x - b.x));
    const ids = new Set(items.map((i) => i.id));
    next.placements = next.placements.filter((p) => !ids.has(p.id));
    const occ = new Set<OccupyCell>();
    for (const item of items) {
        const slot = firstFitSlot(occ, cols, rows, item.w, item.h);
        if (!slot) {
            if (c.type === 'page') {
                const targetPage = c.pageIndex + 1;
                const ensured = ensurePageCount(next, targetPage);
                return repackAll(addPlacement(ensured, {
                    ...item,
                    container: 'page',
                    pageIndex: targetPage,
                    x: 0,
                    y: 0,
                }));
            }
            continue;
        }
        for (let dy = 0; dy < item.h; dy++) {
            for (let dx = 0; dx < item.w; dx++) {
                occ.add(`${slot.x + dx},${slot.y + dy}`);
            }
        }
        next.placements.push({
            ...item,
            container: c.type === 'dock' ? 'dock' : 'page',
            pageIndex: c.type === 'page' ? c.pageIndex : undefined,
            x: slot.x,
            y: slot.y,
        });
    }
    return next;
}
export function repackAll(state: HomeLayoutState): HomeLayoutState {
    let next = cloneState(state);
    next = repackContainer(next, { type: 'dock' });
    for (let i = 0; i < next.pages; i++) {
        next = repackContainer(next, { type: 'page', pageIndex: i });
    }
    return next;
}
export function addPlacement(state: HomeLayoutState, placement: Placement): HomeLayoutState {
    const next = cloneState(state);
    next.placements.push({ ...placement });
    return next;
}
export function moveToContainer(state: HomeLayoutState, id: AppId, target: ContainerKey, targetX?: number, targetY?: number): HomeLayoutState {
    const current = findPlacement(state, id);
    if (!current)
        return state;
    let next = removePlacement(state, id);
    next = target.type === 'page' ? ensurePageCount(next, target.pageIndex) : next;
    const { cols, rows } = containerCapacity(next, target);
    const items = getContainerPlacements(next, target);
    const occ = buildOccupancy(items);
    let x = targetX ?? current.x;
    let y = targetY ?? current.y;
    if (!fits(occ, cols, rows, x, y, current.w, current.h)) {
        const slot = firstFitSlot(occ, cols, rows, current.w, current.h);
        if (!slot) {
            if (target.type === 'page') {
                const spillTo = target.pageIndex + 1;
                next = ensurePageCount(next, spillTo);
                return moveToContainer(next, id, { type: 'page', pageIndex: spillTo });
            }
            x = 0;
            y = 0;
        }
        else {
            x = slot.x;
            y = slot.y;
        }
    }
    next = addPlacement(next, {
        ...current,
        container: target.type === 'dock' ? 'dock' : 'page',
        pageIndex: target.type === 'page' ? target.pageIndex : undefined,
        x,
        y,
    });
    next = repackContainer(next, target);
    const prevContainer: ContainerKey = current.container === 'dock'
        ? { type: 'dock' }
        : { type: 'page', pageIndex: current.pageIndex ?? 0 };
    next = repackContainer(next, prevContainer);
    return next;
}
function overlaps(a: Placement, b: Placement) {
    const ax2 = a.x + a.w - 1;
    const ay2 = a.y + a.h - 1;
    const bx2 = b.x + b.w - 1;
    const by2 = b.y + b.h - 1;
    return !(ax2 < b.x || bx2 < a.x || ay2 < b.y || by2 < a.y);
}
function sortReading(a: Placement, b: Placement) {
    return (a.y - b.y) || (a.x - b.x);
}
function containerKeyFromPlacement(p: Placement): ContainerKey {
    return p.container === 'dock' ? { type: 'dock' } : { type: 'page', pageIndex: p.pageIndex ?? 0 };
}
function sameContainerKey(a: ContainerKey, b: ContainerKey) {
    if (a.type !== b.type)
        return false;
    if (a.type === 'dock')
        return true;
    if ('pageIndex' in a && 'pageIndex' in b)
        return a.pageIndex === b.pageIndex;
    return false;
}
function clampIntoContainer(state: HomeLayoutState, c: ContainerKey, p: Placement) {
    const { cols, rows } = containerCapacity(state, c);
    const x = Math.max(0, Math.min(p.x, cols - p.w));
    const y = Math.max(0, Math.min(p.y, rows - p.h));
    return { ...p, x, y };
}
function pushForwardFrom(state: HomeLayoutState, c: ContainerKey, anchor: Placement): HomeLayoutState {
    let next = cloneState(state);
    const { cols, rows } = containerCapacity(next, c);
    const inContainer = getContainerPlacements(next, c).slice().sort(sortReading);
    const occ = buildOccupancy([anchor]);
    const ids = new Set(inContainer.map((p) => p.id));
    next.placements = next.placements.filter((p) => !ids.has(p.id));
    next.placements.push(anchor);
    for (const item of inContainer) {
        if (item.id === anchor.id)
            continue;
        const slot = firstFitSlot(occ, cols, rows, item.w, item.h);
        if (!slot) {
            if (c.type === 'page') {
                const spillTo = c.pageIndex + 1;
                next = ensurePageCount(next, spillTo);
                next.placements.push({
                    ...item,
                    container: 'page',
                    pageIndex: spillTo,
                    x: 0,
                    y: 0,
                });
                continue;
            }
            continue;
        }
        for (let dy = 0; dy < item.h; dy++) {
            for (let dx = 0; dx < item.w; dx++)
                occ.add(`${slot.x + dx},${slot.y + dy}`);
        }
        next.placements.push({
            ...item,
            container: c.type === 'dock' ? 'dock' : 'page',
            pageIndex: c.type === 'page' ? c.pageIndex : undefined,
            x: slot.x,
            y: slot.y,
        });
    }
    return next;
}
export function moveToSlotSwapToward(state: HomeLayoutState, id: AppId, target: ContainerKey, x: number, y: number): HomeLayoutState {
    const current = findPlacement(state, id);
    if (!current)
        return state;
    const prevC = containerKeyFromPlacement(current);
    let next = removePlacement(state, id);
    next = target.type === 'page' ? ensurePageCount(next, target.pageIndex) : next;
    const moved: Placement = clampIntoContainer(next, target, {
        ...current,
        container: target.type === 'dock' ? 'dock' : 'page',
        pageIndex: target.type === 'page' ? target.pageIndex : undefined,
        x,
        y,
    });
    next = addPlacement(next, moved);
    const items = getContainerPlacements(next, target).filter((p) => p.id !== moved.id);
    const hasOverlap = items.some((p) => overlaps(p, moved));
    if (hasOverlap) {
        next = removePlacement(next, moved.id);
        next = pushForwardFrom(next, target, moved);
    }
    if (!sameContainerKey(prevC, target)) {
        next = repackContainer(next, prevC);
    }
    return next;
}
