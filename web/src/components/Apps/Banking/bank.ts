import { useCallback, useEffect, useState } from 'react';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { fetchNui } from '../../../utils/fetchNui';
import { useAppActive } from '../appActive';
import { mockContacts } from '../Phone/phone.mock';
import type { PhoneContact } from '../Phone/phone.types';
import { findContact, normalizeContacts } from '../Phone/phoneFormat';

export type Transaction = {
  id: number;
  number: string;
  /** Negative when you sent it. */
  amount: number;
  date: number;
};

export type NamedTransaction = Transaction & { name: string };

type BankData = { ok: boolean; balance?: number; history?: Transaction[] };

const now = Math.floor(Date.now() / 1000);
const mockData: BankData = {
  ok: true,
  balance: 24850,
  history: [
    { id: 6, number: '5550101', amount: -250, date: now - 1800 },
    { id: 5, number: '5550133', amount: 1200, date: now - 7200 },
    { id: 4, number: '5550001', amount: -80, date: now - 90000 },
    { id: 3, number: '5550999', amount: 500, date: now - 190000 },
    { id: 2, number: '5550142', amount: -1500, date: now - 320000 },
    { id: 1, number: '5550101', amount: 3000, date: now - 430000 },
  ],
};

/** Balance and history, read again each time the app comes to the front. */
export function useBank() {
  const active = useAppActive();
  const [data, setData] = useState<BankData | null>(null);
  const [contacts, setContacts] = useState<PhoneContact[]>([]);

  const reload = useCallback(async () => {
    const [next, list] = await Promise.all([
      fetchNui<BankData>('bank:getData', {}, mockData).catch(() => ({ ok: false })),
      fetchNui('phone:getContacts', {}, mockContacts).catch(() => []),
    ]);
    setData(next);
    setContacts(normalizeContacts(list));
  }, []);

  useNuiEvent('bank:refresh', () => {
    if (active) void reload();
  });
  useEffect(() => {
    if (active) void reload();
  }, [active, reload]);

  const history: NamedTransaction[] = (Array.isArray(data?.history) ? data.history : []).map(
    (item) => ({
      ...item,
      name: findContact(contacts, item.number)?.name ?? item.number,
    })
  );

  return {
    loaded: data !== null,
    failed: data !== null && !data.ok,
    balance: data?.balance ?? 0,
    history,
    reload,
  };
}
