import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { NumberInput, TextInput } from '@mantine/core';
import { useStackNav } from '../../../hooks/useStackNav';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';
import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PaymentDrawer } from '../../PaymentDrawer/PaymentDrawer';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { formatMoney as money } from '../Message/attachments';
import {
  SettingsGlyph,
  SettingsGroup,
  SettingsItem,
  SettingsSection,
} from '../Settings/SettingsList';
import { BillMark, principal } from './BillMark';
import type { Bill } from './Bills';
import classes from './Bills.module.css';

export type Mode = 'company' | 'admin' | 'individual';
export type Rights = {
  company?: boolean;
  admin?: boolean;
  boss?: boolean;
  individual?: boolean;
  earnings: number;
  rate: number;
  parts: number;
  interval: number;
};
export const previewRights: Rights = {
  company: true,
  admin: true,
  boss: true,
  individual: true,
  earnings: 120,
  rate: 0.15,
  parts: 12,
  interval: 30,
};
type Page =
  | 'overview'
  | 'new'
  | 'finalize'
  | 'permissions'
  | 'statistics'
  | 'vault'
  | 'pending'
  | 'history'
  | 'templates'
  | 'edit'
  | 'taxes';
type Person = { id: number; name: string; authorized?: boolean; employee?: boolean };
type Template = { id?: number; reason: string; amount: number; minutes: number; kind: string };
type Data = {
  ok: boolean;
  title: string;
  people: Person[];
  access?: Person[];
  templates?: Template[];
  balance?: number;
  society?: boolean;
  stateRevenue?: number;
  invoices?: Bill[];
  taxes?: Bill[];
  activity?: { actor: string; kind: string; amount: number; created: number }[];
};
const blank = { reason: '', amount: 0, minutes: 1440, kind: 'citizen' };
const seconds = () => Math.floor(Date.now() / 1000);
const sample = {
  id: 22,
  issuer: 'Benny’s',
  employee: 'Taylor Reed',
  customer: 'Riya Patel',
  reason: 'Service',
  amount: 800,
  vat: 120,
  deadline: seconds() + 86400,
  tax: 0,
  issued: seconds(),
};
const previews: Partial<Record<Mode, Data>> = {};
function preview(mode: Mode): Data {
  return {
    ok: true,
    title: mode === 'company' ? 'Benny’s' : 'Taylor Reed',
    people: [
      { id: 1, name: 'Riya Patel', employee: true },
      { id: 2, name: 'Alex Carter' },
    ],
    access: [],
    templates: [],
    balance: 1600,
    stateRevenue: 120,
    activity: [],
    invoices: [
      sample,
      { ...sample, id: 21, paid: seconds(), commission: mode === 'company' ? 200 : sample.amount },
    ],
    taxes: [
      {
        ...sample,
        id: 23,
        issuer: 'State',
        customer: undefined,
        employee: undefined,
        tax: 1,
        reason: 'Business tax',
      },
    ],
  };
}
const totalDue = (bills: Bill[]) => bills.reduce((n, b) => n + b.amount + (b.vat ?? 0), 0);
const sum = (bills: Bill[]) => bills.reduce((n, b) => n + b.amount, 0);
export default function Administration({
  mode,
  rights,
  exit,
}: {
  mode: Mode;
  rights: Rights;
  exit: () => void;
}) {
  const { t } = useLocales();
  const label = (key: string) => t('bills.' + key);
  const { darkMode } = usePhoneUiConfigStore();
  const every = (m: number) =>
    m % 10080 === 0
      ? t('bills.everyWeek', { count: m / 10080 })
      : m % 1440 === 0
        ? t('bills.everyDay', { count: m / 1440 })
        : m % 60 === 0
          ? t('bills.everyHour', { count: m / 60 })
          : t('bills.everyMin', { count: m });
  const { openConfirmModal } = usePhoneModal();
  const { current: page, push, back, reset, canGoBack } = useStackNav<Page>('overview');
  const [data, setData] = useState<Data>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revision, reload] = useState(0);
  const [query, search] = useState('');
  const [who, select] = useState<Person>();
  const [lines, setLines] = useState([{ reason: '', amount: 0 }]);
  const [parts, split] = useState(1);
  const [interval, gap] = useState(1);
  const [discount, reduce] = useState(0);
  const [period, filter] = useState('0');
  const [amount, setAmount] = useState(0);
  const [rule, edit] = useState<Template>(blank);
  const [payment, pay] = useState<Bill>();
  const [earnings, earned] = useState(rights.earnings);
  const company = mode === 'company',
    admin = mode === 'admin',
    boss = company && rights.boss;
  const claimOnly = mode === 'individual' && !rights.individual;
  useEffect(() => {
    let live = true;
    if (claimOnly) return;
    setError(false);
    fetchNui<Data>(
      'bills:manage',
      { mode, action: 'view' },
      isEnvBrowser() ? (previews[mode] ?? preview(mode)) : undefined
    )
      .then((d) => {
        if (live) {
          if (d.ok) {
            // Empty Lua tables may arrive as objects from NUI.
            for (const key of [
              'people',
              'access',
              'templates',
              'invoices',
              'taxes',
              'activity',
            ] as const) {
              if (!Array.isArray(d[key])) d[key] = [];
            }
            setData(d);
          } else setError(true);
        }
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [mode, revision, claimOnly]);
  useEffect(() => {
    if (isEnvBrowser() && data) previews[mode] = data;
  }, [mode, data]);
  function go(next: Page) {
    search('');
    setError(false);
    push(next);
  }
  async function change(
    action: string,
    args: Record<string, unknown>,
    local: (d: Data) => Data,
    done?: () => void
  ) {
    if (busy) return;
    if (
      ['revoke', 'delete', 'cancel', 'withdraw', 'society', 'deposit', 'issue'].includes(action) &&
      !(await openConfirmModal({
        title: label(action),
        description:
          amount && ['withdraw', 'society', 'deposit'].includes(action)
            ? money(amount)
            : label('confirm'),
        danger: ['delete', 'revoke', 'cancel'].includes(action),
      }))
    )
      return;
    setBusy(true);
    setError(false);
    try {
      const result = await fetchNui<{ ok: boolean }>(
        'bills:manage',
        { action, mode, ...args },
        { ok: true }
      );
      if (!result.ok) {
        setError(true);
        return;
      }
      if (data && isEnvBrowser()) setData(local(data));
      if (action === 'claim' && isEnvBrowser()) previewRights.earnings = 0;
      if (!isEnvBrowser()) reload((n) => n + 1);
      done?.();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const invoices = data?.invoices ?? [];
  const paid = invoices.filter((b) => b.paid),
    pending = invoices.filter((b) => !b.paid);
  const total = Math.round((lines.reduce((s, l) => s + l.amount, 0) * (100 - discount)) / 100);
  const installments = Array.from({ length: parts }, (_, i) => {
    const amount = Math.floor(total / parts) + (i < total % parts ? 1 : 0);
    return { amount, vat: Math.round(amount * rights.rate) };
  });
  const vat = installments.reduce((sum, line) => sum + line.vat, 0);
  const matches = (s: string) => s.toLowerCase().includes(query.trim().toLowerCase());
  const input = (
    <TextInput
      className={classes.search}
      variant="unstyled"
      placeholder={label('search')}
      value={query}
      onChange={(e) => search(e.currentTarget.value)}
      leftSection={<Icon icon="solar:magnifer-linear" />}
    />
  );
  const empty = <p className={classes.none}>{label('noResults')}</p>;
  const field = (
    key: string,
    value: number,
    onChange: (v: number) => void,
    max = 10000000,
    min = 0
  ) => (
    <NumberInput
      classNames={{ root: classes.field, label: classes.fieldLabel, input: classes.fieldInput }}
      variant="unstyled"
      label={label(key)}
      value={value || ''}
      min={min}
      max={max}
      hideControls
      allowNegative={false}
      allowDecimal={false}
      clampBehavior="strict"
      onChange={(v) => onChange(Math.max(min, Math.min(max, Number(v) || 0)))}
    />
  );
  const row = (target: Page, icon: ReactNode, value?: string) => (
    <SettingsItem
      key={target}
      label={label(target)}
      icon={icon}
      value={value}
      onClick={() => go(target)}
    />
  );
  const people = (data?.people ?? []).filter(
    (p) =>
      matches(p.name) &&
      (page !== 'permissions' ||
        ((admin || p.employee) &&
          !p.authorized &&
          !(isEnvBrowser() && data?.access?.some((x) => x.id === p.id))))
  );
  const visible = (
    page === 'taxes' ? (data?.taxes ?? []) : page === 'history' ? paid : pending
  ).filter((b) => matches([b.customer, b.employee, b.reason, b.amount].join(' ')));
  const stats = paid.filter(
    (b) => !+period || Number(b.paid) >= seconds() - Number(period) * 86400
  );
  const leaders = new Map<string, number>();
  for (const b of stats) {
    const k = b.employee || b.issuer;
    leaders.set(k, (leaders.get(k) || 0) + b.amount);
  }
  const ranked = [...leaders].sort((a, b) => b[1] - a[1]);
  const subtotal = lines.reduce((s, l) => s + l.amount, 0);
  const startInvoice = () => {
    select(undefined);
    setLines([{ reason: '', amount: 0 }]);
    split(1);
    gap(1);
    reduce(0);
    go('new');
  };
  const footer =
    page === 'new' && who ? (
      <div className={classes.footer}>
        <button
          type="button"
          className={classes.payBtn}
          disabled={lines.some((l) => !l.reason.trim() || !l.amount)}
          onClick={() => go('finalize')}
        >
          {label('finalize')}
        </button>
      </div>
    ) : page === 'finalize' && who ? (
      <div className={classes.footer}>
        <button
          type="button"
          className={classes.payBtn}
          disabled={total < parts || busy}
          onClick={() =>
            change(
              'issue',
              { lines, parts, interval, discount, target: who.id, recipient: who.name },
              (d) => ({
                ...d,
                invoices: [
                  ...installments.map((part, index) => {
                    const issued = seconds() + index * interval * 86400;
                    return {
                      ...part,
                      issued,
                      deadline: issued + 2 * 86400,
                      id: Date.now() + index,
                      tax: 0,
                      issuer: d.title,
                      employee: sample.employee,
                      customer: who.name,
                      reason:
                        lines.map((l) => l.reason).join(', ') +
                        (parts > 1 ? ' (' + (index + 1) + '/' + parts + ')' : ''),
                    };
                  }),
                  ...invoices,
                ],
              }),
              reset
            )
          }
        >
          {label('issue')} · {money(total + vat)}
        </button>
      </div>
    ) : page === 'edit' ? (
      <div className={classes.footer}>
        <button
          type="button"
          className={classes.payBtn}
          disabled={busy || !rule.amount || !rule.reason.trim()}
          onClick={() =>
            change(
              'template',
              rule,
              (d) => ({
                ...d,
                templates: [
                  ...(d.templates ?? []).filter((x) => x.id !== rule.id),
                  { ...rule, id: rule.id ?? Date.now() },
                ],
              }),
              back
            )
          }
        >
          {label('save')}
        </button>
      </div>
    ) : undefined;

  return (
    <PhoneAppPage
      className={classes.admin}
      data-tone={darkMode ? 'dark' : 'light'}
      data-mode={mode}
      background={darkMode ? '#000' : '#f2f2f7'}
      c={darkMode ? 'white' : 'black'}
      inlinePadding="calc(16 * var(--u))"
      bottomInset={footer ? 'calc(130 * var(--u))' : 'calc(40 * var(--u))'}
      footer={footer}
      header={
        <>
          <header className={classes.adminBar}>
            <BackButton
              onClick={() => {
                setError(false);
                search('');
                if (canGoBack) back();
                else exit();
              }}
            />
            <span className={classes.adminTitle}>{label(page === 'overview' ? mode : page)}</span>
            {page === 'templates' ? (
              <PillButton
                accent
                aria-label={label('add')}
                icon="solar:add-circle-bold"
                onClick={() => {
                  edit(blank);
                  go('edit');
                }}
              />
            ) : (
              <span className={classes.adminSpacer} />
            )}
          </header>
          {error && (
            <p role="alert" className={classes.alert}>
              <Icon icon="solar:danger-circle-bold" />
              {label('rejected')}
            </p>
          )}
        </>
      }
    >
      <div className={classes.adminBody}>
        {page === 'overview' && (
          <>
            {data && (
              <section className={classes.hero} data-kind={admin ? 'taxes' : mode}>
                <span className={classes.heroLabel}>
                  {admin ? label('stateRevenue') : data.title}
                </span>
                <strong className={classes.heroAmount}>
                  {money(admin ? (data.stateRevenue ?? 0) : sum(paid))}
                </strong>
                {!admin && (
                  <>
                    <span className={classes.heroMeta}>{label('collected')}</span>
                    <span className={classes.heroStats}>
                      <span>
                        <b>{pending.length}</b>
                        {label('pending')}
                      </span>
                      <span>
                        <b>{paid.length}</b>
                        {label('history')}
                      </span>
                    </span>
                    <button type="button" className={classes.payAll} onClick={startInvoice}>
                      <Icon icon="solar:document-add-bold" />
                      {label('new')}
                    </button>
                  </>
                )}
              </section>
            )}
            {!admin && !!earnings && (
              <SettingsGroup>
                <SettingsItem
                  icon={
                    <SettingsGlyph icon="solar:wallet-money-bold" from="#34c759" to="#1f8f4a" />
                  }
                  label={label('earnings')}
                  hint={money(earnings)}
                  right={
                    <button
                      type="button"
                      className={classes.smallBtn}
                      disabled={busy}
                      onClick={() =>
                        change(
                          'claim',
                          {},
                          (d) => d,
                          () => earned(0)
                        )
                      }
                    >
                      {label('claim')}
                    </button>
                  }
                />
              </SettingsGroup>
            )}
            {data && (
              <SettingsSection label={label('manage')}>
                <SettingsGroup>
                  {!admin &&
                    row(
                      'pending',
                      <SettingsGlyph icon="solar:bill-list-bold" from="#ffb340" to="#ff8a00" />,
                      money(totalDue(pending))
                    )}
                  {!admin &&
                    row(
                      'history',
                      <SettingsGlyph icon="solar:check-circle-bold" from="#3ddc84" to="#16ae7a" />,
                      money(totalDue(paid))
                    )}
                  {!admin &&
                    row(
                      'statistics',
                      <SettingsGlyph icon="solar:chart-2-bold" from="#7d80ff" to="#5458e6" />
                    )}
                  {boss &&
                    row(
                      'vault',
                      <SettingsGlyph icon="solar:safe-square-bold" from="#40a0ff" to="#0a6cff" />,
                      money(data.balance ?? 0)
                    )}
                  {(admin || boss) &&
                    row(
                      'permissions',
                      <SettingsGlyph
                        icon="solar:users-group-rounded-bold"
                        from="#c17bff"
                        to="#9447e0"
                      />,
                      admin ? undefined : String(data.access?.length ?? 0)
                    )}
                  {boss &&
                    row(
                      'taxes',
                      <SettingsGlyph icon="solar:bank-bold" from="#ff6b81" to="#db3550" />,
                      money(totalDue((data.taxes ?? []).filter((b) => !b.paid)))
                    )}
                  {admin &&
                    row(
                      'templates',
                      <SettingsGlyph icon="solar:document-add-bold" from="#40a0ff" to="#0a6cff" />,
                      String(data.templates?.length ?? 0)
                    )}
                </SettingsGroup>
              </SettingsSection>
            )}
            {!data && !claimOnly && (
              <div className={classes.empty}>
                <span className={classes.emptyIcon}>
                  <Icon icon={error ? 'solar:danger-triangle-bold' : 'solar:hourglass-line-bold'} />
                </span>
                <p>{label(error ? 'failed' : 'loading')}</p>
                {error && (
                  <button
                    type="button"
                    className={classes.ghost}
                    onClick={() => reload((n) => n + 1)}
                  >
                    {label('retry')}
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {(page === 'permissions' || (page === 'new' && !who)) && (
          <>
            {page === 'permissions' && (
              <SettingsSection label={label('authorized')} aside={data?.access?.length ?? 0}>
                <SettingsGroup>
                  {!data?.access?.length && <p className={classes.none}>{label('noAccess')}</p>}
                  {data?.access?.map((p) => (
                    <SettingsItem
                      key={p.id}
                      icon={<BillMark name={p.name} size={32} />}
                      label={p.name}
                      hint={'#' + p.id}
                      right={
                        <button
                          type="button"
                          className={classes.smallBtn}
                          data-danger
                          disabled={busy}
                          onClick={() =>
                            change('revoke', { id: p.id }, (d) => ({
                              ...d,
                              access: d.access?.filter((x) => x.id !== p.id),
                            }))
                          }
                        >
                          {label('remove')}
                        </button>
                      }
                    />
                  ))}
                </SettingsGroup>
              </SettingsSection>
            )}
            <SettingsSection label={label(page === 'new' ? 'recipient' : 'grant')}>
              {input}
              <SettingsGroup>
                {!people.length && empty}
                {people.map((p) =>
                  page === 'new' ? (
                    <SettingsItem
                      key={p.id}
                      icon={<BillMark name={p.name} size={32} />}
                      label={p.name}
                      hint={'#' + p.id}
                      onClick={() => select(p)}
                    />
                  ) : (
                    <SettingsItem
                      key={p.id}
                      icon={<BillMark name={p.name} size={32} />}
                      label={p.name}
                      hint={'#' + p.id}
                      right={
                        <button
                          type="button"
                          className={classes.smallBtn}
                          disabled={busy}
                          onClick={() =>
                            change('grant', { target: p.id, recipient: p.name }, (d) => ({
                              ...d,
                              access: [...(d.access ?? []).filter((x) => x.id !== p.id), p],
                            }))
                          }
                        >
                          {label('grantShort')}
                        </button>
                      }
                    />
                  )
                )}
              </SettingsGroup>
            </SettingsSection>
          </>
        )}

        {page === 'new' && who && (
          <>
            <SettingsSection label={label('billTo')}>
              <SettingsGroup>
                <SettingsItem
                  icon={<BillMark name={who.name} size={32} />}
                  label={who.name}
                  hint={'#' + who.id}
                  value={label('change')}
                  onClick={() => select(undefined)}
                />
              </SettingsGroup>
            </SettingsSection>
            {lines.map((l, i) => (
              <SettingsSection
                key={i}
                label={label('charge') + ' ' + (i + 1)}
                aside={
                  lines.length > 1 && (
                    <button
                      type="button"
                      className={classes.linkBtn}
                      data-danger
                      onClick={() => setLines(lines.filter((_, j) => i !== j))}
                    >
                      {label('delete')}
                    </button>
                  )
                }
              >
                <div className={classes.form}>
                  <TextInput
                    classNames={{
                      root: classes.field,
                      label: classes.fieldLabel,
                      input: classes.fieldInput,
                    }}
                    variant="unstyled"
                    label={label('reason')}
                    maxLength={90}
                    value={l.reason}
                    onChange={(e) =>
                      setLines(
                        lines.map((x, j) => (i === j ? { ...x, reason: e.currentTarget.value } : x))
                      )
                    }
                  />
                  {field('amount', l.amount, (v) =>
                    setLines(lines.map((x, j) => (i === j ? { ...x, amount: v } : x)))
                  )}
                </div>
              </SettingsSection>
            ))}
            <button
              type="button"
              className={classes.addLine}
              disabled={lines.length >= 10}
              onClick={() => setLines([...lines, { reason: '', amount: 0 }])}
            >
              <Icon icon="solar:add-circle-bold" />
              {label('addCharge')}
            </button>
          </>
        )}

        {page === 'finalize' && who && (
          <>
            <div className={classes.receipt}>
              <BillMark name={who.name} size={56} />
              <p className={classes.receiptIssuer}>{who.name}</p>
              <strong className={classes.receiptAmount}>{money(total + vat)}</strong>
            </div>
            <SettingsSection label={label('charges')}>
              <div className={classes.list}>
                {lines.map((l, i) => (
                  <div key={i} className={classes.line}>
                    <span>{l.reason}</span>
                    <span>{money(l.amount)}</span>
                  </div>
                ))}
                {!!discount && (
                  <div className={classes.line} data-stage="paid">
                    <span>
                      {label('discountLine')} ({discount}%)
                    </span>
                    <span>-{money(subtotal - total)}</span>
                  </div>
                )}
                <div className={classes.line}>
                  <span>
                    {label('vat')} ({Math.round(rights.rate * 100)}%)
                  </span>
                  <span>{money(vat)}</span>
                </div>
                <div className={classes.line} data-total>
                  <span>{label('totalLine')}</span>
                  <span>{money(total + vat)}</span>
                </div>
              </div>
            </SettingsSection>
            <SettingsSection label={label('terms')}>
              <div className={classes.form}>
                {field('discount', discount, reduce, 99)}
                {field('parts', parts, split, rights.parts, 1)}
                {parts > 1 && field('interval', interval, gap, rights.interval, 1)}
              </div>
            </SettingsSection>
            {parts > 1 && (
              <p className={classes.note}>
                {t('bills.splitNote', {
                  parts,
                  amount: money(Math.ceil(total / parts)),
                  days: interval,
                })}
              </p>
            )}
          </>
        )}

        {['history', 'pending', 'taxes'].includes(page) && (
          <>
            {input}
            <SettingsSection label={label(page)} aside={money(totalDue(visible))}>
              <div className={classes.list}>
                {!visible.length && empty}
                {visible.map((b) => {
                  const who = b.customer ?? b.issuer;
                  const late = !b.paid && b.deadline <= seconds();
                  return (
                    <div key={b.id} className={classes.row}>
                      <BillMark
                        name={who}
                        icon={page === 'taxes' ? 'solar:buildings-2-bold' : undefined}
                      />
                      <span className={classes.rowText}>
                        <span className={classes.rowTitle}>{who}</span>
                        <span className={classes.rowSub}>
                          #{b.id} · {b.reason}
                          {b.employee ? ' · ' + b.employee : ''}
                        </span>
                        {!!b.commission && (
                          <span className={classes.rowSub} data-stage="paid">
                            {label('earnings')} · {money(b.commission)}
                          </span>
                        )}
                      </span>
                      <span className={classes.rowEnd}>
                        <span className={classes.rowAmount}>{money(b.amount + (b.vat ?? 0))}</span>
                        <span
                          className={classes.rowStatus}
                          data-stage={b.paid ? 'paid' : late ? 'late' : 'soon'}
                        >
                          {new Date((b.paid || b.deadline) * 1000).toLocaleDateString(undefined, {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </span>
                        {!b.paid &&
                          b.canCancel !== false &&
                          (page === 'taxes' ? (
                            <button
                              type="button"
                              className={classes.smallBtn}
                              onClick={() => pay(b)}
                            >
                              {label('pay')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className={classes.linkBtn}
                              data-danger
                              disabled={busy}
                              onClick={() =>
                                change('cancel', { id: b.id }, (d) => ({
                                  ...d,
                                  invoices: invoices.filter((x) => x.id !== b.id),
                                }))
                              }
                            >
                              {label('cancelShort')}
                            </button>
                          ))}
                      </span>
                    </div>
                  );
                })}
              </div>
            </SettingsSection>
          </>
        )}

        {page === 'statistics' && (
          <>
            <OffsetSegmentedControl
              value={period}
              onChange={filter}
              data={['0', '1', '7', '30'].map((value) => ({
                value,
                label: label('period' + value),
              }))}
            />
            <section className={classes.hero} data-kind="stats">
              <span className={classes.heroLabel}>{label('collected')}</span>
              <strong className={classes.heroAmount}>{money(sum(stats))}</strong>
              <span className={classes.heroMeta}>
                {stats.length} · {label('history')}
              </span>
            </section>
            <SettingsSection label={label('leaders')}>
              <div className={classes.list}>
                {!ranked.length && empty}
                {ranked.map(([name, value], i) => (
                  <div key={name} className={classes.row}>
                    <span className={classes.rank} data-top={i < 3 ? i + 1 : undefined}>
                      {i + 1}
                    </span>
                    <span className={classes.rowText}>
                      <span className={classes.rowTitle}>{name}</span>
                      <span className={classes.meterRow}>
                        <i style={{ width: (value / ranked[0][1]) * 100 + '%' }} />
                      </span>
                    </span>
                    <span className={classes.rowAmount}>{money(value)}</span>
                  </div>
                ))}
              </div>
            </SettingsSection>
          </>
        )}

        {page === 'vault' && data && (
          <>
            <section className={classes.hero} data-kind="paid">
              <span className={classes.heroLabel}>{label('vault')}</span>
              <strong className={classes.heroAmount}>{money(data.balance ?? 0)}</strong>
              <span className={classes.heroMeta}>{data.title}</span>
            </section>
            <div className={classes.form}>{field('amount', amount, setAmount)}</div>
            <div className={classes.actions}>
              {(['deposit', 'withdraw', ...(data.society ? ['society'] : [])] as const).map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    className={classes.action}
                    disabled={
                      busy || !amount || (key !== 'deposit' && amount > (data.balance ?? 0))
                    }
                    onClick={() =>
                      change(
                        key,
                        { amount },
                        (d) => ({
                          ...d,
                          balance: (d.balance ?? 0) + (key === 'deposit' ? amount : -amount),
                          activity: [
                            {
                              actor: sample.employee,
                              kind: key,
                              amount: key === 'deposit' ? amount : -amount,
                              created: seconds(),
                            },
                            ...(d.activity ?? []),
                          ],
                        }),
                        () => setAmount(0)
                      )
                    }
                  >
                    <Icon
                      icon={
                        key === 'deposit'
                          ? 'solar:download-minimalistic-bold'
                          : key === 'withdraw'
                            ? 'solar:upload-minimalistic-bold'
                            : 'solar:buildings-2-bold'
                      }
                    />
                    {label(key)}
                  </button>
                )
              )}
            </div>
            <SettingsSection label={label('activity')}>
              {input}
              <div className={classes.list}>
                {(() => {
                  const moves = [
                    ...(data.activity ?? []),
                    ...paid.map((b) => ({
                      actor: b.customer || b.reason,
                      created: b.paid!,
                      amount: b.amount - (b.commission ?? 0),
                      kind: 'invoiceCredit',
                    })),
                  ]
                    .sort((a, b) => b.created - a.created)
                    .filter((m) => matches(m.actor + ' ' + label(m.kind)));
                  if (!moves.length) return empty;
                  return moves.map((m, i) => (
                    <div key={i} className={classes.row}>
                      <span className={classes.flow} data-in={m.amount > 0 || undefined}>
                        <Icon
                          icon={
                            m.amount > 0
                              ? 'solar:arrow-left-down-linear'
                              : 'solar:arrow-right-up-linear'
                          }
                        />
                      </span>
                      <span className={classes.rowText}>
                        <span className={classes.rowTitle}>{m.actor}</span>
                        <span className={classes.rowSub}>
                          {label(m.kind)} · {new Date(m.created * 1000).toLocaleDateString()}
                        </span>
                      </span>
                      <span className={classes.rowAmount} data-in={m.amount > 0 || undefined}>
                        {m.amount > 0 ? '+' : '−'}
                        {money(Math.abs(m.amount))}
                      </span>
                    </div>
                  ));
                })()}
              </div>
            </SettingsSection>
          </>
        )}

        {page === 'templates' && (
          <SettingsGroup>
            {!data?.templates?.length && <p className={classes.none}>{label('noTemplates')}</p>}
            {data?.templates?.map((r) => (
              <SettingsItem
                key={r.id}
                icon={
                  r.kind === 'business' ? (
                    <SettingsGlyph icon="solar:case-bold" from="#ffb340" to="#ff8a00" />
                  ) : (
                    <SettingsGlyph icon="solar:user-bold" from="#40a0ff" to="#0a6cff" />
                  )
                }
                label={r.reason}
                hint={label(r.kind) + ' · ' + every(r.minutes)}
                value={money(r.amount)}
                onClick={() => {
                  edit(r);
                  go('edit');
                }}
              />
            ))}
          </SettingsGroup>
        )}

        {page === 'edit' && (
          <>
            <OffsetSegmentedControl
              data={['citizen', 'business'].map((value) => ({ value, label: label(value) }))}
              value={rule.kind}
              onChange={(kind) => edit({ ...rule, kind })}
            />
            <SettingsSection label={label('charge')}>
              <div className={classes.form}>
                <TextInput
                  classNames={{
                    root: classes.field,
                    label: classes.fieldLabel,
                    input: classes.fieldInput,
                  }}
                  variant="unstyled"
                  label={label('reason')}
                  maxLength={140}
                  value={rule.reason}
                  onChange={(e) => edit({ ...rule, reason: e.currentTarget.value })}
                />
                {field('amount', rule.amount, (v) => edit({ ...rule, amount: v }))}
              </div>
            </SettingsSection>
            <SettingsSection label={label('repeat')} aside={every(rule.minutes)}>
              <div className={classes.chips}>
                {([60, 1440, 10080, 43200] as const).map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    className={classes.preset}
                    data-on={rule.minutes === minutes || undefined}
                    onClick={() => edit({ ...rule, minutes })}
                  >
                    {every(minutes)}
                  </button>
                ))}
              </div>
              <div className={classes.form}>
                {field('minutes', rule.minutes, (v) => edit({ ...rule, minutes: v }), 525600, 1)}
              </div>
            </SettingsSection>
            {rule.id != null && (
              <button
                type="button"
                className={classes.addLine}
                data-danger
                disabled={busy}
                onClick={() =>
                  change(
                    'delete',
                    { id: rule.id },
                    (d) => ({
                      ...d,
                      templates: d.templates?.filter((x) => x.id !== rule.id),
                    }),
                    back
                  )
                }
              >
                <Icon icon="solar:trash-bin-trash-bold" />
                {label('delete')}
              </button>
            )}
          </>
        )}
      </div>
      <PaymentDrawer
        opened={!!payment}
        onClose={() => pay(undefined)}
        accountName={data?.title ?? ''}
        source={{ label: label('vault'), balance: data?.balance ?? 0 }}
        items={
          payment
            ? [
                { label: payment.reason, amount: principal(payment) },
                ...(payment.overdue
                  ? [{ label: label('surcharge'), amount: payment.amount - principal(payment) }]
                  : []),
                { label: label('vat'), amount: payment.vat ?? 0 },
              ]
            : []
        }
        onConfirm={async () => {
          if (!payment) return label('rejected');
          const total = payment.amount + (payment.vat ?? 0);
          if (total > (data?.balance ?? 0)) return label('funds');
          const result = await fetchNui<{ ok: boolean }>(
            'bills:pay',
            { vault: true, ids: [payment.id], total },
            { ok: true }
          );
          if (!result.ok) return label('rejected');
          if (!isEnvBrowser()) {
            reload((v) => v + 1);
            return;
          }
          if (data)
            setData({
              ...data,
              balance: (data.balance ?? 0) - total,
              activity: [
                { actor: sample.employee, kind: 'tax', amount: -total, created: seconds() },
                ...(data.activity ?? []),
              ],
              taxes: data.taxes?.map((b) => (b.id === payment.id ? { ...b, paid: seconds() } : b)),
            });
        }}
      />
    </PhoneAppPage>
  );
}
