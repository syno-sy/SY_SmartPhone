import { useDroppable } from '@dnd-kit/core';
import { Box } from '@mantine/core';
import classes from '../HomeLayout.module.css';

function ActiveDroppableSlot({ id }: { id: string }) {
  const { isOver, setNodeRef } = useDroppable({ id });
  return (
    <Box
      ref={setNodeRef}
      className={`${classes.slot} ${classes.slotActive} ${isOver ? classes.slotOver : ''}`}
    />
  );
}

export function DroppableSlot({
  id,
  active,
}: {
  id: string;
  active: boolean;
}) {
  if (!active) return <Box className={classes.slot} />;
  return <ActiveDroppableSlot id={id} />;
}
