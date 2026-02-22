import { useEffect, useRef } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Box, Text } from '@mantine/core';
import { useLocales } from '../../../../providers/LocaleProvider';
import { useMessageUnread } from '../../../../stores/messageUnread';
import type { RegistryItem } from '../engine/homeTypes';
import classes from '../HomeLayout.module.css';

const HOLD_TO_EDIT_DELAY_MS = 800;
const HOLD_MOVE_CANCEL_TOLERANCE = 12;

export function SortableTile({
  item,
  w = 1,
  onClick,
  showTitle = true,
  editMode = false,
  onDelete,
  onHoldToEdit,
}: {
  item: RegistryItem;
  w?: number;
  onClick?: () => void;
  showTitle?: boolean;
  editMode?: boolean;
  onDelete?: (id: string) => void;
  onHoldToEdit?: () => void;
}) {
  const { t } = useLocales();
  const isWidget = item.kind === 'widget';
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<{ x: number; y: number } | null>(null);
  const unreadState = useMessageUnread();

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  const unreadBadgeCount =
    item.kind === 'app' && item.id === 'message' ? Math.min(999, unreadState.total) : 0;

  function clearHoldTimer() {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    holdStartRef.current = null;
  }

  function onPointerDownCapture(event: React.PointerEvent) {
    if (editMode || isWidget || !onHoldToEdit) return;
    if (event.button !== 0) return;

    clearHoldTimer();
    holdStartRef.current = { x: event.clientX, y: event.clientY };
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      holdStartRef.current = null;
      onHoldToEdit();
    }, HOLD_TO_EDIT_DELAY_MS);
  }

  function onPointerMoveCapture(event: React.PointerEvent) {
    if (!holdTimerRef.current || !holdStartRef.current) return;

    const dx = Math.abs(event.clientX - holdStartRef.current.x);
    const dy = Math.abs(event.clientY - holdStartRef.current.y);
    if (dx > HOLD_MOVE_CANCEL_TOLERANCE || dy > HOLD_MOVE_CANCEL_TOLERANCE) {
      clearHoldTimer();
    }
  }

  useEffect(() => clearHoldTimer, []);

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
      onPointerDownCapture={onPointerDownCapture}
      onPointerMoveCapture={onPointerMoveCapture}
      onPointerUpCapture={clearHoldTimer}
      onPointerCancelCapture={clearHoldTimer}
      onMouseLeave={clearHoldTimer}
      {...attributes}
      {...listeners}
    >
      <Box className={classes.tileContent}>
        <Box
          className={`${isWidget ? classes.widgetBody : classes.icon} ${editMode && !isWidget ? classes.iconEditing : ''}`}
        >
          {item.icon}
          {unreadBadgeCount > 0 && (
            <span className={classes.appUnreadBadge}>
              {unreadBadgeCount > 99 ? '99+' : unreadBadgeCount}
            </span>
          )}
        </Box>
        {showTitle && !isWidget && (
          <Text size="xs" ta="center" className={classes.title}>
            {item.title}
          </Text>
        )}
      </Box>
      {editMode && !isWidget && !isDragging && (
        <button
          type="button"
          className={classes.deleteBadge}
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onDelete?.(item.id);
          }}
          aria-label={t('common.deleteItem', { name: item.title })}
        >
          -
        </button>
      )}
    </Box>
  );
}
