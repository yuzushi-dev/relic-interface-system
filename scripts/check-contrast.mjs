#!/usr/bin/env node
// Measures the token pairs listed below, in all skin x theme x brand
// combinations, and checks that tokens/ris.tokens.json matches the CSS.
//   node scripts/check-contrast.mjs [--json]
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rules = ['ris-tokens', 'ris-skin-cyber'].flatMap((f) =>
  [...readFileSync(join(root, `css/${f}.css`), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^@import[^\n]*$/gm, '')
    .matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [m[1], m[2]]));

function specificity(selector, attrs) {
  const s = selector.trim();
  if (!/^:root(\[[^\]]+\]|:not\(\[[^\]]+\]\))*$/.test(s)) return -1;
  let n = 0;
  for (const [, neg, k, v] of s.matchAll(/(:not\()?\[data-(\w+)="(\w+)"\]/g)) {
    n++;
    if ((attrs[k] === v) === Boolean(neg)) return -1;
  }
  return n;
}
function resolve(attrs) {
  const d = new Map();
  for (const [selectors, body] of rules) {
    const sp = Math.max(...selectors.split(',').map((s) => specificity(s, attrs)));
    if (sp < 0) continue;
    for (const [, k, v] of body.matchAll(/(--ris-[\w-]+):\s*([^;]+)/g)) {
      if (!d.has(k) || sp >= d.get(k)[0]) d.set(k, [sp, v.trim()]);
    }
  }
  return (name) => {
    let v = d.get(`--ris-${name}`)?.[1];
    while (v?.startsWith('var(')) v = d.get(v.slice(4, -1).split(',')[0].trim())?.[1];
    const mix = v?.match(/^color-mix\(in srgb, var\(--ris-([\w-]+)\) ([\d.]+)%, var\(--ris-([\w-]+)\)\)$/);
    if (mix) {
      const a = resolve(attrs)(mix[1]), b = resolve(attrs)(mix[3]), weight = Number(mix[2]) / 100;
      return '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * weight + parseInt(b.slice(i, i + 2), 16) * (1 - weight)).toString(16).padStart(2, '0')).join('');
    }
    if (/^rgba\(/.test(v ?? '')) return v;
    if (!/^#[0-9a-f]{6}$/i.test(v ?? '')) throw new Error(`--ris-${name}: cannot resolve "${v}"`);
    return v;
  };
}
const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
  .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// a translucent tint flattened onto an opaque surface
const over = (tint, bg) => {
  const [r, g, b, a] = tint.match(/[\d.]+/g).map(Number);
  return '#' + [r, g, b].map((c, i) => Math.round(c * a + parseInt(bg.slice(1 + i * 2, 3 + i * 2), 16) * (1 - a)).toString(16).padStart(2, '0')).join('');
};
const SURFACES = ['bg', 'surface-1', 'surface-2', 'surface-3', 'surface-4'];
const TEXT = ['fg1', 'fg2', 'fg3', 'accent', 'accent-2', 'yellow', 'cyan', 'red', 'green', 'violet', 'magenta', 'orange'];
const HUES = ['accent', 'accent-2', 'yellow', 'cyan', 'red', 'green', 'violet', 'magenta', 'orange'];
const worst = {}; const failures = []; let pairs = 0;
function check(group, min, fg, bg, where, get, tint) {
  const r = ratio(get(fg), tint ? over(get(tint), get(bg)) : get(bg)); pairs++;
  if (tint) bg = `${tint} over ${bg}`;
  if (!worst[group] || r < worst[group].ratio) worst[group] = { ratio: +r.toFixed(2), min, pair: `${fg} on ${bg}`, where };
  if (r < min) failures.push(`${where}: ${fg} on ${bg} = ${r.toFixed(2)} (min ${min})`);
}
for (const skin of ['none', 'cyber']) for (const theme of ['dark', 'light'])
  for (const brand of ['relic', 'biohub', 'omnikon', 'neutral', 'sealed', 'field', 'archive']) {
    const get = resolve({ skin, theme, brand }); const where = `${skin}/${theme}/${brand}`;
    for (const fg of TEXT) for (const bg of SURFACES) check(`text ${theme}`, 4.5, fg, bg, where, get);
    for (const bg of SURFACES) check('stream text', 4.5, 'stream-runtime', bg, where, get);
    if (skin === 'cyber' && theme === 'light') {
      const fixed = name => ({ 'cyber-ink': '#165868', 'cyber-ink-alt': '#216270' }[name] ?? get(name));
      for (const fg of ['cyber-ink', 'cyber-ink-alt']) for (const bg of SURFACES) check('cyber fixed ink', 4.5, fg, bg, where, fixed);
    }
    for (const fg of ['fg1', 'fg2', 'fg3']) check(`text in wells`, 4.5, fg, 'void', where, get);
    for (const hue of HUES) for (const bg of ['bg', 'surface-1', 'surface-2']) check('text on tints', 4.5, hue, bg, where, get, `${hue}-glow`);
    // Raised popups (surface-4): labels drop their tint there, the danger item keeps ink on it
    check('text on tints', 4.5, 'fg1', 'surface-4', where, get, 'red-glow');
    for (const fill of ['accent-fill', 'red-fill']) check('text on fills', 4.5, 'on-accent', fill, where, get);
    for (const bg of ['void', ...SURFACES]) check('control edges', 3, 'control-line', bg, where, get);
    for (const bg of SURFACES) check('focus ring', 3, 'focus-ring', bg, where, get);
  }

const tokens = JSON.parse(readFileSync(join(root, 'tokens/ris.tokens.json'), 'utf8')).color;
const dark = resolve({ skin: 'none', theme: 'dark', brand: 'relic' }), light = resolve({ skin: 'none', theme: 'light', brand: 'relic' });
const same = (label, token, css) => {
  for (const [value, get, t] of [[token?.$value, dark, 'dark'], [token?.$extensions?.['ris.light'] ?? token?.$value, light, 'light']])
    if (value?.toLowerCase() !== get(css).toLowerCase()) failures.push(`tokens.json ${label} (${t}): ${value} but CSS has ${get(css)}`);
};
for (const [k, v] of Object.entries(tokens.surface)) if (k[0] !== '$') same(`surface.${k}`, v, k.replace(/surface(\d)/, 'surface-$1'));
for (const k of ['yellow', 'cyan', 'red', 'green', 'violet', 'magenta', 'orange']) { same(`accent.${k}`, tokens.accent[k], k); same(`accent-fill.${k}`, tokens['accent-fill'][k], `${k}-fill`); }
for (const [k, v] of Object.entries(tokens.fg)) if (k[0] !== '$') same(`fg.${k}`, v, k === 'invert' ? 'fg-invert' : k);
same('line.control', tokens.line.control, 'control-line');

if (process.argv.includes('--json')) console.log(JSON.stringify(worst, null, 2));
else for (const [g, w] of Object.entries(worst)) console.log(`${g.padEnd(14)} worst ${w.ratio}:1 (min ${w.min})  ${w.pair}, ${w.where}`);
failures.forEach((f) => console.error(`FAIL ${f}`));
if (!failures.length && !process.argv.includes('--json')) console.log(`${pairs} pairs ok`);
process.exit(failures.length ? 1 : 0);
