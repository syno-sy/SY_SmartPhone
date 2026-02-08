import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DndContext, DragEndEvent, useDraggable } from '@dnd-kit/core';
import { restrictToWindowEdges } from '@dnd-kit/modifiers';
import { Button, Slider, useComputedColorScheme } from '@mantine/core';
import { useViewportSize } from '@mantine/hooks';
import { useNuiEvent } from '../../hooks/useNuiEvent';
import { useLocales } from '../../providers/LocaleProvider';
import { useVisibility } from '../../providers/VisibilityProvider';
import { setStatusBarStyle } from '../../stores/statusBar';
import { useWallpaperStore } from '../../stores/wallpaper';
import { debugData } from '../../utils/debugData';
import { fetchNui } from '../../utils/fetchNui';
import { isEnvBrowser } from '../../utils/misc';
import PhoneNotification from '../Notifications/PhoneNotification';
import HomeLayout from './Home/HomeLayout';
import Island from './Island/Island';
import PhoneHeader from './PhoneHeader/PhoneHeader';
import classes from './PhoneLayout.module.css';

type DragPosition = {
  x: number;
  y: number;
};
debugData([
  { action: 'getPhonePosition', data: { x: 426.41143798828125, y: 143 } },
  // { action: 'setPhonePosition', data: { isDraggable: true } },
]);
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
const ViewPort_Padding = 2;
function DraggablePhone({
  position,
  isVisible,
  scale,
  onSavePosition,
}: {
  position: DragPosition;
  isVisible: boolean;
  scale: number;
  onSavePosition: () => void;
}) {
  const [canSetPhonePosition, setCanSetPhonePosition] = useState(false);
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: 'phone-layout',
    disabled: !canSetPhonePosition,
  });
  useNuiEvent<boolean>('setPhonePosition', (payload) => setCanSetPhonePosition(payload));
  const wrapperClassName =
    `${classes.phoneWrapper} ${isVisible ? classes.phonePopIn : classes.phonePopOut}`.trim();
  const style: React.CSSProperties = {
    transform: `translate3d(${transform?.x ?? 0}px, ${transform?.y ?? 0}px, 0) scale(${scale})`,
    cursor: canSetPhonePosition ? (isDragging ? 'grabbing' : 'grab') : 'default',
    transformOrigin: '50% 100%',
  };

  const { wallpaperSrc } = useWallpaperStore();
  return (
    <>
      {canSetPhonePosition && (
        <Button
          m={10}
          style={{ position: 'fixed', top: 0, right: 0, zIndex: 999999 }}
          onClick={() => {
            onSavePosition();
            setCanSetPhonePosition(false);
          }}
        >
          Set Position
        </Button>
      )}

      <div className={wrapperClassName} style={{ left: position.x, top: position.y }}>
        <div
          ref={setNodeRef}
          className={classes.container}
          style={style}
          {...listeners}
          {...attributes}
        >
          <img className={classes.phoneFrame} src="./img/white_frame.png" alt="frame" />
          <div
            className={classes.phoneContainer}
            style={{ backgroundImage: `url(${wallpaperSrc})` }}
          >
            <Island />
            <PhoneNotification />
            <div className={classes.appLayer}>
              <PhoneHeader></PhoneHeader>
              <HomeLayout></HomeLayout>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
export default function PhoneLayout() {
  const { locale } = useLocales();
  const { visible, setVisible } = useVisibility();
  const { width: viewportW, height: viewportH } = useViewportSize();
  const [phonePosition, setPhonePosition] = useState<DragPosition>({ x: 1, y: 1 });
  const [size, setSize] = useState({ w: 329, h: 680 });
  const [phoneScale, setPhoneScale] = useState(1);
  const measureRef = useRef<HTMLDivElement | null>(null);
  useNuiEvent<{
    x: number;
    y: number;
  }>('getPhonePosition', (data) => {
    if (data?.x !== undefined && data?.y !== undefined) setPhonePosition(data);
  });
  useLayoutEffect(() => {
    const el = measureRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize({ w: r.width, h: r.height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
  const handleDragEnd = ({ active, delta }: DragEndEvent) => {
    if (active.id !== 'phone-layout') return;
    const scaledW = size.w * phoneScale;
    const scaledH = size.h * phoneScale;
    setPhonePosition((prev) => ({
      x: clamp(prev.x + delta.x, ViewPort_Padding, viewportW - scaledW - ViewPort_Padding),
      y: clamp(prev.y + delta.y, ViewPort_Padding, viewportH - scaledH - ViewPort_Padding),
    }));
  };
  useEffect(() => {
    fetchNui('getPhonePosition').catch(() => {});
  }, []);
  const savePosition = () => {
    fetchNui('setPhonePositionData', { x: phonePosition.x, y: phonePosition.y });
    console.log('position', phonePosition);
  };
  const computedColorScheme = useComputedColorScheme('light', { getInitialValueInEffect: true });
  useEffect(() => {
    setStatusBarStyle(computedColorScheme === 'dark' ? 'dark' : 'light');
  }, [computedColorScheme]);

  return (
    <div className={classes.overflowWrapper} data-locale={locale}>
      {isEnvBrowser() && (
        <>
          <Button
            size="xs"
            style={{ position: 'fixed', top: 10, left: 10, zIndex: 999999 }}
            onClick={() => setVisible(!visible)}
          >
            {visible ? 'Hide Phone' : 'Show Phone'}
          </Button>

          <div style={{ position: 'fixed', top: 50, left: 10, zIndex: 999999, width: 220 }}>
            <Slider
              color="blue"
              value={Math.round(phoneScale * 100)}
              onChange={(v) => setPhoneScale(v / 100)}
              min={80}
              max={110}
              marks={[
                { value: 80, label: 'xs' },
                { value: 90, label: 'sm' },
                { value: 100, label: 'md' },
                { value: 110, label: 'lg' },
              ]}
            />
          </div>
        </>
      )}

      <DndContext modifiers={[restrictToWindowEdges]} onDragEnd={handleDragEnd}>
        <div
          ref={measureRef}
          className={classes.container}
          style={{ position: 'fixed', pointerEvents: 'none', opacity: 0 }}
        >
          <img className={classes.phoneFrame} src="./img/white_frame.png" alt="" />
          <div className={classes.phoneContainer} />
        </div>

        <DraggablePhone
          position={phonePosition}
          isVisible={!!visible}
          scale={phoneScale}
          onSavePosition={savePosition}
        />
      </DndContext>
    </div>
  );
}
