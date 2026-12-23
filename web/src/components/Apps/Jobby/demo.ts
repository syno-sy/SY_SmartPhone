import { demoUsers, me } from '../../../utils/demoUser';
import type { Portal, Request } from './api';

const now = () => Math.floor(Date.now() / 1000);
const office: Portal = {
  job: 'mechanic',
  label: 'Los Santos Customs',
  name: me.name,
  role: 'Director',
  grade: 4,
  maxGrade: 4,
  salary: 1250,
  duty: true,
  boss: true,
  quit: true,
  recruit: true,
  manage: true,
  bank: 8500,
  balance: 28400,
  team: [
    { id: 1, name: me.name, role: 'Director', grade: 4, duty: true, boss: true, self: true },
    {
      id: 2,
      name: demoUsers.taylor.name,
      role: 'Supervisor',
      grade: 3,
      duty: true,
      phone: demoUsers.taylor.number,
    },
    {
      id: 3,
      name: demoUsers.riya.name,
      role: 'Technician',
      grade: 2,
      duty: false,
      phone: demoUsers.riya.number,
    },
    { name: demoUsers.jay.name, role: 'Apprentice', grade: 0 },
  ],
  notices: [
    {
      id: 1,
      author: me.name,
      title: 'Weekend workshop',
      body: 'Meet at the garage before the first shift. Bring your tool kits.',
      created: now() - 3600,
    },
  ],
  activity: [{ actor: me.name, amount: 1500, kind: 'deposit', created: now() - 7200 }],
};
let left = false;
export function demo(d: Request) {
  const a = d.action;
  if (a === 'view') return left ? { unemployed: true as const } : structuredClone(office);
  const person = office.team.find((m) => m.id === d.target);
  if (a === 'quit') left = true;
  if (a === 'post')
    office.notices.unshift({
      id: Date.now(),
      author: office.name,
      title: d.title!,
      body: d.body!,
      created: now(),
    });
  if (a === 'delete') office.notices = office.notices.filter((n) => n.id !== d.id);
  if (a === 'hire') {
    if (person || !d.target) return { ok: false };
    office.team.push({
      id: d.target,
      name: demoUsers.jordan.name,
      role: 'Apprentice',
      grade: 0,
      duty: true,
    });
  }
  if (a === 'fire') office.team = office.team.filter((m) => m !== person);
  if (person && (a === 'promote' || a === 'demote')) {
    person.grade += a === 'promote' ? 1 : -1;
    person.role = ['Apprentice', 'Mechanic', 'Technician', 'Supervisor'][person.grade];
  }
  if (a === 'deposit' || a === 'withdraw') {
    const delta = a === 'deposit' ? d.amount! : -d.amount!;
    if (office.bank! < delta || office.balance! + delta < 0) return { ok: false };
    office.bank = office.bank! - delta;
    office.balance = office.balance! + delta;
    office.activity!.unshift({ actor: office.name, kind: a, amount: delta, created: now() });
  }
  return { ok: true };
}
