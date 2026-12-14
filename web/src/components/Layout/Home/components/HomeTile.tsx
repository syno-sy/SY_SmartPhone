import { useEffect, useRef } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { ActionIcon, Box, Text } from '@mantine/core';
import { useLocales } from '../../../../providers/LocaleProvider';
import { useMessageUnread } from '../../../../stores/messageUnread';
import { useMissedCalls } from '../../../../stores/missedCalls';
import { useStoreApps } from '../../../Apps/AppStore/useStoreApps';
import { STORE_APPS } from '../../../Apps/registry';
import type { RegistryItem } from '../engine/homeTypes';
import classes from '../HomeLayout.module.css';

const HOLD_TO_EDIT_DELAY_MS = 800;
const HOLD_MOVE_CANCEL_TOLERANCE = 12;

export function HomeTile({
  item,
  w = 1,
  onClick,
  showTitle = true,
  editMode = false,
  onHoldToEdit,
}: {
  item: RegistryItem;
  w?: number;
  onClick?: (icon: DOMRect) => void;
  showTitle?: boolean;
  editMode?: boolean;
  onHoldToEdit?: () => void;
}) {
  const { t } = useLocales();
  const { storeApps, change } = useStoreApps();
  const removable =
    editMode && storeApps.includes(item.id) && STORE_APPS.some((app) => app.id === item.id);
  const isWidget = item.kind === 'widget';
  const iconRef = useRef<HTMLDivElement>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<{ x: number; y: number } | null>(null);
  const unreadState = useMessageUnread();
  const missedCalls = useMissedCalls();

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: item.id,
  });

  const unreadBadgeCount =
    item.kind !== 'app'
      ? 0
      : item.id === 'message'
        ? Math.min(999, unreadState.total)
        : item.id === 'phone'
          ? Math.min(999, missedCalls)
          : 0;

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
    opacity: isDragging ? 0 : 1,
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
      onClick={() => {
        if (iconRef.current) onClick?.(iconRef.current.getBoundingClientRect());
      }}
      onPointerDownCapture={onPointerDownCapture}
      onPointerMoveCapture={onPointerMoveCapture}
      onPointerUpCapture={clearHoldTimer}
      onPointerCancelCapture={clearHoldTimer}
      onMouseLeave={clearHoldTimer}
      {...attributes}
      {...listeners}
      role={isWidget ? 'group' : attributes.role}
      aria-label={isWidget ? item.title : undefined}
      tabIndex={isWidget ? undefined : attributes.tabIndex}
    >
      <Box className={classes.tileContent}>
        <Box
          ref={iconRef}
          data-app-icon={item.kind === 'app' ? item.id : undefined}
          inert={isWidget && editMode}
          className={`${isWidget ? classes.widgetBody : classes.icon} ${editMode && !isWidget ? classes.iconEditing : ''}`}
        >
          {item.icon}
          {removable && !isDragging && (
            <ActionIcon
              className={classes.removeApp}
              radius="xl"
              color="gray"
              size="xs"
              aria-label={t('common.deleteItem', { name: item.title })}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                void change(item.id, false);
              }}
            >
              −
            </ActionIcon>
          )}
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
    </Box>
  );
}
