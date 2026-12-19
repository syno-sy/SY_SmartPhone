import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { Loader } from '@mantine/core';
import { useLocales } from '../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../providers/PhoneDrawerProvider';
import { fetchNui } from '../../utils/fetchNui';
import { matchesPhone, phoneDigits, phoneInputProps } from '../../utils/phoneNumber';
import MessageAvatar from '../Apps/Message/MessageAvatar';
import { mockContacts } from '../Apps/Phone/phone.mock';
import type { PhoneContact } from '../Apps/Phone/phone.types';
import { letterOf, LETTERS, normalizeContacts } from '../Apps/Phone/phoneFormat';
import { PhoneNumber } from '../PhoneNumber';
import classes from './ContactPicker.module.css';

/** Sends to the picked contact; resolves false to keep the sheet open with an error. */
type Send = (contact: PhoneContact) => Promise<boolean>;

/** Searchable Send Message sheet with favourites and A–Z contacts. */
export function useContactPicker() {
  const { t } = useLocales();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  return (send: Send) =>
    openDrawer({
      title: t('contactPicker.title'),
      description: t('contactPicker.subtitle'),
      withCloseButton: true,
      height: '85%',
      children: (
        <ContactPicker
          send={async (contact) => {
            const ok = await send(contact);
            if (ok) closeDrawer();
            return ok;
          }}
        />
      ),
    });
}

/**
 * The picker's body, for a sheet that goes on after picking. With `allowNumber` a typed
 * number that is in no contact can be picked too.
 */
export function ContactPicker({
  send,
  allowNumber,
  className,
}: {
  send: Send;
  allowNumber?: boolean;
  className?: string;
}) {
  const { t } = useLocales();
  const [contacts, setContacts] = useState<PhoneContact[] | null>(null);
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetchNui('phone:getContacts', {}, mockContacts)
      .then((list) => active && setContacts(normalizeContacts(list).filter((c) => !c.blocked)))
      .catch(() => active && setContacts([]));
    return () => {
      active = false;
    };
  }, []);

  const q = query.trim().toLowerCase();
  const shown = (contacts ?? [])
    .filter((c) => !q || c.name.toLowerCase().includes(q) || matchesPhone(c.number, q))
    .sort((a, b) => a.name.localeCompare(b.name));
  const favourites = q ? [] : shown.filter((c) => c.favorite);
  const sections = LETTERS.map(
    (letter) => [letter, shown.filter((c) => letterOf(c.name) === letter)] as const
  ).filter(([, list]) => list.length > 0);
  const digits = phoneDigits(q);
  const typed =
    allowNumber && digits.length >= 3 && !shown.some((c) => phoneDigits(c.number) === digits)
      ? digits
      : null;

  const pick = async (contact: PhoneContact) => {
    if (pending) return;
    setPending(contact.number);
    setFailed(false);
    if (!(await send(contact).catch(() => false))) {
      setPending(null);
      setFailed(true);
    }
  };

  return (
    <div className={className ? `${classes.root} ${className}` : classes.root}>
      <label className={classes.search}>
        <Icon icon="solar:magnifer-linear" aria-hidden />
        <input
          {...phoneInputProps(query, setQuery, allowNumber ? 'recipient' : 'search')}
          placeholder={t('message.searchContacts')}
          aria-label={t('message.searchContacts')}
        />
      </label>

      {failed && (
        <p className={classes.state} role="alert">
          {t('message.failedToSend')}
        </p>
      )}
      {typed && (
        <div className={classes.group}>
          <button
            type="button"
            className={classes.row}
            disabled={pending !== null}
            onClick={() => void pick({ name: typed, number: typed })}
          >
            <MessageAvatar name={typed} size={42} />
            <span className={classes.info}>
              <span className={classes.name}>
                <PhoneNumber value={typed} label={(name) => t('contactPicker.sendTo', { name })} />
              </span>
            </span>
          </button>
        </div>
      )}
      {contacts && shown.length === 0 && !typed && (
        <p className={classes.state}>{t('contacts.noContactsFound')}</p>
      )}

      {favourites.length > 0 && (
        <section>
          <p className={classes.label}>{t('contactPicker.favourites')}</p>
          <div className={classes.favs}>
            {favourites.map((contact) => (
              <button
                key={contact.number}
                type="button"
                className={classes.fav}
                disabled={pending !== null}
                aria-label={t('contactPicker.sendTo', { name: contact.name })}
                onClick={() => void pick(contact)}
              >
                <MessageAvatar name={contact.name} size={56} />
                <span>
                  <PhoneNumber value={contact.name} firstName />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {sections.map(([letter, list]) => (
        <section data-fade-up key={letter} className={classes.section}>
          <p className={`${classes.label} ${classes.letter}`}>{letter}</p>
          <div className={classes.group}>
            {list.map((contact) => (
              <button
                key={contact.number}
                type="button"
                className={classes.row}
                disabled={pending !== null}
                aria-label={t('contactPicker.sendTo', { name: contact.name })}
                onClick={() => void pick(contact)}
              >
                <MessageAvatar name={contact.name} size={42} />
                <span className={classes.info}>
                  <span className={classes.name}>
                    <PhoneNumber value={contact.name} />
                  </span>
                  <span className={classes.phone}>
                    <PhoneNumber value={contact.number} />
                  </span>
                </span>
                <span className={classes.send}>
                  {pending === contact.number ? (
                    <Loader size="xs" color="currentColor" />
                  ) : (
                    <Icon icon="solar:plain-bold" aria-hidden />
                  )}
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
