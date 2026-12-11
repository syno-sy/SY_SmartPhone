import React from 'react';
import ReactDOM from 'react-dom/client';

import '../font/RobotoFonts/Roboto.css';
import '@mantine/core/styles.css';
import './index.css';

import { addCollection, type IconifyJSON } from '@iconify/react';
import { MantineProvider, v8CssVariablesResolver } from '@mantine/core';
import App from './App';
import icons from './icons.json';
import LocaleProvider from './providers/LocaleProvider';
import { VisibilityProvider } from './providers/VisibilityProvider';
import { theme } from './theme/theme';
import { debugData } from './utils/debugData';
import { isEnvBrowser } from './utils/misc';

// Icons ship with the UI (scripts/icons.mjs), so the phone never fetches them from the internet.
(icons as unknown as IconifyJSON[]).forEach((set) => addCollection(set));

debugData([
  {
    action: 'setVisible',
    data: 'show-ui',
  },
]);

if (isEnvBrowser()) {
  const root = document.getElementById('root');
  root!.style.backgroundColor = 'black';
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <VisibilityProvider>
      <LocaleProvider>
        <MantineProvider
          cssVariablesResolver={v8CssVariablesResolver}
          defaultColorScheme="light"
          theme={{ ...theme }}
        >
          <App></App>
        </MantineProvider>
      </LocaleProvider>
    </VisibilityProvider>
  </React.StrictMode>
);
