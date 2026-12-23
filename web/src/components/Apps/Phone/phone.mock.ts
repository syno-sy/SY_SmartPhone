import { demoUsers } from '../../../utils/demoUser';
import type { PhoneContact } from './phone.types';

const contact = (key: keyof typeof demoUsers): PhoneContact => {
  const { name, number, avatar } = demoUsers[key];
  return { name, number, avatar };
};

export const mockContacts: PhoneContact[] = [
  ...(['alex', 'taylor', 'riya'] as const).map((key) => ({ ...contact(key), favorite: true })),
  ...(['jordan', 'mike', 'jay', 'maya', 'zoe', 'ivy'] as const).map(contact),
];
