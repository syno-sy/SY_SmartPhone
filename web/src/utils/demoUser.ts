// The browser preview's people. Every app's demo data takes its names, numbers and photos from here,
// so the same person looks the same everywhere. Faces are Mantine's demo avatars.
const face = (n: number) =>
  `https://raw.githubusercontent.com/mantinedev/mantine/master/.demo/avatars/avatar-${n}.png`;

export type DemoUser = {
  firstname: string;
  lastname: string;
  /** "Firstname Lastname". */
  name: string;
  /** Handle for the social apps (Chirp, Framez, Huddle). */
  username: string;
  /** Digits only, as the server stores numbers. */
  number: string;
  avatar: string;
  email?: string;
  dob: string;
  gender: 'male' | 'female';
  nationality: string;
  height: number;
  job: string;
};

const user = (
  firstname: string,
  lastname: string,
  details: Omit<DemoUser, 'firstname' | 'lastname' | 'name'>
): DemoUser => ({ firstname, lastname, name: `${firstname} ${lastname}`, ...details });

/** The player. avatar-9 is also Config.DefaultProfilePhoto. */
export const me = user('SYNO', 'Kim', {
  username: 'syno',
  number: '5551234',
  avatar: face(9),
  dob: '1999-06-17',
  gender: 'male',
  nationality: 'Indian',
  height: 182,
  job: 'Los Santos Customs',
  email: 'syno@sy.in',
});

export const demoUsers = {
  alex: user('Alex', 'Morgan', {
    username: 'alex.morgan',
    number: '5550101',
    avatar: face(3),
    dob: '1995-02-08',
    gender: 'male',
    nationality: 'American',
    height: 180,
    job: 'Los Santos Customs',
  }),
  riya: user('Riya', 'Patel', {
    username: 'riya',
    number: '5550001',
    avatar: face(4),
    dob: '1998-11-23',
    gender: 'female',
    nationality: 'Indian',
    height: 165,
    job: 'Pillbox Medical',
  }),
  taylor: user('Taylor', 'Reed', {
    username: 'taylor',
    number: '5550133',
    avatar: face(5),
    dob: '1996-04-30',
    gender: 'female',
    nationality: 'British',
    height: 170,
    job: 'Weazel News',
  }),
  mike: user('Mike', 'Ross', {
    username: 'mike',
    number: '5553141',
    avatar: face(1),
    dob: '1990-09-14',
    gender: 'male',
    nationality: 'American',
    height: 185,
    job: 'LSPD',
  }),
  jay: user('Jay', 'Cruz', {
    username: 'jaycruz',
    number: '5550177',
    avatar: face(2),
    dob: '2000-01-05',
    gender: 'male',
    nationality: 'Mexican',
    height: 176,
    job: 'Bean Machine',
  }),
  jordan: user('Jordan', 'Lee', {
    username: 'jordan',
    number: '5550999',
    avatar: face(10),
    dob: '1997-07-19',
    gender: 'male',
    nationality: 'Korean',
    height: 178,
    job: 'Los Santos Customs',
  }),
  maya: user('Maya', 'Lopez', {
    username: 'maya',
    number: '5550212',
    avatar: face(6),
    dob: '1999-03-12',
    gender: 'female',
    nationality: 'Spanish',
    height: 163,
    job: 'Burger Shot',
  }),
  zoe: user('Zoe', 'Chen', {
    username: 'zoe',
    number: '5550245',
    avatar: face(7),
    dob: '2001-08-02',
    gender: 'female',
    nationality: 'Chinese',
    height: 160,
    job: 'Vanilla Unicorn',
  }),
  ivy: user('Ivy', 'Hart', {
    username: 'ivy',
    number: '5550288',
    avatar: face(8),
    dob: '1998-12-25',
    gender: 'female',
    nationality: 'Irish',
    height: 168,
    job: 'Weazel News',
  }),
} satisfies Record<string, DemoUser>;
