import { loadPublicConfig } from './publicConfig';

void loadPublicConfig()
  .catch(console.error)
  .then(() => import('./main'));
