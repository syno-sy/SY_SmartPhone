import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';

export type Staff = {
  offline?: string;
  id?: number;
  name: string;
  role: string;
  grade: number;
  duty?: boolean;
  phone?: string;
  self?: boolean;
  boss?: boolean;
};
export type Notice = { id: number; title: string; author: string; body: string; created: number };
export type Portal = {
  job: string;
  label: string;
  name: string;
  role: string;
  grade: number;
  maxGrade: number;
  salary: number;
  duty: boolean;
  boss: boolean;
  quit: boolean;
  recruit: boolean;
  manage: boolean;
  team: Staff[];
  notices: Notice[];
  balance?: number;
  bank?: number;
  activity?: { actor: string; amount: number; kind: string; created: number }[];
};
export type Request = {
  action: string;
  job?: string;
  id?: number;
  target?: number;
  offline?: string;
  grade?: number;
  name?: string;
  title?: string;
  body?: string;
  amount?: number;
};
type Result = Portal | { unemployed: true } | { error: string } | { ok: boolean };
export async function request(data: Request): Promise<Result> {
  if (isEnvBrowser()) return (await import('./demo')).demo(data);
  const transfer = data.action === 'deposit' || data.action === 'withdraw';
  return fetchNui<Result>(
    transfer ? 'bills:manage' : 'jobby:request',
    transfer ? { ...data, mode: 'company' } : data
  );
}
