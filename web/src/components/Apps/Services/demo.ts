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
      : [{ name: job === 'police' ? 'Taylor Reed' : 'Riya Patel', phone: '5550001' }],
}));
const reviews: Record<string, Review[]> = {};
const now = () => Math.floor(Date.now() / 1000);
const tickets: (Thread & { job: string })[] = [
  {
    job: 'mechanic',
    id: 1,
    customer: 'Alex Morgan',
    description: 'My car broke down near Legion Square.',
    created: now(),
    x: 220,
    y: -900,
    status: 'waiting',
    mine: 0,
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
                  b.job === 'mechanic' && staff.duty && staff.available ? [{ name: 'Sam Kim' }] : b.workers,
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
      reviews[job] = [{ id: 1, author: 'Sam Kim', stars: d.stars!, body: d.body || '', mine: 1 }];
      break;
    case 'remove':
      reviews[job] = [];
      break;
    case 'reviews':
      return { reviews: [...list] };
    case 'create': {
      const id = tickets.length + 1;
      tickets.unshift({
        job,
        id,
        customer: 'Sam Kim',
        created: now(),
        description: d.body!,
        status: 'waiting',
        mine: 1,
        messages: [],
        ...(d.location ? { x: 220, y: -900 } : {}),
      });
      return { id };
    }
    case 'tickets':
      return { tickets: tickets.filter((t) => t.job === job && (d.team || t.mine)) };
    case 'thread':
      return { ticket: ticket && { ...ticket, messages: [...ticket.messages] } };
    case 'reply':
      if (ticket) {
        ticket.messages.push({
          author: 'Sam Kim',
          body: d.body!,
          staff: 1 - ticket.mine,
          created: now(),
        });
        if (!ticket.mine) {
          ticket.handler = 'Sam Kim';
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
