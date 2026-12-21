import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';

export type Resident = {
  removable?: boolean;
  key: string;
  name?: string;
  avatar?: string;
  owner: boolean;
};
export type Home = {
  id: string;
  label: string;
  code: string;
  number: string;
  apartment?: boolean;
  owner: boolean;
  locked?: boolean;
  canAdd?: boolean;
  toggleOnly?: boolean;
  coords?: { x: number; y: number };
  residents: Resident[];
};
export type Request =
  | { action: 'list' }
  | { action: 'lock'; id: string; locked: boolean }
  | { action: 'add'; id: string; target: number }
  | { action: 'remove'; id: string; key: string };
export type Result = { homes?: Home[]; error?: string; pending?: boolean };
export async function request(data: Request): Promise<Result> {
  try {
    if (isEnvBrowser()) return (await import('./demo')).demo(data);
    return await fetchNui<Result>('homes:request', data);
  } catch {
    return { error: 'failed' };
  }
}
