import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Button, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { GalleryPicker } from '../../GalleryPicker/GalleryPicker';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { useCaptures } from '../Framez/NewPost';
import { ACCENT, huddle, SERVER_COLORS, type ServerRow } from './api';
import css from './Huddle.module.css';

type Look = Pick<ServerRow, 'name' | 'badge' | 'color' | 'icon'>;

/** A server's picture, else its badge or first letter on its colour. */
export function ServerIcon({ server, size }: { server: Look; size: number }) {
  return (
    <span
      className={css.icon}
      style={{
        width: u(size),
        height: u(size),
        fontSize: u(size * 0.38),
        background: server.icon ? undefined : server.color,
      }}
    >
      {server.icon ? (
        <img src={server.icon} alt="" />
      ) : (
        server.badge || server.name.trim().charAt(0).toUpperCase() || '#'
      )}
    </span>
  );
}

export function ColorPicker({
  colors,
  value,
  onChange,
}: {
  colors: string[];
  value: string;
  onChange: (color: string) => void;
}) {
  const { t } = useLocales();
  return (
    <div className={css.colors} role="radiogroup" aria-label={t('huddle.create.color')}>
      {colors.map((c) => (
        <UnstyledButton
          key={c}
          role="radio"
          aria-checked={c === value}
          aria-label={c}
          className={css.swatch}
          data-on={c === value || undefined}
          style={{ background: c, color: c }}
          onClick={() => onChange(c)}
        />
      ))}
    </div>
  );
}

/** The server icon preview; tapping it picks a camera photo (`photoId`) from the gallery. */
export function IconPicker({
  look,
  onPick,
}: {
  look: Look;
  onPick: (photo: { id: string; src: string }) => void;
}) {
  const { t } = useLocales();
  const images = useCaptures();
  const [open, setOpen] = useState(false);
  return (
    <>
      <UnstyledButton
        pos="relative"
        mx="auto"
        aria-label={t('huddle.create.icon')}
        onClick={() => setOpen(true)}
      >
        <ServerIcon server={look} size={84} />
        <span className={css.camera}>
          <Icon icon="solar:camera-bold" aria-hidden />
        </span>
      </UnstyledButton>
      {open && (
        <GalleryPicker
          imagesOnly
          immediate
          library={images}
          onClose={() => setOpen(false)}
          onAdd={([item]) => {
            setOpen(false);
            if (item) onPick(item);
          }}
        />
      )}
    </>
  );
}

/** The create / join sheet. */
export function CreateSheet({ done }: { done: (id: number, joined: boolean) => void }) {
  const { t } = useLocales();
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [name, setName] = useState('');
  const [badge, setBadge] = useState('');
  const [color, setColor] = useState(SERVER_COLORS[0]);
  const [photo, setPhoto] = useState<{ id: string; src: string }>();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const create = mode === 'create';
  const ready = create ? !!name.trim() : code.trim().length === 6;

  async function submit() {
    if (busy || !ready) return;
    setBusy(true);
    const r = await huddle<{ id: number }>(
      mode,
      create
        ? { name: name.trim(), badge: badge.trim(), color, photoId: photo?.id }
        : { code: code.trim() }
    );
    setBusy(false);
    if (r.ok && r.id) done(r.id, !create);
    else setError(t(r.error ?? 'huddle.errors.failed'));
  }
  return (
    <Stack gap={u(14)} pb={u(10)}>
      <OffsetSegmentedControl
        fullWidth
        value={mode}
        onChange={(v) => {
          setMode(v as 'create' | 'join');
          setError('');
        }}
        data={[
          { value: 'create', label: t('huddle.create.submit') },
          { value: 'join', label: t('huddle.join.submit') },
        ]}
      />
      {create ? (
        <>
          <IconPicker look={{ name, badge, color, icon: photo?.src }} onPick={setPhoto} />
          <Text ta="center" fz={u(13)} c="dimmed">
            {t('huddle.create.iconHint')}
          </Text>
          <TextInput
            label={t('huddle.create.name')}
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
          />
          <TextInput
            label={t('huddle.create.badge')}
            description={t('huddle.create.badgeHint')}
            maxLength={2}
            value={badge}
            onChange={(e) => setBadge(e.currentTarget.value)}
          />
          <div>
            <Text fz={u(14)} fw={500} mb={u(8)}>
              {t('huddle.create.color')}
            </Text>
            <ColorPicker colors={SERVER_COLORS} value={color} onChange={setColor} />
          </div>
        </>
      ) : (
        <>
          <Text ta="center" c="dimmed" fz={u(14)}>
            {t('huddle.join.hint')}
          </Text>
          <TextInput
            size="lg"
            radius="xl"
            classNames={{ input: css.code }}
            maxLength={6}
            autoComplete="off"
            placeholder={t('huddle.join.code')}
            aria-label={t('huddle.join.code')}
            value={code}
            onChange={(e) => setCode(e.currentTarget.value.toUpperCase().replace(/\s/g, ''))}
            onKeyDown={(e) => e.key === 'Enter' && void submit()}
          />
        </>
      )}
      {error && (
        <Text c="red" ta="center" role="alert">
          {error}
        </Text>
      )}
      <Button
        size="lg"
        radius="xl"
        color={ACCENT}
        loading={busy}
        disabled={!ready}
        onClick={() => void submit()}
      >
        {t(create ? 'huddle.create.submit' : 'huddle.join.submit')}
      </Button>
    </Stack>
  );
}
