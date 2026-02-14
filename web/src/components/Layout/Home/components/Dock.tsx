import { rectSortingStrategy, SortableContext } from '@dnd-kit/sortable';
import { Box } from '@mantine/core';
import { getContainerPlacements } from '../engine/homeEngine';
import type { HomeLayoutState, RegistryItem } from '../engine/homeTypes';
import { dockSlotId } from '../engine/slotIds';
import { DroppableSlot } from './DroppableSlot';
import { SortableTile } from './SortableTile';
import classes from '../HomeLayout.module.css';

export function Dock({
  state,
  registryMap,
  onOpen,
  showSlots,
  editMode,
  onDeleteApp,
  onHoldToEdit,
}: {
  state: HomeLayoutState;
  registryMap: Map<string, RegistryItem>;
  onOpen: (id: string) => void;
  showSlots: boolean;
  editMode: boolean;
  onDeleteApp: (id: string) => void;
  onHoldToEdit: () => void;
}) {
  const placements = getContainerPlacements(state, { type: 'dock' });
  const sorted = placements.slice().sort((a, b) => a.x - b.x);
  const ids = sorted.map((p) => p.id);
  return (
    <Box className={classes.dockWrapper}>
      <Box className={`${classes.dockSlots} ${showSlots ? classes.dockSlotsActive : ''}`}>
        {Array.from({ length: state.dockCols }).map((_, x) => (
          <DroppableSlot key={x} id={dockSlotId(x)} active={showSlots} />
        ))}
      </Box>

      <SortableContext items={ids} strategy={rectSortingStrategy}>
        <Box className={classes.dock}>
          {sorted.map((p) => {
            const item = registryMap.get(p.id);
            if (!item) return null;
            return (
              <Box key={p.id} style={{ width: `${100 / state.dockCols}%` }}>
                <SortableTile
                  item={item}
                  w={1}
                  showTitle={false}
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
