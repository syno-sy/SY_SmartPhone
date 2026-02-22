import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocales } from '../../../providers/LocaleProvider';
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

type AddContactResponse = {
  ok?: boolean;
  error?: string;
  contact?: PhoneContact;
  contacts?: PhoneContact[];
};

type UpdateContactPayload = {
  currentNumber: string;
  name?: string;
  number?: string;
  favorite?: boolean;
  blocked?: boolean;
};

type DeleteContactPayload = {
  number: string;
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

function toBooleanFlag(value: unknown) {
  if (value === true) return true;
  if (typeof value === 'number') return value >= 1;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return (
      normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on'
    );
  }

  return false;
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
      anonymous: toBooleanFlag(entry.anonymous),
      favorite: toBooleanFlag(entry.favorite ?? entry.fav),
      blocked: toBooleanFlag(entry.blocked ?? entry.block),
    });
  }

  return normalized;
}

export default function Phone() {
  const { t } = useLocales();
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
      setErrorMessage(t('phone.alreadyInCall'));
      return;
    }

    if (!status.IsOnline) {
      setErrorMessage(t('phone.numberOffline'));
      return;
    }

    if (!status.CanCall) {
      setErrorMessage(t('phone.unableToCall'));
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

  const createContact = useCallback(async (name: string, rawNumber: string) => {
    const number = digitsOnly(rawNumber);
    if (!number) {
      setErrorMessage(t('errors.enterPhoneFirst'));
      return false;
    }

    const displayName = name.trim() || number;
    setErrorMessage('');

    const response: AddContactResponse = await fetchNui<AddContactResponse>(
      'phone:addContact',
      {
        name: displayName,
        number,
      },
      {
        ok: true,
        contact: {
          name: displayName,
          number,
        },
      }
    ).catch(
      (): AddContactResponse => ({
        ok: false,
        error: t('errors.failedSaveContact'),
      })
    );

    if (response.ok !== true) {
      setErrorMessage(response.error ?? t('errors.failedSaveContact'));
      return false;
    }

    if (Array.isArray(response.contacts)) {
      setContacts(normalizeContacts(response.contacts));
    } else {
      setContacts((current) => {
        const next = normalizeContacts(current);
        let updated = false;
        for (let i = 0; i < next.length; i += 1) {
          if (digitsOnly(next[i].number) === number) {
            next[i] = {
              ...next[i],
              name: displayName,
              number,
            };
            updated = true;
            break;
          }
        }

        if (!updated) {
          next.push({
            name: displayName,
            number,
            favorite: false,
            blocked: false,
          });
        }

        return normalizeContacts(next);
      });
    }

    return true;
  }, []);

  const updateContact = useCallback(async (payload: UpdateContactPayload) => {
    const currentNumber = digitsOnly(payload.currentNumber);
    if (!currentNumber) {
      setErrorMessage(t('errors.invalidContactNumber'));
      return false;
    }

    const nextNumber = payload.number ? digitsOnly(payload.number) : undefined;
    if (payload.number && !nextNumber) {
      setErrorMessage(t('errors.invalidPhoneNumber'));
      return false;
    }

    const nextName = payload.name?.trim();
    const nameForUpdate = nextName && nextName.length > 0 ? nextName : undefined;
    setErrorMessage('');

    const response: AddContactResponse = await fetchNui<AddContactResponse>(
      'phone:updateContact',
      {
        currentNumber,
        name: nameForUpdate,
        number: nextNumber,
        favorite: payload.favorite,
        blocked: payload.blocked,
      },
      {
        ok: true,
      }
    ).catch(
      (): AddContactResponse => ({
        ok: false,
        error: t('errors.failedUpdateContact'),
      })
    );

    if (response.ok !== true) {
      setErrorMessage(response.error ?? t('errors.failedUpdateContact'));
      return false;
    }

    if (Array.isArray(response.contacts)) {
      setContacts(normalizeContacts(response.contacts));
      return true;
    }

    setContacts((current) => {
      const next = normalizeContacts(current);
      const index = next.findIndex((contact) => digitsOnly(contact.number) === currentNumber);
      if (index < 0) return next;

      const targetNumber = nextNumber ?? next[index].number;
      const duplicateIndex = next.findIndex(
        (contact, contactIndex) =>
          contactIndex !== index && digitsOnly(contact.number) === digitsOnly(targetNumber)
      );
      if (duplicateIndex >= 0) {
        return next;
      }

      next[index] = {
        ...next[index],
        name: nameForUpdate ?? next[index].name,
        number: targetNumber,
        favorite: payload.favorite === undefined ? next[index].favorite : payload.favorite === true,
        blocked: payload.blocked === undefined ? next[index].blocked : payload.blocked === true,
      };

      return normalizeContacts(next);
    });

    return true;
  }, []);

  const deleteContact = useCallback(async (payload: DeleteContactPayload) => {
    const number = digitsOnly(payload.number);
    if (!number) {
      setErrorMessage(t('errors.invalidContactNumber'));
      return false;
    }

    setErrorMessage('');

    const response: AddContactResponse = await fetchNui<AddContactResponse>(
      'phone:deleteContact',
      {
        number,
      },
      {
        ok: true,
      }
    ).catch(
      (): AddContactResponse => ({
        ok: false,
        error: t('errors.failedDeleteContact'),
      })
    );

    if (response.ok !== true) {
      setErrorMessage(response.error ?? t('errors.failedDeleteContact'));
      return false;
    }

    if (Array.isArray(response.contacts)) {
      setContacts(normalizeContacts(response.contacts));
      return true;
    }

    setContacts((current) =>
      normalizeContacts(current.filter((contact) => digitsOnly(contact.number) !== number))
    );

    return true;
  }, []);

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

  const tabs = useMemo(() => {
    const tabItems = [
      {
        label: t('phone.recent'),
        icon: 'solar:clock-circle-broken',
        panel: <PhoneRecent recentCalls={recentCalls} onCallRecent={callFromRecent} />,
      },
      {
        label: t('phone.contacts'),
        icon: 'solar:user-bold',
        panel: (
          <PhoneContacts
            contacts={contacts}
            onCallContact={callFromContact}
            onCreateContact={createContact}
            onUpdateContact={updateContact}
            onDeleteContact={deleteContact}
          />
        ),
      },
      {
        label: t('phone.keypad'),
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
            onCreateContact={createContact}
          />
        ),
      },
    ];

    if (showDebugTab) {
      tabItems.push({
        label: t('phone.debug'),
        icon: 'solar:bug-bold',
        panel: <PhoneDebug />,
      });
    }

    return createAppTabs(tabItems);
  }, [
    anonymousCall,
    appendDialDigit,
    backspaceDial,
    callFromContact,
    callFromDial,
    callFromRecent,
    clearDial,
    contacts,
    createContact,
    deleteContact,
    dialNumber,
    quickDialContacts,
    recentCalls,
    showDebugTab,
    t,
    updateContact,
  ]);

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
