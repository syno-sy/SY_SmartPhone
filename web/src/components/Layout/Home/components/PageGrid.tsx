import { rectSortingStrategy, SortableContext } from '@dnd-kit/sortable';
import { Box } from '@mantine/core';
import { getContainerPlacements } from '../engine/homeEngine';
import type { HomeLayoutState, RegistryItem } from '../engine/homeTypes';
import { pageSlotId } from '../engine/slotIds';
import { DroppableSlot } from './DroppableSlot';
import { SortableTile } from './SortableTile';
import classes from '../HomeLayout.module.css';

export function PageGrid({
  state,
  registryMap,
  pageIndex,
  onOpen,
  showSlots,
  editMode,
  onDeleteApp,
  onHoldToEdit,
}: {
  state: HomeLayoutState;
  registryMap: Map<string, RegistryItem>;
  pageIndex: number;
  onOpen: (id: string) => void;
  showSlots: boolean;
  editMode: boolean;
  onDeleteApp: (id: string) => void;
  onHoldToEdit: () => void;
}) {
  const placements = getContainerPlacements(state, { type: 'page', pageIndex });
  const sorted = placements.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const ids = sorted.map((p) => p.id);

  return (
    <Box className={classes.page}>
      {showSlots ? (
        <Box className={`${classes.gridSlots} ${classes.gridSlotsActive}`}>
          {Array.from({ length: state.rows }).map((_, y) =>
            Array.from({ length: state.cols }).map((_, x) => (
              <DroppableSlot key={`${x}-${y}`} id={pageSlotId(pageIndex, x, y)} active={true} />
            ))
          )}
        </Box>
      ) : null}

      <SortableContext items={ids} strategy={rectSortingStrategy}>
        <Box className={classes.grid}>
          {sorted.map((p) => {
            const item = registryMap.get(p.id);
            if (!item) return null;
            return (
              <Box
                key={p.id}
                style={{
                  gridColumn: `${p.x + 1} / span ${p.w}`,
                  gridRow: `${p.y + 1} / span ${p.h}`,
                }}
              >
                <SortableTile
                  item={item}
                  w={p.w}
                  onClick={() => onOpen(p.id)}
                  editMode={editMode}
                  onDelete={onDeleteApp}
                  onHoldToEdit={onHoldToEdit}
                />
              </Box>
            );
          })}
        </Box>
      </SortableContext>
    </Box>
  );
}
