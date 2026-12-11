import { Box } from '@mantine/core';
import { getContainerPlacements } from '../engine/homeEngine';
import type { HomeLayoutState, RegistryItem } from '../engine/homeTypes';
import { pageSlotId } from '../engine/slotIds';
import { DroppableSlot } from './DroppableSlot';
import { HomeTile } from './HomeTile';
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
  onOpen: (id: string, icon: DOMRect) => void;
  showSlots: boolean;
  editMode: boolean;
  onDeleteApp: (id: string) => void;
  onHoldToEdit: () => void;
}) {
  const placements = getContainerPlacements(state, { type: 'page', pageIndex });
  const sorted = placements.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const gridStyle = { gridTemplateColumns: `repeat(${state.cols}, minmax(0, 1fr))` };

  return (
    <Box className={classes.page}>
      {showSlots ? (
        <Box className={classes.gridSlots} style={gridStyle}>
          {Array.from({ length: state.rows }).map((_, y) =>
            Array.from({ length: state.cols }).map((_, x) => (
              <DroppableSlot key={`${x}-${y}`} id={pageSlotId(pageIndex, x, y)} />
            ))
          )}
        </Box>
      ) : null}

      <Box className={classes.grid} style={gridStyle}>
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
              <HomeTile
                item={item}
                w={p.w}
                onClick={(icon) => onOpen(p.id, icon)}
                editMode={editMode}
                onDelete={onDeleteApp}
                onHoldToEdit={onHoldToEdit}
              />
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
