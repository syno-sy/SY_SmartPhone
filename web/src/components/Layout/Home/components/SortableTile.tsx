import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Box, Text } from '@mantine/core';
import type { RegistryItem } from '../engine/homeTypes';
import classes from '../HomeLayout.module.css';

export function SortableTile({
  item,
  w = 1,
  onClick,
  showTitle = true,
}: {
  item: RegistryItem;
  w?: number;
  onClick?: () => void;
  showTitle?: boolean;
}) {
  const isWidget = item.kind === 'widget';
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
    width: '100%',
    height: isWidget ? '100%' : undefined,
    touchAction: 'none',
  };
  return (
    <Box
      ref={setNodeRef}
      style={style}
      className={`${classes.tile} ${isWidget ? classes.widgetTile : ''}`}
      data-w={w}
      onClick={onClick}
      {...attributes}
      {...listeners}
    >
      <Box className={isWidget ? classes.widgetBody : classes.icon}>{item.icon}</Box>
      {showTitle && !isWidget && (
        <Text size="xs" ta="center" className={classes.title}>
          {item.title}
        </Text>
      )}
    </Box>
  );
}
