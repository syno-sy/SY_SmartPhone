import { demoUsers, me } from '../../../utils/demoUser';
import type { Home, Request, Result } from './api';

const homes: Home[] = [
  {
    id: '1',
    label: 'Vinewood Hills',
    code: 'VWH-18',
    number: '18',
    owner: true,
    locked: true,
    coords: { x: -815, y: 178 },
    residents: [
      { key: '1', name: me.name, avatar: me.avatar, owner: true },
      { key: '2', name: demoUsers.riya.name, avatar: demoUsers.riya.avatar, owner: false },
      { key: '3', name: demoUsers.taylor.name, avatar: demoUsers.taylor.avatar, owner: false },
    ],
  },
  {
    id: '2',
    label: 'Del Perro Heights',
    code: 'DPH-42',
    number: '42',
    owner: false,
    apartment: true,
    coords: { x: -1447, y: -537 },
    residents: [],
  },
  {
    id: '3',
    label: 'Mirror Park',
    code: 'MP-07',
    number: '07',
    owner: false,
    locked: false,
    coords: { x: 1260, y: -582 },
    residents: [
      { key: '2', name: demoUsers.riya.name, avatar: demoUsers.riya.avatar, owner: true },
      { key: '1', name: me.name, avatar: me.avatar, owner: false },
    ],
  },
];
export function demo(d: Request): Result {
  if (d.action !== 'list') {
    const h = homes.find((item) => item.id === d.id);
    if (!h || h.apartment || (!h.owner && d.action !== 'lock')) return { error: 'denied' };
    if (d.action === 'lock') h.locked = d.locked;
    if (d.action === 'add') {
      const key = String(d.target);
      if (h.residents.some((x) => x.key === key)) return { error: 'duplicate' };
      h.residents.push({ key, name: demoUsers.jordan.name + ' #' + key, owner: false });
    }
    if (d.action === 'remove') h.residents = h.residents.filter((r) => r.owner || r.key !== d.key);
  }
  return { homes: structuredClone(homes) };
}
