import { demoUsers, me } from '../../../utils/demoUser';
import type { Business, Request, Result, Review, Thread } from './api';

const staff = { job: 'mechanic', available: true, calls: true, duty: true };
const businesses: Business[] = [
  ['police', 'Los Santos Police', 'Public safety', 'shield-star', '#3979df'],
  ['ambulance', 'Pillbox Medical', 'Healthcare', 'heart-pulse', '#ed5266'],
  ['mechanic', 'Los Santos Customs', 'Automotive', 'bxs:car-mechanic', '#e28a2f'],
  ['taxi', 'Downtown Cab Co.', 'Transport', 'wheel', '#9870eb'],
].map(([job, name, category, icon, color]) => ({
  job,
  name,
  category,
  icon: job === 'mechanic' ? icon : 'solar:' + icon + '-bold',
  color,
  x: 220,
  y: -900,
  rating: 0,
  total: 0,
  workers:
    job === 'taxi' || job === 'mechanic'
      ? []
      : [job === 'police' ? demoUsers.taylor : demoUsers.riya].map(({ name, number }) => ({
          name,
          phone: number,
        })),
}));
const reviews: Record<string, Review[]> = {};
const now = () => Math.floor(Date.now() / 1000);
const tickets: (Thread & { job: string })[] = [
  {
    job: 'mechanic',
    id: 1,
    customer: demoUsers.alex.name,
    description: 'My car broke down near Legion Square.',
    created: now(),
    x: 220,
    y: -900,
    status: 'waiting',
    mine: 0,
    messages: [],
  },
  {
    job: 'ambulance',
    id: 2,
    customer: me.name,
    description: 'Twisted my ankle at the Vespucci skate park, need a check-up.',
    created: now() - 3600,
    handler: demoUsers.riya.name,
    status: 'progress',
    mine: 1,
    messages: [
      {
        author: demoUsers.riya.name,
        body: 'On my way, stay where you are.',
        staff: 1,
        created: now() - 3000,
      },
    ],
  },
  {
    job: 'taxi',
    id: 3,
    customer: me.name,
    description: 'Ride from the airport to Vinewood Hills.',
    created: now() - 86400,
    handler: demoUsers.jay.name,
    status: 'closed',
    mine: 1,
    messages: [],
  },
];
export function demo(d: Request): Result {
  const job = d.job || '';
  const list = (reviews[job] ??= []);
  const ticket = tickets.find((t) => t.id === d.id && t.job === job);
  switch (d.action) {
    case 'list':
      return {
        staff: { ...staff },
        items: Object.fromEntries(
          businesses.map((b) => {
            const r = (reviews[b.job] ??= []);
            return [
              b.job,
              {
                ...b,
                workers:
                  b.job === 'mechanic' && staff.duty && staff.available
                    ? [{ name: me.name }]
                    : b.workers,
                total: r.length,
                rating: r.reduce((sum, v) => sum + v.stars, 0) / (r.length || 1),
              },
            ];
          })
        ),
      };
    case 'preferences':
      if (d.key) staff[d.key] = !!d.value;
      break;
    case 'review':
      reviews[job] = [{ id: 1, author: me.name, stars: d.stars!, body: d.body || '', mine: 1 }];
      break;
    case 'remove':
      reviews[job] = [];
      break;
    case 'reviews':
      return { reviews: [...list] };
    case 'create': {
      const id = Math.max(0, ...tickets.map((t) => t.id)) + 1;
      tickets.unshift({
        job,
        id,
        customer: me.name,
        created: now(),
        description: d.body!,
        status: 'waiting',
        mine: 1,
        messages: [],
        ...(d.location ? { x: 220, y: -900 } : {}),
      });
      return { id };
    }
    case 'mine':
      return { tickets: tickets.filter((t) => t.mine) };
    case 'tickets':
      return { tickets: tickets.filter((t) => t.job === job && (d.team || t.mine)) };
    case 'thread':
      return { ticket: ticket && { ...ticket, messages: [...ticket.messages] } };
    case 'reply':
      if (ticket) {
        ticket.messages.push({
          author: me.name,
          body: d.body!,
          staff: 1 - ticket.mine,
          created: now(),
        });
        if (!ticket.mine) {
          ticket.handler = me.name;
          ticket.status = 'progress';
        }
      }
      break;
    case 'close':
      if (ticket) ticket.status = 'closed';
      break;
  }
  return { ok: true };
}
