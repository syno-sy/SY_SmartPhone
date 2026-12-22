import React from 'react';
import ReactDOM from 'react-dom/client';

import '../font/RobotoFonts/Roboto.css';
// Layered, so the phone's own styles always win over Mantine's, whatever order the build
// puts the CSS in (unlayered rules beat layered ones). Without it the game build lost to
// Mantine: drawers sized to the game window and padded rows lost their padding.
import '@mantine/core/styles.layer.css';
import './index.css';
import './utils/smoothWheel';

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

const root = document.getElementById('root')!;
if (isEnvBrowser()) root.classList.add('dev-stage');

ReactDOM.createRoot(root).render(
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
