import { useCallback, useEffect, useState } from 'react';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { clearMissedCalls, useMissedCalls } from '../../../stores/missedCalls';
import { demoUsers, me } from '../../../utils/demoUser';
import { fetchNui } from '../../../utils/fetchNui';
import { notifyAction } from '../../../utils/notify';
import AppTemplate, { createAppTabs } from '../AppTemplate';
import { openMessageComposer } from '../Message/composeIntent';
import ContactCard from './ContactCard';
import { mockContacts } from './phone.mock';
import type { PhoneContact, RecentCall, Voicemail } from './phone.types';
import PhoneCalls from './PhoneCalls';
import PhoneContacts from './PhoneContacts';
import {
  digitsOnly,
  findContact,
  normalizeContacts,
  normalizeRecentCalls,
  normalizeVoicemails,
} from './phoneFormat';
import PhoneKeyPad from './PhoneKeyPad';
import PhoneSearch from './PhoneSearch';
import PhoneVoicemail from './PhoneVoicemail';
import classes from './Phone.module.css';

type ContactsReply = { ok?: boolean; error?: string; contacts?: unknown };
type CallReply = { CanCall?: boolean; IsOnline?: boolean; InCall?: boolean };

const now = Math.floor(Date.now() / 1000);
const MOCK_CALLS: RecentCall[] = [
  {
    id: 4,
    name: demoUsers.alex.name,
    number: demoUsers.alex.number,
    type: 'incoming',
    time: '12:42',
    date: now - 600,
    anonymous: false,
  },
  {
    id: 3,
    name: '5556621',
    number: '5556621',
    type: 'missed',
    time: '11:20',
    date: now - 4000,
    anonymous: false,
  },
  {
    id: 2,
    name: '5556621',
    number: '5556621',
    type: 'missed',
    time: '11:02',
    date: now - 5000,
    anonymous: false,
  },
  {
    id: 1,
    name: demoUsers.riya.name,
    number: demoUsers.riya.number,
    type: 'outgoing',
    time: '18:10',
    date: now - 90000,
    anonymous: false,
  },
];
// 1 s of silence, so the player has something to play in the browser.
const SILENCE =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
const MOCK_VOICEMAILS: Voicemail[] = [
  {
    id: 1,
    phone: demoUsers.taylor.number,
    hidden: false,
    url: SILENCE,
    duration: 14,
    read: false,
    date: now - 3600,
  },
  { id: 2, hidden: true, url: SILENCE, duration: 6, read: true, date: now - 200000 },
];

export type PhoneActions = {
  call: (number: string, name?: string, anonymous?: boolean) => void;
  message: (number: string) => void;
  open: (number: string, name?: string) => void;
  save: (number: string) => void;
};

export default function Phone() {
  const { t } = useLocales();
  const { openFormModal, openConfirmModal } = usePhoneModal();
  const missed = useMissedCalls();
  // createAppTabs numbers the tabs: '1' is Calls.
  const [tab, setTab] = useState<string | null>(null);
  const [calls, setCalls] = useState<RecentCall[]>([]);
  const [contacts, setContacts] = useState<PhoneContact[]>([]);
  const [voicemails, setVoicemails] = useState<Voicemail[]>([]);
  const [profile, setProfile] = useState<{ name?: string; number?: string }>({});
  const [card, setCard] = useState<{ number: string; name?: string } | null>(null);
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    void fetchNui('phone:getRecentCalls', { limit: 50 }, MOCK_CALLS)
      .then((list) => setCalls(normalizeRecentCalls(list)))
      .catch(() => {});
    void fetchNui('phone:getContacts', {}, mockContacts)
      .then((list) => setContacts(normalizeContacts(list)))
      .catch(() => {});
    void fetchNui('phone:getVoicemails', {}, MOCK_VOICEMAILS)
      .then((list) => setVoicemails(normalizeVoicemails(list)))
      .catch(() => {});
    void fetchNui<{ name?: string; number?: string }>(
      'phone:getProfile',
      {},
      { name: me.name, number: me.number }
    )
      .then((value) => setProfile(value ?? {}))
      .catch(() => {});
  }, []);

  useNuiEvent<unknown>('phone:recentCallsUpdate', (list) => setCalls(normalizeRecentCalls(list)));
  useNuiEvent<unknown>('phone:contactsUpdate', (list) => setContacts(normalizeContacts(list)));
  useNuiEvent<unknown>('phone:voicemailsUpdate', (list) =>
    setVoicemails(normalizeVoicemails(list))
  );

  // Looking at the call list clears the missed-call badge.
  useEffect(() => {
    if (tab === '1') clearMissedCalls();
  }, [tab, missed]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const call = useCallback(
    async (number: string, name?: string, anonymous = false) => {
      const digits = digitsOnly(number);
      if (!digits) return;
      const reply = await fetchNui<CallReply>(
        'CallContact',
        { ContactData: { name: name ?? digits, number: digits }, Anonymous: anonymous },
        { CanCall: true, IsOnline: true, InCall: false }
      ).catch((): CallReply => ({}));
      if (reply.InCall) setToast(t('phone.alreadyInCall'));
      else if (!reply.IsOnline) setToast(t('phone.numberOffline'));
      else if (!reply.CanCall) setToast(t('phone.unableToCall'));
    },
    [t]
  );

  const notify = (message: string) => notifyAction('phone', t('apps.phone'), message);

  /** Sends a contacts change; `next` is the browser mock of the list Lua returns. */
  const changeContacts = async (
    event: string,
    data: object,
    next: PhoneContact[],
    failKey: string,
    done: string
  ) => {
    const reply = await fetchNui<ContactsReply>(event, data, { ok: true, contacts: next }).catch(
      (): ContactsReply => ({ ok: false })
    );
    if (reply.ok !== true) {
      setToast(t(reply.error ?? failKey));
      return false;
    }
    if (Array.isArray(reply.contacts)) setContacts(normalizeContacts(reply.contacts));
    notify(done);
    return true;
  };

  const save = async (number: string, current?: PhoneContact) => {
    const values = await openFormModal({
      title: t(current ? 'contacts.editContact' : 'contacts.newContact'),
      fields: [
        {
          key: 'name',
          label: t('contacts.contactName'),
          initialValue: current?.name ?? '',
          required: true,
        },
        {
          key: 'number',
          label: t('contacts.phoneNumber'),
          initialValue: number,
          required: true,
          type: 'tel',
        },
      ],
    });
    if (!values) return;
    const name = values.name.trim();
    const digits = digitsOnly(values.number);
    if (!name || !digits) return setToast(t('errors.invalidPhoneNumber'));

    if (current) {
      const next = contacts.map((c) => (c === current ? { ...c, name, number: digits } : c));
      const ok = await changeContacts(
        'phone:updateContact',
        { currentNumber: digitsOnly(current.number), name, number: digits },
        next,
        'errors.failedUpdateContact',
        t('notify.savedName', { name })
      );
      if (ok && card) setCard({ number: digits, name });
      return;
    }
    await changeContacts(
      'phone:addContact',
      { name, number: digits },
      [...contacts, { name, number: digits }],
      'errors.failedSaveContact',
      t('notify.savedName', { name })
    );
  };

  const setFlag = async (contact: PhoneContact, key: 'favorite' | 'blocked', value: boolean) => {
    if (key === 'blocked' && value) {
      const sure = await openConfirmModal({
        title: t('phone.blockTitle', { name: contact.name }),
        description: t('phone.blockConfirm'),
        confirmLabel: t('contacts.block'),
        danger: true,
      });
      if (!sure) return;
    }
    await changeContacts(
      'phone:updateContact',
      { currentNumber: digitsOnly(contact.number), [key]: value },
      contacts.map((c) => (c === contact ? { ...c, [key]: value } : c)),
      'errors.failedUpdateContact',
      key === 'favorite'
        ? t(value ? 'notify.addedToFavourites' : 'notify.removedFromFavourites')
        : t(value ? 'notify.blocked' : 'notify.unblocked', { name: contact.name })
    );
  };

  const remove = async (contact: PhoneContact) => {
    const sure = await openConfirmModal({
      title: t('contacts.deleteContact'),
      description: t('phone.deleteContactConfirm', { name: contact.name }),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!sure) return;
    const ok = await changeContacts(
      'phone:deleteContact',
      { number: digitsOnly(contact.number) },
      contacts.filter((c) => c !== contact),
      'errors.failedDeleteContact',
      t('notify.deletedName', { name: contact.name })
    );
    if (ok) setCard(null);
  };

  const deleteCalls = async (ids: number[] | 'all') => {
    if (ids === 'all') {
      const sure = await openConfirmModal({
        title: t('phone.clearAll'),
        description: t('phone.clearAllConfirm'),
        confirmLabel: t('common.delete'),
        danger: true,
      });
      if (!sure) return;
    }
    const reply = await fetchNui<{ ok?: boolean }>(
      'phone:deleteRecentCalls',
      { ids },
      { ok: true }
    ).catch(() => ({ ok: false }));
    if (!reply.ok) return setToast(t('phone.actionUnavailable'));
    notify(t('notify.deletedCount', { count: ids === 'all' ? calls.length : ids.length }));
    setCalls((list) =>
      ids === 'all' ? [] : list.filter((c) => c.id == null || !ids.includes(c.id))
    );
  };

  const updateVoicemail = async (id: number, action: 'read' | 'delete') => {
    setVoicemails((list) =>
      action === 'delete'
        ? list.filter((v) => v.id !== id)
        : list.map((v) => (v.id === id ? { ...v, read: true } : v))
    );
    await fetchNui('phone:updateVoicemail', { id, action }, { ok: true }).catch(() => {});
    if (action === 'delete') notify(t('notify.deletedCount', { count: 1 }));
  };

  const sendLocation = async (number: string) => {
    const reply = await fetchNui<{ ok?: boolean; error?: string }>(
      'message:sendLocation',
      { targetPhone: digitsOnly(number) },
      { ok: true }
    ).catch(() => ({ ok: false, error: undefined }));
    if (reply.ok) notify(t('phone.locationSent'));
    else setToast(t(reply.error ?? 'message.failedToSend'));
  };

  const actions: PhoneActions = {
    call: (number, name, anonymous) => void call(number, name, anonymous),
    message: (number) => openMessageComposer({ targetPhone: digitsOnly(number) }),
    open: (number, name) => setCard({ number, name }),
    save: (number) => void save(number),
  };

  const unreadVoicemail = voicemails.filter((v) => !v.read).length;
  const cardContact = card ? findContact(contacts, card.number) : undefined;

  const tabs = createAppTabs([
    {
      label: t('phone.calls'),
      icon: 'solar:clock-circle-bold',
      badge: missed || undefined,
      fullHeight: true,
      panel: (
        <PhoneCalls
          calls={calls}
          contacts={contacts}
          actions={actions}
          onDelete={(ids) => void deleteCalls(ids)}
        />
      ),
    },
    {
      label: t('phone.contacts'),
      icon: 'solar:user-rounded-bold',
      fullHeight: true,
      panel: (
        <PhoneContacts
          contacts={contacts}
          profile={profile}
          actions={actions}
          onAdd={() => void save('')}
        />
      ),
    },
    {
      label: t('phone.keypad'),
      icon: 'solar:keyboard-bold',
      fullHeight: true,
      panel: <PhoneKeyPad contacts={contacts} actions={actions} />,
    },
    {
      label: t('phone.voicemail'),
      icon: 'solar:microphone-3-bold',
      badge: unreadVoicemail || undefined,
      fullHeight: true,
      panel: (
        <PhoneVoicemail
          voicemails={voicemails}
          contacts={contacts}
          actions={actions}
          onUpdate={(id, action) => void updateVoicemail(id, action)}
        />
      ),
    },
  ]);

  return (
    <AppTemplate
      tabs={tabs}
      hideDock={!!card}
      onTabChange={(value) => {
        setTab(value);
        setSearching(false);
      }}
      dockSearch={{
        phoneNumbers: true,
        value: search,
        onChange: setSearch,
        opened: searching,
        onOpenChange: setSearching,
        placeholder: t('common.search'),
      }}
      pageProps={{
        className: classes.app,
        inlinePadding: 0,
        bottomInset: 0,
        // The dock sits above the list headers and search results.
        styles: { root: { paddingTop: 0 }, content: { padding: 0 }, footer: { zIndex: 5 } },
      }}
    >
      {searching && (
        <PhoneSearch query={search} calls={calls} contacts={contacts} actions={actions} />
      )}
      {card && (
        <ContactCard
          number={card.number}
          name={cardContact?.name ?? card.name}
          contact={cardContact}
          calls={calls}
          actions={actions}
          onBack={() => setCard(null)}
          onEdit={(contact) => void save(contact.number, contact)}
          onFlag={(contact, key, value) => void setFlag(contact, key, value)}
          onDelete={(contact) => void remove(contact)}
          onLocation={(number) => void sendLocation(number)}
        />
      )}
      {toast && (
        <p className={classes.toast} role="status">
          {toast}
        </p>
      )}
    </AppTemplate>
  );
}
