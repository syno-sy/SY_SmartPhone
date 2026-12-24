import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { Loader, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { matchesPhone, phoneInputProps } from '../../../utils/phoneNumber';
import { GalleryPicker } from '../../GalleryPicker/GalleryPicker';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PhoneNumber } from '../../PhoneNumber';
import { BackButton } from '../../PillButton/PillButton';
import type { PhoneContact } from '../Phone/phone.types';
import MessageAvatar from './MessageAvatar';
import { normalizePhoneKey } from './messageFormat';
import { MessageSheet, useMountedSheet } from './MessageSheet';
import type { GroupInfoResponse, GroupMember } from './types';
import classes from './Messages.module.css';

export type GroupApi = {
  load: () => Promise<GroupInfoResponse | null>;
  update: (changes: { name?: string; avatar?: string }) => Promise<GroupInfoResponse | null>;
  addMembers: (phones: string[]) => Promise<GroupInfoResponse | null>;
  removeMember: (phone: string) => Promise<GroupInfoResponse | null>;
  leave: () => Promise<GroupInfoResponse | null>;
  remove: () => Promise<GroupInfoResponse | null>;
};

type GroupInfoSheetProps = {
  title: string;
  avatar: string | null;
  contacts: PhoneContact[];
  nameFor: (phone: string) => string;
  api: GroupApi;
  onCall: (phone: string) => void;
  onSaveContact: (name: string, number: string) => Promise<boolean>;
  onClose: () => void;
  /** The player left or deleted the group. */
  onGone: () => void;
};

/** "Group info" sheet: photo, name, participants, add member, leave or delete. */
export default function GroupInfoSheet({
  title,
  avatar,
  contacts,
  nameFor,
  api,
  onCall,
  onSaveContact,
  onClose,
  onGone,
}: GroupInfoSheetProps) {
  const { t } = useLocales();
  const { openFormModal, openConfirmModal } = usePhoneModal();
  const [members, setMembers] = useState<GroupMember[] | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [selfPhone, setSelfPhone] = useState('');
  const [name, setName] = useState(title);
  const [photo, setPhoto] = useState(avatar);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [picked, setPicked] = useState<{ phone: string; name: string } | null>(null);

  const apply = (info: GroupInfoResponse | null) => {
    if (info?.ok !== true) {
      setError(t(info?.error || 'message.groupActionFailed'));
      return false;
    }
    setError(null);
    if (Array.isArray(info.members)) setMembers(info.members);
    if (typeof info.isAdmin === 'boolean') setIsAdmin(info.isAdmin);
    if (info.selfPhone) setSelfPhone(info.selfPhone);
    if (info.channel) {
      if (info.channel.name) setName(info.channel.name);
      setPhoto(info.channel.avatar ?? null);
    }
    return true;
  };

  const { close, sheetProps } = useMountedSheet(onClose);

  useEffect(() => {
    void api.load().then((info) => {
      if (!apply(info)) setMembers([]);
    });
  }, []); // Load once when opened.

  const run = async (call: () => Promise<GroupInfoResponse | null>) => {
    setBusy(true);
    const result = await call().catch(() => null);
    setBusy(false);
    return apply(result);
  };

  const rename = async () => {
    if (!isAdmin) return;
    const values = await openFormModal({
      title: t('message.groupName'),
      confirmLabel: t('common.save'),
      cancelLabel: t('common.cancel'),
      fields: [
        {
          key: 'name',
          placeholder: t('message.groupName'),
          initialValue: name,
          required: true,
        },
      ],
    });
    const next = values?.name?.trim();
    if (next && next !== name) await run(() => api.update({ name: next.slice(0, 60) }));
  };

  const leaveOrDelete = async () => {
    const remove = isAdmin;
    const confirmed = await openConfirmModal({
      title: t(remove ? 'message.deleteGroupTitle' : 'message.leaveGroupTitle'),
      description: t(remove ? 'message.deleteGroupText' : 'message.leaveGroupText'),
      confirmLabel: t(remove ? 'message.deleteGroup' : 'message.leaveGroup'),
      cancelLabel: t('common.cancel'),
      danger: true,
    });
    if (!confirmed) return;
    if (await run(remove ? api.remove : api.leave)) close(onGone);
  };

  const saveMember = async (phone: string) => {
    const values = await openFormModal({
      title: t('contacts.newContact'),
      description: phone,
      confirmLabel: t('common.save'),
      cancelLabel: t('common.cancel'),
      fields: [{ key: 'name', label: t('contacts.contactName'), required: true }],
    });
    const contactName = values?.name?.trim();
    if (contactName && !(await onSaveContact(contactName.slice(0, 60), phone))) {
      setError(t('contacts.saveFailed'));
    }
  };

  const selfKey = normalizePhoneKey(selfPhone);
  const savedKeys = useMemo(
    () => new Set(contacts.map((contact) => normalizePhoneKey(contact.number))),
    [contacts]
  );
  const sorted = useMemo(() => {
    if (!members) return [];
    const isSelf = (m: GroupMember) => normalizePhoneKey(m.phone) === selfKey;
    return [...members].sort(
      (a, b) =>
        Number(isSelf(b)) - Number(isSelf(a)) ||
        Number(b.role === 'admin') - Number(a.role === 'admin') ||
        nameFor(a.phone).localeCompare(nameFor(b.phone))
    );
  }, [members, nameFor, selfKey]);

  return (
    <>
      <MessageSheet {...sheetProps} top={150} title={t('message.groupInfo')}>
        {adding ? (
          <AddMembers
            contacts={contacts}
            exclude={members ?? []}
            busy={busy}
            onCancel={() => setAdding(false)}
            onAdd={async (phones) => {
              if (await run(() => api.addMembers(phones))) setAdding(false);
            }}
          />
        ) : (
          <PhoneScrollArea className={classes.sheetBody}>
            <div className={classes.groupHero}>
              <span className={classes.groupPhoto}>
                <MessageAvatar name={name} src={photo} size={92} group />
                {isAdmin && (
                  <UnstyledButton
                    className={classes.groupPhotoEdit}
                    aria-label={t('message.changePhoto')}
                    onClick={() => setPickingPhoto(true)}
                  >
                    <Icon icon="solar:camera-bold" />
                  </UnstyledButton>
                )}
              </span>
              <UnstyledButton
                className={classes.groupName}
                onClick={() => void rename()}
                disabled={!isAdmin}
              >
                <PhoneNumber value={name} />
                {isAdmin && <Icon icon="solar:pen-2-linear" />}
              </UnstyledButton>
              <span className={classes.groupMeta}>
                {members ? t('message.members', { count: members.length }) : ' '}
              </span>
            </div>

            {error && (
              <p className={classes.sendError} role="alert">
                {error}
              </p>
            )}

            <div className={classes.section}>{t('message.participants')}</div>
            <div className={classes.groupList}>
              {isAdmin && (
                <UnstyledButton className={classes.memberRow} onClick={() => setAdding(true)}>
                  <span className={classes.memberAdd}>
                    <Icon icon="mingcute:add-line" />
                  </span>
                  <span className={classes.memberText}>
                    <b className={classes.memberAddLabel}>{t('message.addMember')}</b>
                  </span>
                </UnstyledButton>
              )}
              {!members ? (
                <div className={classes.center}>
                  <Loader size="sm" />
                </div>
              ) : (
                sorted.map((member) => {
                  const self = normalizePhoneKey(member.phone) === selfKey;
                  const display = self ? t('message.you') : nameFor(member.phone);
                  return (
                    <UnstyledButton
                      key={member.phone}
                      component={self ? 'div' : 'button'}
                      data-fade-up
                      className={classes.memberRow}
                      onClick={
                        self ? undefined : () => setPicked({ phone: member.phone, name: display })
                      }
                    >
                      <MessageAvatar name={display} size={40} />
                      <span className={classes.memberText}>
                        <b>
                          <PhoneNumber value={display} />
                        </b>
                        {!self && display !== member.phone && (
                          <small>
                            <PhoneNumber value={member.phone} />
                          </small>
                        )}
                      </span>
                      {member.role === 'admin' && (
                        <span className={classes.memberBadge}>{t('message.admin')}</span>
                      )}
                    </UnstyledButton>
                  );
                })
              )}
            </div>

            {members && (
              <UnstyledButton
                className={classes.groupDanger}
                disabled={busy}
                onClick={() => void leaveOrDelete()}
              >
                <Icon icon={isAdmin ? 'solar:trash-bin-trash-bold' : 'solar:logout-2-bold'} />
                {t(isAdmin ? 'message.deleteGroup' : 'message.leaveGroup')}
              </UnstyledButton>
            )}
          </PhoneScrollArea>
        )}
      </MessageSheet>

      {picked && (
        <MemberSheet
          name={picked.name}
          phone={picked.phone}
          canRemove={isAdmin}
          onClose={() => setPicked(null)}
          onCall={() => onCall(picked.phone)}
          onSave={
            savedKeys.has(normalizePhoneKey(picked.phone))
              ? undefined
              : () => void saveMember(picked.phone)
          }
          onRemove={() => void run(() => api.removeMember(picked.phone))}
        />
      )}

      {pickingPhoto && (
        <GalleryPicker
          imagesOnly
          max={1}
          onClose={() => setPickingPhoto(false)}
          onAdd={(items) => {
            const image = items.find((item) => item.type === 'image');
            if (image) void run(() => api.update({ avatar: image.src }));
          }}
        />
      )}
    </>
  );
}

/** Tapping a participant: their name and number, Call and (for the admin) Remove. */
function MemberSheet({
  name,
  phone,
  canRemove,
  onClose,
  onCall,
  onSave,
  onRemove,
}: {
  name: string;
  phone: string;
  canRemove: boolean;
  onClose: () => void;
  onCall: () => void;
  /** Only for numbers that are not in the contacts yet. */
  onSave?: () => void;
  onRemove: () => void;
}) {
  const { t } = useLocales();
  const { close, sheetProps } = useMountedSheet(onClose);
  const closeThen = (action: () => void) =>
    close(() => {
      onClose();
      action();
    });

  return (
    <MessageSheet
      {...sheetProps}
      withCloseButton={false}
      aria-label={name}
      styles={{ body: { padding: 'calc(18 * var(--u)) calc(16 * var(--u)) calc(40 * var(--u))' } }}
    >
      <div className={classes.memberSheetHead}>
        <b>
          <PhoneNumber value={name} />
        </b>
        {name !== phone && (
          <small>
            <PhoneNumber value={phone} />
          </small>
        )}
      </div>
      <div className={classes.ctxActions}>
        <UnstyledButton className={classes.ctxAction} onClick={() => closeThen(onCall)}>
          <Icon icon="solar:phone-bold" />
          {t('phone.call')}
        </UnstyledButton>
        {onSave && (
          <UnstyledButton className={classes.ctxAction} onClick={() => closeThen(onSave)}>
            <Icon icon="solar:user-plus-bold" />
            {t('common.save')}
          </UnstyledButton>
        )}
        {canRemove && (
          <UnstyledButton
            className={classes.ctxAction}
            data-danger
            onClick={() => closeThen(onRemove)}
          >
            <Icon icon="solar:user-cross-bold" />
            {t('message.removeMember')}
          </UnstyledButton>
        )}
      </div>
    </MessageSheet>
  );
}

/** Contact list with multi-select for adding people to the group. */
function AddMembers({
  contacts,
  exclude,
  busy,
  onCancel,
  onAdd,
}: {
  contacts: PhoneContact[];
  exclude: GroupMember[];
  busy: boolean;
  onCancel: () => void;
  onAdd: (phones: string[]) => void;
}) {
  const { t } = useLocales();
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const taken = useMemo(() => new Set(exclude.map((m) => normalizePhoneKey(m.phone))), [exclude]);
  const list = useMemo(() => {
    const term = query.trim().toLowerCase();
    return contacts
      .filter((c) => !taken.has(normalizePhoneKey(c.number)))
      .filter((c) => !term || c.name.toLowerCase().includes(term) || matchesPhone(c.number, term))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [contacts, query, taken]);

  const toggle = (number: string) =>
    setChosen((current) =>
      current.includes(number) ? current.filter((n) => n !== number) : [...current, number]
    );

  return (
    <>
      <div className={classes.addHead}>
        <BackButton label={t('message.addMember')} onClick={onCancel} />
      </div>
      <label className={classes.panelSearch}>
        <Icon icon="mingcute:search-line" />
        <input {...phoneInputProps(query, setQuery)} placeholder={t('common.search')} />
      </label>
      <PhoneScrollArea className={classes.sheetBody}>
        {list.length === 0 ? (
          <p className={classes.none}>{t('contacts.noContactsFound')}</p>
        ) : (
          list.map((contact) => {
            const on = chosen.includes(contact.number);
            return (
              <UnstyledButton
                key={contact.number}
                data-fade-up
                className={classes.suggest}
                onClick={() => toggle(contact.number)}
              >
                <MessageAvatar name={contact.name} size={42} />
                <span className={classes.suggestText}>
                  <span className={classes.suggestName}>
                    <PhoneNumber value={contact.name} />
                  </span>
                  <span className={classes.suggestSub}>
                    <PhoneNumber value={contact.number} />
                  </span>
                </span>
                <span className={classes.memberCheck} data-on={on || undefined}>
                  {on && <Icon icon="mingcute:check-fill" />}
                </span>
              </UnstyledButton>
            );
          })
        )}
      </PhoneScrollArea>
      <UnstyledButton
        className={classes.pickerAdd}
        disabled={chosen.length === 0 || busy}
        onClick={() => onAdd(chosen)}
      >
        {busy ? (
          <Loader size="xs" color="white" />
        ) : (
          t('message.addPeople', { count: chosen.length })
        )}
      </UnstyledButton>
    </>
  );
}
