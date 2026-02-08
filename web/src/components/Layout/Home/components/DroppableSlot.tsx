import { useDroppable } from '@dnd-kit/core';
import classes from '../HomeLayout.module.css';

export function DroppableSlot({ id, active }: { id: string; active: boolean }) {
  const { isOver, setNodeRef } = useDroppable({
    id,
    disabled: !active, // ✅ CRITICAL
  });

  return (
    <div
      ref={setNodeRef}
      className={[
        classes.slot,
        active ? classes.slotActive : '',
        isOver ? classes.slotOver : '',
      ].join(' ')}
    />
  );
}
