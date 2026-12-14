import { useRef, useState, type CSSProperties } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Box, UnstyledButton } from '@mantine/core';
import { useResizeObserver } from '@mantine/hooks';
import island from '../../../../sy-assets/maps/island.webp';
import satellite from '../../../../sy-assets/maps/satellite.webp';
import streets from '../../../../sy-assets/maps/streets.webp';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { Glass } from '../../Glass';
import classes from './Maps.module.css';

export type Point = { x: number; y: number };
export type Player = Point & { heading: number; area?: string };
export type Pin = Point & { id: string; name: string };
export type Layer = 'streets' | 'satellite' | 'island';
const layers = { streets, satellite, island };
const mainland = {
  left: -117.3 / 0.02072,
  top: 172.8 / 0.0205,
  width: 256 / 0.02072,
  height: 256 / 0.0205,
};
const cayo = { left: 3690, top: -4175, width: 2050, height: 1980 };
export const onIsland = ({ x, y }: Point) =>
  x >= cayo.left && x <= cayo.left + cayo.width && y <= cayo.top && y >= cayo.top - cayo.height;
export const islandCenter = { x: 4715, y: -5165 };
export const city = { x: 215, y: -925 };

type Props = {
  layer: Layer;
  center: Point;
  player?: Player;
  pins: Pin[];
  onMove: (p: Point) => void;
  onPick: (p: Pin) => void;
  /** Show + and - buttons over the map. */
  zoomControls?: boolean;
  /** A chosen spot: a dot with an optional label bubble above it. */
  marker?: Point & { label?: string };
  /** Starting zoom, 0.36 to 3.5. */
  initialZoom?: number;
};
export default function MapView({
  layer,
  center,
  player,
  pins,
  onMove,
  onPick,
  zoomControls,
  marker,
  initialZoom = 1,
}: Props) {
  const { t } = useLocales();
  const [zoom, setZoom] = useState(initialZoom);
  const drag = useRef<{ x: number; y: number; origin: Point; moved: boolean } | null>(null);
  const isIsland = layer === 'island';
  const bounds = isIsland ? cayo : mainland;
  const width = (isIsland ? 960 : 1900) / zoom;
  const [canvasRef, boundsRect] = useResizeObserver<HTMLDivElement>();
  const height = width * (boundsRect.width ? boundsRect.height / boundsRect.width : 1);
  const position = (pt: Point): CSSProperties => ({
    left: (0.5 + (pt.x - center.x) / width) * 100 + '%',
    top: (0.5 + (center.y - pt.y) / height) * 100 + '%',
  });
  function scale(factor: number) {
    setZoom((z) => Math.max(0.36, Math.min(3.5, z * factor)));
  }
  function constrain(p: Point) {
    return {
      x: Math.max(bounds.left, Math.min(bounds.left + bounds.width, p.x)),
      y: Math.min(bounds.top, Math.max(bounds.top - bounds.height, p.y)),
    };
  }
  return (
    <Box
      ref={canvasRef}
      className={classes.canvas}
      data-layer={layer}
      tabIndex={0}
      aria-label={t('maps.zoom')}
      onWheel={(e) => scale(e.deltaY < 0 ? 1.25 : 0.8)}
      onKeyDown={(e) => {
        if (e.key === '+' || e.key === '=') scale(1.25);
        if (e.key === '-') scale(0.8);
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, origin: center, moved: false };
      }}
      onPointerMove={(e) => {
        const from = drag.current;
        if (!from || !e.isPrimary) return;
        const dx = e.clientX - from.x,
          dy = e.clientY - from.y;
        if (!from.moved && Math.hypot(dx, dy) < 5) return;
        from.moved = true;
        const rect = e.currentTarget.getBoundingClientRect();
        onMove(
          constrain({
            x: from.origin.x - (dx * width) / rect.width,
            y: from.origin.y + (dy * height) / rect.height,
          })
        );
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onPointerUp={(e) => {
        if (!e.isPrimary) return;
        const from = drag.current;
        drag.current = null;
        if (!from || from.moved) return;
        const r = e.currentTarget.getBoundingClientRect();
        const point = {
          x: center.x + ((e.clientX - r.left) / r.width - 0.5) * width,
          y: center.y - ((e.clientY - r.top) / r.height - 0.5) * height,
        };
        const valid = constrain(point);
        if (valid.x === point.x && valid.y === point.y) onPick({ ...point, id: '', name: '' });
      }}
    >
      <Box
        component="img"
        draggable={false}
        alt=""
        src={layers[layer]}
        className={classes.image}
        style={{
          ...position({ x: bounds.left, y: bounds.top }),
          width: (bounds.width / width) * 100 + '%',
          height: (bounds.height / height) * 100 + '%',
        }}
      />
      {pins
        .filter((p) => onIsland(p) === isIsland)
        .map((pin) => (
          <UnstyledButton
            key={pin.id}
            className={classes.pin}
            style={position(pin)}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onPick(pin)}
          >
            <Icon icon="solar:map-point-bold" />
            <Box component="span">{pin.name}</Box>
          </UnstyledButton>
        ))}
      {marker && onIsland(marker) === isIsland && (
        <Box className={classes.marker} style={position(marker)}>
          {marker.label && <span>{marker.label}</span>}
        </Box>
      )}
      {zoomControls && (
        <Glass className={classes.zoom} onPointerDown={(e) => e.stopPropagation()}>
          {(
            [
              ['maps.zoomIn', 'lucide:plus', 1.25],
              ['maps.zoomOut', 'lucide:minus', 0.8],
            ] as const
          ).map(([label, icon, factor]) => (
            <ActionIcon
              key={label}
              aria-label={t(label)}
              onClick={() => scale(factor)}
              radius="xl"
              size={u(38)}
              variant="transparent"
              c="white"
            >
              <Icon icon={icon} fontSize="1.2em" />
            </ActionIcon>
          ))}
        </Glass>
      )}
      {player && onIsland(player) === isIsland && (
        <Box
          className={classes.me}
          style={{ ...position(player), rotate: -player.heading + 'deg' }}
        />
      )}
    </Box>
  );
}
