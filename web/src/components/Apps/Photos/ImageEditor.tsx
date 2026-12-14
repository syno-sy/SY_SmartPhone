import { useRef, useState, type PointerEvent } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Button, Group, Stack, Text } from '@mantine/core';
import { uploadMedia } from '../../../hooks/useCameraFeed';
import { useLocales } from '../../../providers/LocaleProvider';
import { addPreviewPhoto, fetchPhotosLibrary } from '../../../stores/photosStore';
import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import classes from './Photos.module.css';

type Point = { x: number; y: number };
type Stroke = { points: Point[]; color: string; width: number };
const colors = ['#fff', '#151515', '#fc5269', '#ffe057', '#40e49f', '#418cff'];

export function ImageEditor({
  src,
  close,
  onSaved,
}: {
  src: string;
  close: () => void;
  onSaved: () => void;
}) {
  const { t } = useLocales();
  const [mode, setMode] = useState('markup');
  const [color, setColor] = useState(colors[0]);
  const [width, setWidth] = useState(4);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [crop, setCrop] = useState<{ start: Point; end: Point }>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [imageSize, setImageSize] = useState({ width: 1, height: 1 });
  const img = useRef<HTMLImageElement>(null);
  const active = useRef<number | null>(null);
  const left = crop ? Math.min(crop.start.x, crop.end.x) : 0;
  const top = crop ? Math.min(crop.start.y, crop.end.y) : 0;
  const w = crop ? Math.abs(crop.start.x - crop.end.x) : 1;
  const h = crop ? Math.abs(crop.start.y - crop.end.y) : 1;

  function point(event: PointerEvent<HTMLDivElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    const clamp = (value: number) => Math.max(0, Math.min(1, value));
    return {
      x: clamp((event.clientX - rect.left) / rect.width),
      y: clamp((event.clientY - rect.top) / rect.height),
    };
  }

  async function save() {
    const image = img.current;
    if (!image?.naturalWidth || busy || w < 0.01 || h < 0.01) return;
    setBusy(true);
    setFailed(false);
    try {
      const canvas = document.createElement('canvas');
      const iw = image.naturalWidth;
      const ih = image.naturalHeight;
      canvas.width = Math.round(w * iw);
      canvas.height = Math.round(h * ih);
      const context = canvas.getContext('2d');
      if (!context) throw new Error();
      context.translate(-left * iw, -top * ih);
      context.drawImage(image, 0, 0);
      for (const stroke of strokes) {
        const [first, ...rest] = stroke.points;
        context.beginPath();
        context.moveTo(first.x * iw, first.y * ih);
        context.lineTo(first.x * iw + 0.01, first.y * ih);
        for (const p of rest) context.lineTo(p.x * iw, p.y * ih);
        context.strokeStyle = stroke.color;
        context.lineWidth = (stroke.width * Math.min(iw, ih)) / 300;
        context.lineCap = 'round';
        context.lineJoin = 'round';
        context.stroke();
      }
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/webp', 0.95)
      );
      if (!blob) throw new Error();
      if (import.meta.env.DEV && isEnvBrowser()) {
        addPreviewPhoto(blob);
      } else {
        const result = await uploadMedia(blob, 'edited-photo.webp', (size) =>
          fetchNui('screenshot:uploadTarget', { size })
        );
        if (
          !('url' in result) ||
          !(await fetchNui<{ ok: boolean }>('camera:save', { kind: 'image', url: result.url })).ok
        )
          throw new Error();
        await fetchPhotosLibrary().catch(() => {});
      }
      onSaved();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <PhoneAppPage
      scrollable={false}
      bottomInset={0}
      inlinePadding="calc(20 * var(--u))"
      classNames={{ header: classes.editorHeader, footer: classes.editorFooter }}
      className={classes.editor}
      header={
        <Group justify="space-between" wrap="nowrap">
          <ActionIcon
            radius="xl"
            color="dark"
            aria-label={t('common.cancel')}
            onClick={close}
            disabled={busy}
          >
            <Icon icon="lucide:x" />
          </ActionIcon>
          <OffsetSegmentedControl
            value={mode}
            onChange={setMode}
            data={[
              { value: 'markup', label: t('photos.markup') },
              { value: 'crop', label: t('photos.crop') },
            ]}
          />
          <ActionIcon
            radius="xl"
            aria-label={t('common.done')}
            onClick={() => void save()}
            loading={busy}
            disabled={!loaded || w < 0.01 || h < 0.01}
          >
            <Icon icon="lucide:check" />
          </ActionIcon>
        </Group>
      }
      footer={
        <Stack className={classes.editorTools} gap="xs" align="center">
          {failed && (
            <Text c="red" role="alert">
              {t('photos.actionFailed')}
            </Text>
          )}
          {mode === 'markup' ? (
            <>
              <Group justify="space-between" w="100%" gap={0}>
                {colors.map((ink) => (
                  <ActionIcon
                    key={ink}
                    aria-label={t('photos.inkColor', { color: ink })}
                    aria-pressed={color === ink}
                    radius="xl"
                    style={{
                      background: ink,
                      outline: color === ink ? '2px solid #a6b9ef' : undefined,
                    }}
                    onClick={() => setColor(ink)}
                  />
                ))}
              </Group>
              <Group gap="xs">
                {[2, 4, 8].map((size) => (
                  <Button
                    key={size}
                    radius="xl"
                    aria-label={size + ' px'}
                    size="compact-xs"
                    variant={size === width ? 'filled' : 'default'}
                    aria-pressed={size === width}
                    onClick={() => setWidth(size)}
                  >
                    <span
                      style={{
                        width: size + 2,
                        height: size + 2,
                        borderRadius: '50%',
                        background: 'currentColor',
                      }}
                    />
                  </Button>
                ))}
                <Button
                  size="compact-xs"
                  variant="subtle"
                  disabled={!strokes.length}
                  onClick={() => setStrokes((items) => items.slice(0, -1))}
                >
                  {t('photos.undo')}
                </Button>
              </Group>
            </>
          ) : (
            <Button variant="subtle" onClick={() => setCrop(undefined)} disabled={!crop}>
              {t('photos.resetCrop')}
            </Button>
          )}
        </Stack>
      }
    >
      <div className={classes.editorStage}>
        <div
          className={classes.editorImage}
          onPointerDown={(event) => {
            if (!loaded || busy || active.current !== null || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            active.current = event.pointerId;
            const p = point(event);
            if (mode === 'crop') {
              const bounds = event.currentTarget.getBoundingClientRect();
              const nearLeft = Math.abs(p.x - left) * bounds.width < 18;
              const nearRight = Math.abs(p.x - left - w) * bounds.width < 18;
              const nearTop = Math.abs(p.y - top) * bounds.height < 18;
              const nearBottom = Math.abs(p.y - top - h) * bounds.height < 18;
              if ((nearLeft || nearRight) && (nearTop || nearBottom)) {
                setCrop({
                  start: { x: nearLeft ? left + w : left, y: nearTop ? top + h : top },
                  end: p,
                });
              } else setCrop({ start: p, end: p });
            } else setStrokes((items) => [...items, { color, width, points: [p] }]);
          }}
          onPointerMove={(event) => {
            if (active.current !== event.pointerId) return;
            const p = point(event);
            if (mode === 'crop') setCrop((value) => value && { ...value, end: p });
            else
              setStrokes((items) =>
                items.map((stroke, index) =>
                  index === items.length - 1 ? { ...stroke, points: [...stroke.points, p] } : stroke
                )
              );
          }}
          onLostPointerCapture={() => {
            active.current = null;
          }}
        >
          <img
            ref={img}
            src={src}
            crossOrigin="anonymous"
            draggable={false}
            alt={t('photos.image')}
            onLoad={({ currentTarget }) => {
              setImageSize({
                width: currentTarget.naturalWidth,
                height: currentTarget.naturalHeight,
              });
              setLoaded(true);
            }}
            onError={() => setFailed(true)}
          />
          <svg
            className={classes.editorInk}
            width="100%"
            height="100%"
            viewBox={['0', '0', imageSize.width, imageSize.height].join(' ')}
            aria-hidden
          >
            {strokes.map((stroke, i) => (
              <polyline
                key={i}
                points={[stroke.points[0], ...stroke.points]
                  .map((p) => [p.x * imageSize.width, p.y * imageSize.height].join(','))
                  .join(' ')}
                fill="none"
                stroke={stroke.color}
                strokeWidth={(stroke.width * Math.min(imageSize.width, imageSize.height)) / 300}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </svg>
          {(crop || mode === 'crop') && (
            <div
              className={classes.cropBox}
              data-resize={mode === 'crop' || undefined}
              style={{
                left: left * 100 + '%',
                top: top * 100 + '%',
                width: w * 100 + '%',
                height: h * 100 + '%',
              }}
            />
          )}
        </div>
      </div>
    </PhoneAppPage>
  );
}
