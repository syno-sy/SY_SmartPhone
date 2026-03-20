import React from 'react';
import ReactDOM from 'react-dom/client';
// import '../font/QuicksandFonts/Quicksand.css';
import '../font/RobotoFonts/Roboto.css';
import '@mantine/core/styles.css';
import '@mantine/carousel/styles.css';
import './index.css';

import { MantineProvider } from '@mantine/core';
import App from './App';
import LocaleProvider from './providers/LocaleProvider';
import { VisibilityProvider } from './providers/VisibilityProvider';
import { theme } from './theme/theme';
import { debugData } from './utils/debugData';
import { isEnvBrowser } from './utils/misc';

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
        <MantineProvider defaultColorScheme="light" theme={{ ...theme }}>
          <App></App>
        </MantineProvider>
      </LocaleProvider>
    </VisibilityProvider>
  </React.StrictMode>
);
