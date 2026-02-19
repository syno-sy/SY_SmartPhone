import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Stack, Text } from '@mantine/core';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';
import AppTemplate, { createAppTabs } from '../AppTemplate';
import type { PhoneContact, RecentCall } from './phone.types';
import PhoneContacts from './PhoneContacts';
import PhoneDebug from './PhoneDebug';
import PhoneKeyPad from './PhoneKeyPad';
import PhoneRecent from './PhoneRecent';

type CallStateResponse = {
  CanCall?: boolean;
  IsOnline?: boolean;
  InCall?: boolean;
};

const RECENT_CALL_MOCK: RecentCall[] = [
  { name: 'Alex', number: '5550101', type: 'incoming', time: '12:42', anonymous: false },
  { name: 'Unknown', number: '5556621', type: 'missed', time: '11:20', anonymous: true },
];

const CONTACTS_MOCK: PhoneContact[] = [
  { name: 'Alex', number: '5550101' },
  { name: 'Taylor', number: '5550133' },
];

function digitsOnly(value: string) {
  return value.replace(/\D/g, '');
}

function normalizeRecentCalls(value: unknown): RecentCall[] {
  if (!Array.isArray(value)) return [];

  const normalized: RecentCall[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const number = typeof entry.number === 'string' ? entry.number.trim() : '';
    if (!number) continue;

    const typeValue = typeof entry.type === 'string' ? entry.type.toLowerCase() : 'outgoing';
    const type: RecentCall['type'] =
      typeValue === 'incoming' || typeValue === 'missed' ? typeValue : 'outgoing';

    normalized.push({
      name: typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : number,
      number,
      type,
      time: typeof entry.time === 'string' && entry.time.trim() ? entry.time.trim() : '--:--',
      anonymous: entry.anonymous === true,
    });
  }

  return normalized;
}

function normalizeContacts(value: unknown): PhoneContact[] {
  if (!Array.isArray(value)) return [];

  const normalized: PhoneContact[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const number = typeof entry.number === 'string' ? entry.number.trim() : '';
    if (!number) continue;

    normalized.push({
      name: typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : number,
      number,
      anonymous: entry.anonymous === true,
    });
  }

  return normalized;
}

export default function Phone() {
  const [recentCalls, setRecentCalls] = useState<RecentCall[]>([]);
  const [contacts, setContacts] = useState<PhoneContact[]>([]);
  const [dialNumber, setDialNumber] = useState('');
  const [anonymousCall, setAnonymousCall] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;

    const load = async () => {
      const [recent, people] = await Promise.all([
        fetchNui<RecentCall[]>('phone:getRecentCalls', { limit: 30 }, RECENT_CALL_MOCK).catch(
          () => []
        ),
        fetchNui<PhoneContact[]>('phone:getContacts', {}, CONTACTS_MOCK).catch(() => []),
      ]);

      if (!active) return;

      setRecentCalls(normalizeRecentCalls(recent));
      setContacts(normalizeContacts(people));
    };

    void load();

    return () => {
      active = false;
    };
  }, []);

  useNuiEvent<unknown>('phone:recentCallsUpdate', (payload) => {
    setRecentCalls(normalizeRecentCalls(payload));
  });

  useNuiEvent<unknown>('phone:contactsUpdate', (payload) => {
    setContacts(normalizeContacts(payload));
  });

  const showDebugTab = import.meta.env.MODE === 'development' && isEnvBrowser();

  const quickDialContacts = useMemo(() => {
    if (contacts.length > 0) {
      return contacts.slice(0, 8);
    }

    const deduped = new Map<string, PhoneContact>();
    for (const call of recentCalls) {
      if (!deduped.has(call.number)) {
        deduped.set(call.number, {
          name: call.name,
          number: call.number,
          anonymous: call.anonymous,
        });
      }
      if (deduped.size >= 8) break;
    }

    return Array.from(deduped.values());
  }, [contacts, recentCalls]);

  const startCall = useCallback(async (contact: PhoneContact, asAnonymous: boolean) => {
    const number = digitsOnly(contact.number);
    if (!number) return;

    setErrorMessage('');

    const status = await fetchNui<CallStateResponse>(
      'CallContact',
      {
        ContactData: {
          name: contact.name,
          number,
        },
        Anonymous: asAnonymous,
      },
      { CanCall: true, IsOnline: true, InCall: false }
    ).catch(() => ({ CanCall: false, IsOnline: false, InCall: false }));

    if (status.InCall) {
      setErrorMessage('You are already in a call.');
      return;
    }

    if (!status.IsOnline) {
      setErrorMessage('That number is offline.');
      return;
    }

    if (!status.CanCall) {
      setErrorMessage('Unable to start this call.');
      return;
    }
  }, []);

  const appendDialDigit = useCallback((digit: string) => {
    setDialNumber((current) => {
      if (current.length >= 15) return current;
      return `${current}${digit}`;
    });
  }, []);

  const backspaceDial = useCallback(() => {
    setDialNumber((current) => current.slice(0, -1));
  }, []);

  const clearDial = useCallback(() => {
    setDialNumber('');
  }, []);

  const callFromDial = useCallback(async () => {
    const number = digitsOnly(dialNumber);
    if (!number) return;

    await startCall({ name: number, number }, anonymousCall);
  }, [anonymousCall, dialNumber, startCall]);

  const callFromRecent = useCallback(
    (call: RecentCall) => {
      void startCall({ name: call.name, number: call.number, anonymous: call.anonymous }, false);
    },
    [startCall]
  );

  const callFromContact = useCallback(
    (contact: PhoneContact, asAnonymous: boolean) => {
      void startCall(contact, asAnonymous);
    },
    [startCall]
  );

  const header = useMemo(() => {
    if (errorMessage.length === 0) return null;

    return (
      <Stack gap={6}>
        <Alert variant="light" color="red" p={8}>
          <Text size="xs">{errorMessage}</Text>
        </Alert>
      </Stack>
    );
  }, [errorMessage]);

  const tabs = useMemo(
    () => {
      const tabItems = [
        {
          label: 'Recent',
          icon: 'solar:clock-circle-broken',
          panel: <PhoneRecent recentCalls={recentCalls} onCallRecent={callFromRecent} />,
        },
        {
          label: 'Contacts',
          icon: 'solar:user-bold',
          panel: <PhoneContacts contacts={contacts} onCallContact={callFromContact} />,
        },
        {
          label: 'KeyPad',
          icon: 'eva:keypad-fill',
          panel: (
            <PhoneKeyPad
              dialNumber={dialNumber}
              anonymousCall={anonymousCall}
              quickDialContacts={quickDialContacts}
              onAppendDigit={appendDialDigit}
              onBackspace={backspaceDial}
              onClear={clearDial}
              onCall={() => void callFromDial()}
              onAnonymousCallChange={setAnonymousCall}
              onQuickCall={callFromContact}
            />
          ),
        },
      ];

      if (showDebugTab) {
        tabItems.push({
          label: 'Debug',
          icon: 'solar:bug-bold',
          panel: <PhoneDebug />,
        });
      }

      return createAppTabs(tabItems);
    },
    [
      anonymousCall,
      appendDialDigit,
      backspaceDial,
      callFromContact,
      callFromDial,
      callFromRecent,
      clearDial,
      contacts,
      dialNumber,
      quickDialContacts,
      recentCalls,
      showDebugTab,
    ]
  );

  return (
    <AppTemplate
      tabs={tabs}
      persistKey="phone"
      header={header}
      paddingBottom={110}
      storagePrefix="app-template:last-tab:"
    />
  );
}
