import { useMemo } from 'react';
import AppTemplate, { createAppTabs } from '../AppTemplate';
import PhoneContacts from './PhoneContacts';
import PhoneKeyPad from './PhoneKeyPad';
import PhoneRecent from './PhoneRecent';

export default function Phone() {
  const tabs = useMemo(
    () =>
      createAppTabs([
        { label: 'Recent', icon: 'solar:clock-circle-broken', panel: <PhoneRecent /> },
        { label: 'Contacts', icon: 'solar:user-bold', panel: <PhoneContacts /> },
        { label: 'KeyPad', icon: 'eva:keypad-fill', panel: <PhoneKeyPad /> },
      ]),
    []
  );

  return <AppTemplate tabs={tabs} persistKey="phone" />;
}
