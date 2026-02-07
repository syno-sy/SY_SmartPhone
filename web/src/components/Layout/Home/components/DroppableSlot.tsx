import { useDroppable } from '@dnd-kit/core';
import { Box } from '@mantine/core';
import classes from '../HomeLayout.module.css';

export function DroppableSlot({
  id,
  active,
}: {
  id: string;
  active: boolean;
}) {
  const { isOver, setNodeRef } = useDroppable({ id });
  return (
    <Box
      ref={setNodeRef}
      className={`${classes.slot} ${active ? classes.slotActive : ''} ${isOver ? classes.slotOver : ''}`}
    />
  );
}
