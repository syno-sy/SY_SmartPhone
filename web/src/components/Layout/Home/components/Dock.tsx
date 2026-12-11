import { Box } from '@mantine/core';
import { getContainerPlacements } from '../engine/homeEngine';
import type { HomeLayoutState, RegistryItem } from '../engine/homeTypes';
import { dockSlotId } from '../engine/slotIds';
import { DroppableSlot } from './DroppableSlot';
import { HomeTile } from './HomeTile';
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
  onOpen: (id: string, icon: DOMRect) => void;
  showSlots: boolean;
  editMode: boolean;
  onDeleteApp: (id: string) => void;
  onHoldToEdit: () => void;
}) {
  const placements = getContainerPlacements(state, { type: 'dock' });
  const sorted = placements.slice().sort((a, b) => a.x - b.x);
  const gridStyle = { gridTemplateColumns: `repeat(${state.dockCols}, minmax(0, 1fr))` };
  return (
    <Box className={classes.dockWrapper}>
      {showSlots && (
        <Box className={classes.dockSlots} style={gridStyle}>
          {Array.from({ length: state.dockCols }).map((_, x) => (
            <DroppableSlot key={x} id={dockSlotId(x)} />
          ))}
        </Box>
      )}

      <Box className={classes.dock} style={gridStyle}>
        {sorted.map((p) => {
          const item = registryMap.get(p.id);
          if (!item) return null;
          return (
            <Box key={p.id} style={{ gridColumn: p.x + 1 }}>
              <HomeTile
                item={item}
                showTitle={false}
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
