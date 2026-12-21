import { useEffect, useState } from 'react';
import { Loader, Stack } from '@mantine/core';
import { phoneLength as u } from '../../../theme/theme';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { useAppActive, useAppDarkOnly, useAppStatusBar } from '../appActive';
import { ACCENT, shade, type Room as RoomRow } from './api';
import { Auth } from './Auth';
import { Hub } from './Hub';
import { Room } from './Room';
import css from './Shade.module.css';

type Opened = Pick<RoomRow, 'id' | 'name'>;

export default function Shade() {
  useAppDarkOnly();
  useAppStatusBar('light');
  const active = useAppActive();
  const [handle, setHandle] = useState<string | false>();
  const [room, setRoom] = useState<Opened>();
  useEffect(() => {
    if (active && handle === undefined)
      void shade<{ handle: string | false }>('me').then((r) => setHandle(r.handle ?? false));
  }, [active, handle]);

  if (handle === undefined)
    return (
      <PhoneAppPage className={css.root} background="var(--sh-bg)">
        <Stack align="center" mt={u(300)}>
          <Loader color={ACCENT} />
        </Stack>
      </PhoneAppPage>
    );
  if (!handle) return <Auth onDone={setHandle} />;
  if (room) return <Room key={room.id} room={room} back={() => setRoom(undefined)} />;
  return (
    <Hub
      handle={handle}
      open={setRoom}
      signedOut={() => {
        setRoom(undefined);
        setHandle(false);
      }}
    />
  );
}
