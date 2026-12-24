// App Store preview images: opens each store app in the dev phone (`pnpm dev`) with headless
// Chrome or Edge, saves three screenshots and a hero banner to img/app_details/<app>/.
//
//   pnpm store-shots                      every enabled app in config/AppStore.json
//   pnpm store-shots chirp sparkd         only these apps
//   pnpm store-shots --url http://localhost:4444 --theme light --chrome "C:/path/chrome.exe"
//
// The App Store shows 1.webp, 2.webp, 3.webp on the app's page and hero.webp in the
// banner and page header; a missing file is simply left out.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at < 0 ? fallback : args.splice(at, 2)[1];
};
const url = option('url', 'http://localhost:4444');
const theme = option('theme', 'dark');
const chrome =
  option('chrome') ??
  [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find(existsSync);
if (!chrome) throw new Error('No Chrome or Edge found: pass --chrome <path>.');

const catalog = JSON.parse(readFileSync(path.join(web, '../config/AppStore.json'), 'utf8'));
const en = JSON.parse(readFileSync(path.join(web, '../locales/en.json'), 'utf8'));
const apps = args.length ? args : catalog.filter((a) => a.enable).map((a) => a.name);

const PHONE = `document.querySelector('[class*="phoneContainer"]')`;

// Per-app steps, run in the page (browser demo data only). `before` runs before the app
// opens, `after` once it is open; `shots` set up screenshots 2 and 3. Without `shots`, the
// app's next tabs are used, or its page scrolled; an app where neither changes anything keeps
// one screenshot. `tap(text)` clicks the visible button whose text or label matches.
const STEPS = {
  chirp: {
    before: `(await __mod('/src/components/Apps/Chirp/demo.ts')).demo('signIn', { handle: 'riya', password: 'password1' })`,
  },
  sparkd: {
    before: `(await __mod('/src/components/Apps/Sparkd/demo.ts')).demo('save', {
    name: 'Alex', age: 27, job: 'Photographer', gender: 'male', interest: 'female',
    photos: [{ src: './img/backgrounds/sy_aurora.webp' }, { src: './img/backgrounds/sy_midnight.webp' }],
  })`,
  },
  huddle: {
    before: `(await __mod('/src/components/Apps/Huddle/demo.ts')).demo('signIn', { username: 'syno', password: 'password1' })`,
    shots: [
      `tap(/general/)`,
      `tap(${JSON.stringify(en['common.back'])}); await sleep(600); tap('Bean Machine')`,
    ],
  },
  shade: {
    before: `(await __mod('/src/components/Apps/Shade/demo.ts')).demo('register', { handle: 'ghost.rider' })`,
    shots: [`tap(/Night Shift/)`, `tap(${JSON.stringify(en['shade.settings.title'])})`],
  },
  framez: {
    after: `tap(/^@syno$/); await sleep(200); tap(${JSON.stringify(en['framez.login'])})`,
  },
  events: {
    shots: [
      `tap(/car meet/i)`,
      `tap(${JSON.stringify(en['common.back'])}); await sleep(600); tap(${JSON.stringify(en['events.create'])})`,
    ],
  },
  pairs: {
    shots: [
      `tap('?', 0); await sleep(250); tap('?', 4)`,
      `for (const n of [1, 5, 2, 7]) { tap('?', n); await sleep(250); }`,
    ],
  },
};
// Page helpers the steps use.
const HELPERS = `const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const tap = (text, nth = 0) => {
    const match = (el) => { const s = (el.getAttribute('aria-label') || el.textContent || '').trim();
      return text instanceof RegExp ? text.test(s) : s === text; };
    const found = [...${PHONE}.querySelectorAll('button, [role="button"]')].filter((el) => el.offsetParent && match(el));
    found[nth]?.click();
    return !!found[nth];
  };`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A minimal Chrome DevTools Protocol client over Node's built-in WebSocket. */
async function connect(wsUrl) {
  const socket = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let next = 0;
  const pending = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    const call = pending.get(message.id);
    if (!call) return;
    pending.delete(message.id);
    if (message.error) call.reject(new Error(message.error.message));
    else call.resolve(message.result);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++next;
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? expression);
    return result.value;
  };
  return { send, evaluate, close: () => socket.close() };
}

async function waitFor(page, expression, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await page.evaluate(expression).catch(() => false)) return;
    await sleep(150);
  }
  throw new Error(`Timed out waiting for ${expression}`);
}

const rect = (page) =>
  page.evaluate(`(() => { const r = ${PHONE}.getBoundingClientRect();
    return { x: r.left, y: r.top, width: r.width, height: r.height }; })()`);

async function shot(page, clip, file, scale = 2) {
  const { data } = await page.send('Page.captureScreenshot', {
    format: 'webp',
    quality: 82,
    clip: { ...clip, scale },
  });
  writeFileSync(file, Buffer.from(data, 'base64'));
  return data;
}

/** Loads the phone fresh, unlocked on the home screen, with every store app installed. */
async function home(page) {
  await page.send('Page.navigate', { url });
  await waitFor(page, `!!${PHONE}`);
  // After a hot reload Vite serves modules as file.ts?t=..., so a bare import would load a
  // second copy of a store: import the copy the page loaded, or the one the app's api.ts names.
  await page.evaluate(`window.__mod = async (p) => {
    const loaded = performance.getEntriesByType('resource').map((e) => e.name);
    const hit = loaded.find((n) => new URL(n).pathname === p);
    if (hit) return import(hit);
    const api = p.slice(0, p.lastIndexOf('/') + 1) + 'api.ts';
    const text = await fetch(loaded.find((n) => new URL(n).pathname === api) ?? api).then((r) => r.text()).catch(() => '');
    const at = text.indexOf(p + '?t=');
    return import(at < 0 ? p : text.slice(at).split(/['"]/)[0]);
  }`);
  await page.evaluate(`(async () => {
    const { updatePhoneUiConfig } = await __mod('/src/stores/phoneUiConfig.ts');
    updatePhoneUiConfig({ storeApps: ${JSON.stringify(apps)}, islandZoo: false });
    const button = [...document.querySelectorAll('button')].find((b) => /Theme/.test(b.textContent));
    if (button && !new RegExp(${JSON.stringify(theme)}, 'i').test(button.textContent)) button.click();
    // Only the screen: no frame, plate or side buttons in its corners. The store rounds them.
    const style = document.createElement('style');
    style.textContent = '[class*="phoneContainer"], [class*="appScreen"] { border-radius: 0 !important; }' +
      '[class*="phoneFrame"], [class*="devicePlate"], [class*="phoneContainer"] ~ button,' +
      '[class*="phoneContainer"] ~ * { visibility: hidden !important; }';
    document.head.append(style);
  })()`);
  await sleep(600);
  // The lock screen's home bar unlocks a phone without a passcode.
  const label = JSON.stringify(en['lockScreen.pressHomeToOpen']);
  await waitFor(page, `!!document.querySelector('[aria-label=' + JSON.stringify(${label}) + ']')`);
  await page.evaluate(
    `document.querySelector('[aria-label=' + JSON.stringify(${label}) + ']').click()`
  );
  await waitFor(page, `!document.querySelector('[aria-label=' + JSON.stringify(${label}) + ']')`);
  await sleep(900);
}

/** The phone's own tabs (AppTemplate dock), if the open app has them. */
const TABS = `[...${PHONE}.querySelectorAll('[role="tab"]')].filter((t) => t.offsetParent)`;

async function capture(page, id, dir) {
  await home(page);
  const steps = STEPS[id] ?? {};
  const run = (code) => page.evaluate(`(async () => { ${HELPERS} ${code}; })()`);
  const open = (app) =>
    page.evaluate(
      `window.dispatchEvent(new CustomEvent('syphone:open-app', { detail: { appId: ${JSON.stringify(app)} } }))`
    );
  if (steps.before) await run(steps.before);
  await open(id);
  await sleep(1800);
  if (steps.after) {
    await run(steps.after);
    await sleep(1500);
  }
  const clip = await rect(page);
  const images = [await shot(page, clip, path.join(dir, '1.webp'))];
  const tabs = await page.evaluate(`${TABS}.length`);
  for (const n of [2, 3]) {
    const file = path.join(dir, `${n}.webp`);
    // The app's own step, else the next tab, else further down the first tab.
    const changed = steps.shots
      ? (await run(steps.shots[n - 2]), true)
      : tabs >= n
        ? await page.evaluate(`(${TABS}[${n - 1}].click(), true)`)
        : await page.evaluate(`(async () => {
            if (${tabs} > 1 && ${n} === ${tabs} + 1) {
              ${TABS}[0].click();
              await new Promise((r) => setTimeout(r, 800));
            }
            const views = [...${PHONE}.querySelectorAll('.mantine-ScrollArea-viewport')]
              .filter((v) => v.offsetParent && v.scrollHeight > v.clientHeight + 40);
            const view = views.sort((a, b) => b.clientHeight - a.clientHeight)[0];
            if (!view) return false;
            view.scrollTop += view.clientHeight * 0.7;
            return true;
          })()`);
    if (!changed) {
      // Nothing new to show: drop an old file so the store doesn't show a stale screen.
      rmSync(file, { force: true });
      continue;
    }
    await sleep(1200);
    images.push(await shot(page, clip, file));
  }
  return images;
}

/** A 3:2 banner (the store crops it to its slots): two screenshots on the app icon's colour. */
async function hero(page, id, images, file) {
  const iconUrl = await page.evaluate(`(async () => {
    const { appIcon } = await __mod('/src/components/Apps/registry.ts');
    return new URL(appIcon(${JSON.stringify(id)}), location.href).href;
  })()`);
  const W = 1200;
  const H = 800;
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: W,
    height: H,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await page.evaluate(`(async () => {
    const icon = new Image();
    icon.crossOrigin = 'anonymous';
    icon.src = ${JSON.stringify(iconUrl)};
    await icon.decode().catch(() => {});
    // The icon's average colour sets the background.
    const c = document.createElement('canvas');
    c.width = c.height = 8;
    const g = c.getContext('2d');
    let rgb = [40, 60, 110];
    try {
      g.drawImage(icon, 0, 0, 8, 8);
      const d = g.getImageData(0, 0, 8, 8).data;
      rgb = [0, 1, 2].map((k) => { let s = 0; for (let i = k; i < d.length; i += 4) s += d[i]; return Math.round(s / 64); });
    } catch {}
    const [r, gr, b] = rgb;
    document.open();
    document.write(\`<style>
      body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden;
        background: radial-gradient(circle at 50% 35%, rgb(\${r} \${gr} \${b}), transparent 65%),
          linear-gradient(135deg, rgb(\${r * 0.45} \${gr * 0.45} \${b * 0.45}), #07080c); }
      .phone { position: absolute; width: 330px; border-radius: 38px; box-shadow: 0 30px 60px #0009, 0 0 0 1px #fff2; }
      .a { left: 290px; top: 150px; transform: rotate(-9deg); }
      .b { left: 580px; top: 90px; transform: rotate(7deg); }
    </style>
    <img class="phone a" src="data:image/webp;base64,${images[1] ?? images[0]}">
    <img class="phone b" src="data:image/webp;base64,${images[0]}">
\`);
    document.close();
    await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
  })()`);
  await shot(page, { x: 0, y: 0, width: W, height: H }, file, 1);
}

const profile = mkdtempSync(path.join(tmpdir(), 'store-shots-'));
const browser = spawn(chrome, [
  '--headless=new',
  '--remote-debugging-port=0',
  `--user-data-dir=${profile}`,
  '--hide-scrollbars',
  '--mute-audio',
  '--no-first-run',
  'about:blank',
]);
try {
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
  const port = readFileSync(portFile, 'utf8').split('\n')[0];
  const target = await (
    await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })
  ).json();
  const page = await connect(target.webSocketDebuggerUrl);
  await page.send('Page.enable');
  await page.send('Runtime.enable');
  for (const id of apps) {
    const dir = path.join(web, 'img/app_details', id);
    mkdirSync(dir, { recursive: true });
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 1000,
      height: 935,
      deviceScaleFactor: 2,
      mobile: false,
    });
    try {
      const images = await capture(page, id, dir);
      await hero(page, id, images, path.join(dir, 'hero.webp'));
      console.log(`${id}: ${images.length} screenshots, hero.webp`);
    } catch (error) {
      console.error(`${id}: ${error.message}`);
      process.exitCode = 1;
    }
  }
  page.close();
} finally {
  browser.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
