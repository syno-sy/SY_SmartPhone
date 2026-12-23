import { useMemo, useRef } from 'react';
import { Icon } from '@iconify/react';
import { UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PhoneNumber } from '../../PhoneNumber';
import { PillButton } from '../../PillButton/PillButton';
import MessageAvatar from '../Message/MessageAvatar';
import type { PhoneActions } from './Phone';
import type { PhoneContact } from './phone.types';
import { letterOf, LETTERS } from './phoneFormat';
import classes from './Phone.module.css';

export default function PhoneContacts({
  contacts,
  profile,
  actions,
  onAdd,
}: {
  contacts: PhoneContact[];
  profile: { name?: string; number?: string };
  actions: PhoneActions;
  onAdd: () => void;
}) {
  const { t } = useLocales();
  const { phoneAccount } = usePhoneUiConfigStore();
  const listRef = useRef<HTMLDivElement>(null);

  const sections = useMemo(() => {
    const map = new Map<string, PhoneContact[]>();
    [...contacts]
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach((contact) => {
        const letter = letterOf(contact.name);
        map.set(letter, [...(map.get(letter) ?? []), contact]);
      });
    return LETTERS.filter((letter) => map.has(letter)).map((letter) => ({
      letter,
      list: map.get(letter)!,
    }));
  }, [contacts]);

  const jump = (letter: string) =>
    listRef.current
      ?.querySelector(`[data-letter="${letter}"]`)
      ?.scrollIntoView({ block: 'start', behavior: 'smooth' });

  let index = 0;

  return (
    <>
      <div className={classes.head}>
        <div>
          <h1 className={classes.title}>{t('phone.contacts')}</h1>
          <p className={classes.count}>{t('phone.contactCount', { count: contacts.length })}</p>
        </div>
        <PillButton
          icon="mingcute:add-line"
          aria-label={t('contacts.newContact')}
          onClick={onAdd}
        />
      </div>

      <PhoneScrollArea
        className={classes.scroll}
        classNames={{ viewport: classes.listViewport }}
        viewportRef={listRef}
      >
        {profile.number && (
          <div className={classes.me}>
            <MessageAvatar
              name={profile.name || profile.number}
              src={phoneAccount.avatar}
              size={56}
            />
            <span className={classes.meText}>
              <b>{profile.name || t('phone.myCard')}</b>
              <span>
                <PhoneNumber value={profile.number} own />
              </span>
            </span>
          </div>
        )}

        {sections.map((section) => (
          <section
            data-fade-up
            key={section.letter}
            className={classes.section}
            data-letter={section.letter}
          >
            <p className={classes.letter}>{section.letter}</p>
            <div className={classes.card}>
              {section.list.map((contact) => (
                <UnstyledButton
                  key={contact.number}
                  type="button"
                  className={classes.row}
                  style={{ '--i': Math.min(index++, 14) } as React.CSSProperties}
                  onClick={() => actions.open(contact.number, contact.name)}
                >
                  <MessageAvatar name={contact.name} src={contact.avatar} size={40} />
                  <span className={classes.text}>
                    <span className={classes.rowName}>
                      <PhoneNumber value={contact.name} />
                    </span>
                    <span className={classes.rowSub}>
                      <PhoneNumber value={contact.number} />
                    </span>
                  </span>
                  {contact.favorite && (
                    <span
                      className={classes.flag}
                      data-kind="fav"
                      aria-label={t('contacts.favourite')}
                    >
                      <Icon icon="solar:star-bold" />
                    </span>
                  )}
                  {contact.blocked && (
                    <span
                      className={classes.flag}
                      data-kind="block"
                      aria-label={t('phone.blocked')}
                    >
                      <Icon icon="solar:forbidden-circle-bold" />
                    </span>
                  )}
                </UnstyledButton>
              ))}
            </div>
          </section>
        ))}
      </PhoneScrollArea>

      {contacts.length === 0 && <p className={classes.empty}>{t('phone.noContacts')}</p>}

      {sections.length > 0 && (
        <nav className={classes.index}>
          {LETTERS.map((letter) => (
            <button
              key={letter}
              type="button"
              disabled={!sections.some((section) => section.letter === letter)}
              onClick={() => jump(letter)}
            >
              {letter}
            </button>
          ))}
        </nav>
      )}
    </>
  );
}
