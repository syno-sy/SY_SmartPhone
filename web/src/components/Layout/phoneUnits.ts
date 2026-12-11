import { useEffect } from 'react';
import { PHONE_LAYOUT_HEIGHT, PHONE_REFERENCE_HEIGHT } from '../../theme/theme';

/** Attribute put on the phone root; all phone length variables are defined there. */
export const PHONE_ROOT_ATTR = 'data-phone-root';

/**
 * Length variables for a phone that is `height` real pixels tall (see theme.ts).
 * Like codem, every length inside the phone is derived from these, so the phone is laid out
 * at its real on-screen size instead of being drawn small and transform-scaled.
 */
export function phoneUnitVars(height: number): Record<string, string> {
  const u = height / PHONE_REFERENCE_HEIGHT;
  const scale = height / PHONE_LAYOUT_HEIGHT;
  return {
    '--u': `${u}px`,
    '--phone-unit': `${u}px`,
    '--lpx': `${scale}px`,
    '--mantine-scale': `${scale}`,
    fontSize: 'var(--mantine-font-size-md)',
  };
}

const STYLE_ID = 'phone-root-mantine-vars';
const SCALED_REF = /var\(--(mantine-scale|phone-unit|u|lpx)\)/;

/**
 * Mantine declares its size variables on :root as `calc(<n>rem * var(--mantine-scale))`.
 * A custom property is resolved where it is declared, so changing --mantine-scale on the phone
 * root would not reach them. Re-declare every size-dependent :root variable on the phone root
 * so it is resolved with the phone's scale. Colour variables are not copied, so dark mode
 * (declared on :root[data-mantine-color-scheme]) keeps working.
 */
function buildScopedVars(): string {
  const decls = new Map<string, string>();
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules)) {
      if (!(rule instanceof CSSStyleRule)) continue;
      const sel = rule.selectorText;
      if (!/(^|,)\s*:root\b/.test(sel) || sel.includes('data-mantine-color-scheme')) continue;
      for (let i = 0; i < rule.style.length; i++) {
        const name = rule.style[i];
        if (name.startsWith('--')) decls.set(name, rule.style.getPropertyValue(name).trim());
      }
    }
  }

  // Keep a variable if it uses a scaled unit directly, or (transitively) another kept variable.
  const keep = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const [name, value] of decls) {
      if (keep.has(name) || name === '--mantine-scale' || name === '--lpx' || name === '--u')
        continue;
      if (name === '--phone-unit') continue;
      const refsKept = Array.from(value.matchAll(/var\((--[\w-]+)/g)).some((m) => keep.has(m[1]));
      if (SCALED_REF.test(value) || refsKept) {
        keep.add(name);
        changed = true;
      }
    }
  }

  const body = Array.from(keep)
    .map((name) => `${name}: ${decls.get(name)};`)
    .join('');
  return `[${PHONE_ROOT_ATTR}]{${body}}`;
}

function injectScopedVars() {
  let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = STYLE_ID;
    document.head.appendChild(el);
  }
  const css = buildScopedVars();
  if (el.textContent !== css) el.textContent = css;
}

/** Keeps Mantine's size variables scoped to the phone root (re-run if Mantine's theme CSS changes). */
export function usePhoneMantineScale() {
  useEffect(() => {
    injectScopedVars();
    const themeStyle = document.querySelector('style[data-mantine-styles]');
    if (!themeStyle) return;
    const observer = new MutationObserver(injectScopedVars);
    observer.observe(themeStyle, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, []);
}
