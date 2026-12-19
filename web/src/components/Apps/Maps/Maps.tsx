import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Button, Group, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { useLocalStorage } from '@mantine/hooks';
import { useLocales } from '../../../providers/LocaleProvider';
import { useVisibility } from '../../../providers/VisibilityProvider';
import { settings as phoneSettings } from '../../../publicConfig';
import { usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';
import { phoneLength as u } from '../../../theme/theme';
import { fetchNui } from '../../../utils/fetchNui';
import { notifyAction } from '../../../utils/notify';
import { ContactPicker } from '../../ContactPicker/ContactPicker';
import { Glass, GlassDock } from '../../Glass';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PhoneDrawer } from '../../PhoneDrawer/PhoneDrawer';
import { useAppActive, useAppStatusBar } from '../appActive';
import { sendMessageTo } from '../Message/composeIntent';
import MapView, {
  city,
  islandCenter,
  onIsland,
  type Layer,
  type Pin,
  type Player,
  type Point,
} from './MapView';
import classes from './Maps.module.css';

export default function Maps() {
  const { phoneAccount } = usePhoneUiConfigStore();
  return <MapScreen key={phoneAccount.number} number={phoneAccount.number} />;
}

function MapScreen({ number }: { number: string }) {
  const { t } = useLocales();
  const active = useAppActive();
  const { visible } = useVisibility();
  useAppStatusBar('light');
  const [pins, setPins] = useLocalStorage<Pin[]>({ key: 'sy-maps:' + number, defaultValue: [] });
  const [player, setPlayer] = useState<Player>();
  const [center, setCenter] = useState<Point>(city);
  const [follow, setFollow] = useState(true);
  const [layer, setLayer] = useState<Layer>('streets');
  const [sheet, setSheet] = useState<'pins' | 'friends' | 'edit' | 'share' | null>(null);
  const [draft, setDraft] = useState<Pin>({ ...city, name: '', id: '' });
  const [error, setError] = useState('');
  const close = () => {
    setSheet(null);
    setError('');
  };
  const notify = (key: string) => notifyAction('maps', t('apps.maps'), t(key));
  useEffect(() => {
    if (!active || !visible) return;
    let cancelled = false,
      timer: number;
    async function read() {
      const pos = await fetchNui<Player>(
        'maps:position',
        {},
        { ...city, heading: 35, area: 'Legion Square' }
      ).catch(() => null);
      if (cancelled) return;
      if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) setPlayer(pos);
      timer = window.setTimeout(read, 1000);
    }
    void read();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, visible]);
  useEffect(() => {
    if (!player || !follow) return;
    setCenter(player);
    setLayer((previous) =>
      onIsland(player) ? 'island' : previous === 'island' ? 'streets' : previous
    );
  }, [player, follow]);
  function move(p: Point) {
    setFollow(false);
    setCenter(p);
  }
  function select(pin: Pin) {
    move(pin);
    setLayer(onIsland(pin) ? 'island' : layer === 'island' ? 'streets' : layer);
    setDraft(pin);
    setSheet('edit');
  }
  function changeLayer(next: Layer) {
    if ((next === 'island') !== (layer === 'island'))
      move(next === 'island' ? islandCenter : player && !onIsland(player) ? player : city);
    setLayer(next);
  }
  function save(remove = false) {
    const pin = { ...draft, id: draft.id || String(Date.now()), name: draft.name.trim() };
    const rest = pins.filter((item) => item.id !== pin.id);
    try {
      setPins(remove ? rest : [pin, ...rest]);
    } catch {
      setError(t('maps.storage'));
      return;
    }
    close();
    notify(remove ? 'maps.deleted' : 'maps.saved');
  }
  async function mark(point: Point) {
    const result = await fetchNui(
      'message:markLocation',
      { x: point.x, y: point.y },
      { ok: true }
    ).catch(() => null);
    if (!result?.ok) {
      setError(t('maps.failed'));
      return;
    }
    close();
    notify('maps.marked');
  }
  const controls = [
    {
      label: 'maps.satellite',
      icon: 'solar:layers-bold',
      on: layer === 'satellite',
      click: () => changeLayer(layer === 'satellite' ? 'streets' : 'satellite'),
    },
    {
      label: 'maps.island',
      icon: 'lucide:tree-palm',
      on: layer === 'island',
      click: () => changeLayer(layer === 'island' ? 'streets' : 'island'),
    },
    {
      label: 'maps.follow',
      icon: 'solar:map-arrow-up-bold',
      on: follow,
      click: () => setFollow(!follow),
    },
  ];
  const title = t(
    sheet === 'friends' ? 'maps.friends' : sheet === 'share' ? 'maps.share' : 'maps.pins'
  );
  return (
    <PhoneAppPage scrollable={false} className={classes.page} inlinePadding={0} bottomInset={0}>
      <MapView
        layer={layer}
        center={center}
        player={player}
        pins={pins}
        onMove={move}
        onPick={select}
      />
      <Glass className={classes.controls}>
        {controls.map((control) => (
          <ActionIcon
            key={control.label}
            aria-label={t(control.label)}
            aria-pressed={control.on}
            onClick={control.click}
            radius="xl"
            size={u(44)}
            variant="transparent"
            c={control.on ? '#56acff' : 'white'}
          >
            <Icon icon={control.icon} fontSize="1.35em" />
          </ActionIcon>
        ))}
      </Glass>
      <GlassDock
        className={classes.dock}
        classNames={{ tool: classes.tool, bar: classes.bar }}
        tools={[
          { label: t('maps.pins'), icon: 'solar:map-point-bold', onClick: () => setSheet('pins') },
          // Config.Maps.FriendLocationSharing: sending your location to a friend.
          ...(phoneSettings.maps.FriendLocationSharing
            ? [
                {
                  label: t('maps.friends'),
                  icon: 'solar:users-group-rounded-bold',
                  onClick: () => setSheet('friends'),
                },
              ]
            : []),
        ]}
      />
      <PhoneDrawer
        opened={!!sheet}
        onClose={close}
        title={sheet === 'edit' ? t('maps.pin') : title}
        height={sheet === 'edit' ? 'auto' : u(605)}
        description={sheet === 'friends' ? t('maps.once') : undefined}
      >
        {sheet === 'pins' && (
          <Stack>
            <Button
              radius="xl"
              disabled={!player}
              onClick={() =>
                player &&
                select({ x: player.x, y: player.y, name: player.area || t('maps.you'), id: '' })
              }
              leftSection={<Icon icon="solar:add-circle-linear" />}
            >
              {t('maps.add')}
            </Button>
            {!pins.length && (
              <Text ta="center" c="dimmed" fz={u(16)}>
                {t('maps.empty')}
              </Text>
            )}
            {pins.map((pin) => (
              <Group data-fade-up key={pin.id} wrap="nowrap">
                <UnstyledButton flex={1} miw={0} onClick={() => select(pin)}>
                  <Group wrap="nowrap">
                    <Icon icon="solar:map-point-bold" color="#ef5046" />
                    <Text truncate>{pin.name}</Text>
                  </Group>
                </UnstyledButton>
                <ActionIcon
                  aria-label={t('maps.waypoint') + ' ' + pin.name}
                  radius="xl"
                  onClick={() => void mark(pin)}
                >
                  <Icon icon="solar:map-arrow-up-bold" />
                </ActionIcon>
              </Group>
            ))}
          </Stack>
        )}
        {sheet === 'edit' && (
          <Stack>
            <TextInput
              aria-label={t('maps.name')}
              placeholder={t('maps.name')}
              value={draft.name}
              maxLength={48}
              onChange={(e) => setDraft({ ...draft, name: e.currentTarget.value })}
            />
            <Text c="dimmed" fz={u(14)}>
              {Math.round(draft.x)}, {Math.round(draft.y)}
            </Text>
            <Group grow>
              <Button radius="xl" disabled={!draft.name.trim()} onClick={() => save()}>
                {t('common.save')}
              </Button>
              <Button radius="xl" variant="light" onClick={() => void mark(draft)}>
                {t('maps.waypoint')}
              </Button>
            </Group>
            <Group justify="space-between">
              <Button variant="subtle" onClick={() => setSheet('share')}>
                {t('maps.share')}
              </Button>
              {draft.id && (
                <Button variant="subtle" color="red" onClick={() => save(true)}>
                  {t('common.delete')}
                </Button>
              )}
            </Group>
          </Stack>
        )}
        {(sheet === 'friends' || sheet === 'share') && (
          <ContactPicker
            send={async (contact) => {
              const ok =
                sheet === 'friends'
                  ? (
                      await fetchNui(
                        'message:sendLocation',
                        { targetPhone: contact.number },
                        { ok: true }
                      )
                    ).ok
                  : await sendMessageTo(
                      contact.number,
                      JSON.stringify({
                        x: draft.x,
                        y: draft.y,
                        street: draft.name || t('maps.pin'),
                      }),
                      'location'
                    );
              if (ok) {
                close();
                notify('maps.sent');
              }
              return ok;
            }}
          />
        )}
        {error && (
          <Text role="alert" c="red">
            {error}
          </Text>
        )}
      </PhoneDrawer>
    </PhoneAppPage>
  );
}
