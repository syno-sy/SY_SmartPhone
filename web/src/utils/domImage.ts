// Draws a live DOM element into an image: copy computed styles onto a clone, put it in an
// SVG <foreignObject>, and paint that onto a canvas (what codem's screenshot does).

const dataUrls = new Map<string, Promise<string>>();

function toDataUrl(url: string): Promise<string> {
  if (url.startsWith('data:')) return Promise.resolve(url);
  let pending = dataUrls.get(url);
  if (!pending) {
    pending = fetch(url)
      .then((response) => response.blob())
      .then(
        (blob) =>
          new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => resolve('');
            reader.readAsDataURL(blob);
          })
      )
      .catch(() => '');
    dataUrls.set(url, pending);
  }
  return pending;
}

const URL_PATTERN = /url\((['"]?)([^'")]+)\1\)/g;

/** Every url(...) in a CSS value, swapped for a data URL so the SVG image can load it. */
async function inlineUrls(value: string, base = document.baseURI) {
  const urls = [...value.matchAll(URL_PATTERN)].map((match) => match[2]);
  for (const url of urls) {
    const data = await toDataUrl(new URL(url, base).href);
    value = value.split(url).join(data);
  }
  return value;
}

function copyStyle(from: CSSStyleDeclaration, to: CSSStyleDeclaration) {
  for (let i = 0; i < from.length; i++) {
    const name = from[i];
    to.setProperty(name, from.getPropertyValue(name), from.getPropertyPriority(name));
  }
}

type Job = { pseudo: string[]; work: Promise<unknown>[]; fonts: Set<string>; next: number };

function cloneStyled(node: Node, job: Job, exclude: (el: Element) => boolean): Node | null {
  if (node.nodeType === Node.TEXT_NODE) return node.cloneNode();
  if (!(node instanceof Element) || exclude(node)) return null;

  const style = getComputedStyle(node);
  if (style.display === 'none') return null;
  const clone = node.cloneNode(false) as HTMLElement;
  copyStyle(style, clone.style);
  job.fonts.add(style.fontFamily);

  for (const pseudo of ['::before', '::after']) {
    const ps = getComputedStyle(node, pseudo);
    if (ps.content === 'none' || ps.content === '') continue;
    const name = `ss${job.next++}`;
    clone.classList.add(name);
    const rules: string[] = [];
    for (let i = 0; i < ps.length; i++) rules.push(`${ps[i]}:${ps.getPropertyValue(ps[i])}`);
    job.pseudo.push(`.${name}${pseudo}{${rules.join(';')}}`);
  }

  const background = clone.style.backgroundImage;
  if (background.includes('url(')) {
    job.work.push(inlineUrls(background).then((value) => (clone.style.backgroundImage = value)));
  }
  if (node instanceof HTMLImageElement && node.currentSrc) {
    job.work.push(
      toDataUrl(node.currentSrc).then((data) => {
        (clone as HTMLImageElement).srcset = '';
        (clone as HTMLImageElement).src = data;
      })
    );
  }
  if (node instanceof HTMLCanvasElement) {
    const image = document.createElement('img');
    copyStyle(style, image.style);
    try {
      image.src = node.toDataURL();
    } catch {
      return null;
    }
    return image;
  }
  if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement) {
    clone.setAttribute('value', node.value);
  }

  for (const child of node.childNodes) {
    const copy = cloneStyled(child, job, exclude);
    if (copy) clone.appendChild(copy);
  }

  // Keep what is scrolled into view: the clone shows each scroller from its top.
  if ((node.scrollTop || node.scrollLeft) && clone.firstElementChild instanceof HTMLElement) {
    const first = clone.firstElementChild.style;
    first.marginTop = `calc(${first.marginTop || '0px'} - ${node.scrollTop}px)`;
    first.marginLeft = `calc(${first.marginLeft || '0px'} - ${node.scrollLeft}px)`;
  }
  return clone;
}

/** The @font-face rules of the fonts in use, with their files inlined. */
async function fontFaces(families: Set<string>) {
  const used = [...families].join(',').toLowerCase();
  const rules: Promise<string>[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let list: CSSRuleList;
    try {
      list = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(list)) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const family = rule.style.getPropertyValue('font-family').replace(/["']/g, '').trim();
      if (used.includes(family.toLowerCase())) {
        rules.push(inlineUrls(rule.cssText, sheet.href ?? document.baseURI));
      }
    }
  }
  return (await Promise.all(rules)).join('\n');
}

/** A WebP of the element as it looks now. Elements matching exclude are left out. */
export async function elementToBlob(
  element: HTMLElement,
  exclude: (el: Element) => boolean,
  pixelRatio = 2
): Promise<Blob | null> {
  await document.fonts?.ready;
  const width = element.offsetWidth;
  const height = element.offsetHeight;
  const job: Job = { pseudo: [], work: [], fonts: new Set(), next: 0 };
  const root = cloneStyled(element, job, exclude) as HTMLElement | null;
  if (!root) return null;
  Object.assign(root.style, { transform: 'none', margin: '0', inset: '0', top: '0', left: '0' });

  const [fonts] = await Promise.all([fontFaces(job.fonts), ...job.work]);
  const css = document.createElement('style');
  css.textContent = `${fonts}\n${job.pseudo.join('\n')}`;
  root.insertBefore(css, root.firstChild);
  root.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(root)}` +
    `</foreignObject></svg>`;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.95));
}
