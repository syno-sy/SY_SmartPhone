import { Icon } from '@iconify/react';
import { useLocales } from '../../../providers/LocaleProvider';
import { PhoneNumber } from '../../PhoneNumber';
import MessageAvatar from '../Message/MessageAvatar';
import type { PhoneActions } from './Phone';
import type { PhoneContact, RecentCall } from './phone.types';
import { clock, digitsOnly, findContact } from './phoneFormat';
import classes from './Phone.module.css';

/** Dock search: matching contacts, then matching calls. */
export default function PhoneSearch({
  query,
  calls,
  contacts,
  actions,
}: {
  query: string;
  calls: RecentCall[];
  contacts: PhoneContact[];
  actions: PhoneActions;
}) {
  const { t } = useLocales();
  const needle = query.trim().toLowerCase();
  const digits = digitsOnly(needle);
  const matches = (name: string, number: string) =>
    !!needle &&
    (name.toLowerCase().includes(needle) || (!!digits && digitsOnly(number).includes(digits)));

  const people = contacts.filter((c) => matches(c.name, c.number));
  const seen = new Set<string>();
  const history = calls.filter((call) => {
    const name = findContact(contacts, call.number)?.name ?? call.number;
    if (call.anonymous || seen.has(call.number) || !matches(name, call.number)) return false;
    seen.add(call.number);
    return true;
  });

  return (
    <div className={classes.search}>
      {people.length > 0 && (
        <>
          <div className={classes.searchHead}>
            <h2>{t('phone.contacts')}</h2>
          </div>
          {people.map((contact) => (
            <button
              data-fade-up
              key={contact.number}
              type="button"
              className={classes.searchRow}
              onClick={() => actions.open(contact.number, contact.name)}
            >
              <MessageAvatar name={contact.name} src={contact.avatar} size={44} />
              <span className={classes.text}>
                <b>
                  <PhoneNumber value={contact.name} />
                </b>
                <em>
                  <PhoneNumber value={contact.number} />
                </em>
              </span>
              <span
                role="button"
                aria-label={t('phone.call')}
                className={classes.searchCall}
                onClick={(event) => {
                  event.stopPropagation();
                  actions.call(contact.number, contact.name);
                }}
              >
                <Icon icon="solar:phone-bold" />
              </span>
            </button>
          ))}
        </>
      )}
      {history.length > 0 && (
        <>
          <div className={classes.searchHead}>
            <h2>{t('phone.calls')}</h2>
          </div>
          {history.map((call) => {
            const known = findContact(contacts, call.number);
            const name = known?.name ?? call.number;
            return (
              <button
                data-fade-up
                key={call.number}
                type="button"
                className={classes.searchRow}
                data-missed={call.type === 'missed' || undefined}
                onClick={() => actions.open(call.number, name)}
              >
                <MessageAvatar name={name} src={known?.avatar} size={44} />
                <span className={classes.text}>
                  <b>
                    <PhoneNumber value={name} />
                  </b>
                  <em>
                    {t(`phone.kind.${call.type}`)} · {clock(call.date) || call.time}
                  </em>
                </span>
                <span
                  role="button"
                  aria-label={t('phone.call')}
                  className={classes.searchCall}
                  onClick={(event) => {
                    event.stopPropagation();
                    actions.call(call.number, name);
                  }}
                >
                  <Icon icon="solar:phone-bold" />
                </span>
              </button>
            );
          })}
        </>
      )}
      {people.length === 0 && history.length === 0 && (
        <p className={classes.searchEmpty}>
          {needle ? t('phone.noResults') : t('phone.searchHint')}
        </p>
      )}
    </div>
  );
}
