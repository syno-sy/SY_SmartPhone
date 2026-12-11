import { useDroppable } from '@dnd-kit/core';
import classes from '../HomeLayout.module.css';

export function DroppableSlot({ id }: { id: string }) {
  const { isOver, setNodeRef } = useDroppable({ id });

  return (
    <div
      ref={setNodeRef}
      className={isOver ? `${classes.slot} ${classes.slotOver}` : classes.slot}
    />
  );
}
