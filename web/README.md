```ts
// theme toggle

import { setStatusBarStyle } from '../stores/statusBar';

// if isDarkTheme = true => icons should be white => status bar style "light"
setStatusBarStyle(isDarkTheme ? 'light' : 'dark');

```