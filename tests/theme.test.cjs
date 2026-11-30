'use strict';
/* The Hairline theme and the style scoping.
   - The tones are the values src/styles.css carried before the move to React
     (Obsidian's variables first, Fortnight's fallbacks after), in both modes.
   - Every text-on-paper pair the board draws meets WCAG AA (4.5:1) on the
     fallback colours, light and dark; the paper on the accent too (Finish).
   - Fitted to Obsidian: no reset, no cascade layers, tokens on the board's
     box, none of Chakra's page styles.
   - The scoping plugin puts every emotion rule under .fortnight.fortnight
     and leaves the root, the page and keyframe steps alone. */
const assert = require('node:assert');
const { load } = require('./_react-env.cjs');
const { TONES, FALLBACK, accentTones, config, system } = load('src/ui/theme.js');
const { scopeRules } = require('../src/ui/scope');

const rgb = h => [0, 2, 4].map(i => parseInt(h.slice(1).slice(i, i + 2), 16));
const lin = c => { const x = c / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
const lum = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const ratio = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/* The values from the stylesheet before the move. */
assert.deepStrictEqual(
  { paper: TONES.light.paper, ink: TONES.light.ink, muted: TONES.light.muted, hair: TONES.light.hair, hover: TONES.light.hover, ring: TONES.light.ring, slip: TONES.light.slip, accent: TONES.light.accent, hsl: TONES.light.hsl },
  { paper: 'var(--background-primary, #ffffff)', ink: 'var(--text-normal, #15171c)', muted: 'var(--text-muted, #585e6a)', hair: 'var(--background-modifier-border, rgba(21, 23, 28, .13))', hover: 'rgba(21, 23, 28, .045)', ring: 'rgba(21, 23, 28, .5)', slip: '#a0460a', accent: '#3350c4', hsl: '228, 58%, 48%' });
assert.deepStrictEqual(
  { paper: TONES.dark.paper, ink: TONES.dark.ink, muted: TONES.dark.muted, hair: TONES.dark.hair, hover: TONES.dark.hover, ring: TONES.dark.ring, slip: TONES.dark.slip, accent: TONES.dark.accent, hsl: TONES.dark.hsl },
  { paper: 'var(--background-primary, #191a1d)', ink: 'var(--text-normal, #eef0f4)', muted: 'var(--text-muted, #a3a9b5)', hair: 'var(--background-modifier-border, rgba(238, 240, 244, .13))', hover: 'rgba(238, 240, 244, .06)', ring: 'rgba(238, 240, 244, .5)', slip: '#ffad66', accent: '#8fa4ff', hsl: '228, 100%, 78%' });
assert.deepStrictEqual([TONES.light.thin0, TONES.light.thin, TONES.light.thin2], [100, 200, 300]);
assert.deepStrictEqual([TONES.dark.thin0, TONES.dark.thin, TONES.dark.thin2], [200, 300, 400], 'dark goes one weight heavier');
assert.deepStrictEqual(Object.keys(TONES.dark).sort(), Object.keys(TONES.light).sort(), 'the same tones in both modes');

/* The accent setting. */
assert.deepStrictEqual(accentTones('light', 'blue', null), { accent: '#3350c4', hsl: '228, 58%, 48%' });
assert.deepStrictEqual(accentTones('dark', 'theme', null), { accent: 'var(--interactive-accent, #8fa4ff)', hsl: 'var(--color-accent-hsl, 228, 100%, 78%)' });
assert.deepStrictEqual(accentTones('light', 'theme', '270, 60%, 40%'), { accent: 'hsl(270, 60%, 40%)', hsl: '270, 60%, 40%' }, 'a clamped theme accent');

/* Contrast on the fallbacks. */
for (const mode of ['light', 'dark']) {
  const f = FALLBACK[mode];
  for (const fg of ['ink', 'muted', 'slip', 'drop']) {
    const r = ratio(f[fg], f.paper);
    assert.ok(r >= 4.5, `${mode}: ${fg} on paper is ${r.toFixed(2)}:1, under 4.5:1`);
  }
  const r = ratio(f.paper, f.blue);
  assert.ok(r >= 4.5, `${mode}: paper on the accent (Finish) is ${r.toFixed(2)}:1`);
}

/* Fitted to Obsidian. */
assert.strictEqual(config.preflight, false, 'no CSS reset');
assert.strictEqual(config.disableLayers, true, 'no @layer');
assert.strictEqual(config.cssVarsRoot, '.fn-app', 'tokens on the board, not :root');
assert.strictEqual(config.cssVarsPrefix, 'fnx');
assert.strictEqual(config.conditions.dark, '.dark &, &.dark', 'dark matches the element carrying the class');
assert.deepStrictEqual(system._config.globalCss || {}, {}, "none of Chakra's page styles (cv11, placeholder, selection)");

/* Scoping. */
const rule = (props, parent) => ({ type: 'rule', props, parent: parent || null });
let e = rule(['.fnx-abc', '.fnx-abc:hover']); scopeRules(e);
assert.deepStrictEqual(e.props, ['.fortnight.fortnight .fnx-abc', '.fortnight.fortnight .fnx-abc:hover']);
e = rule(['.fortnight .fn-app', ':root', 'html']); scopeRules(e);
assert.deepStrictEqual(e.props, ['.fortnight .fn-app', '.fortnight.fortnight :root', '.fortnight.fortnight html'], 'already scoped left alone; page rules neutralised');
e = rule(['0%', '100%'], { type: '@keyframes', parent: null }); scopeRules(e);
assert.deepStrictEqual(e.props, ['0%', '100%'], 'keyframe steps left alone');
e = rule(['.fnx-x'], { type: '@media', parent: null }); scopeRules(e);
assert.deepStrictEqual(e.props, ['.fortnight.fortnight .fnx-x'], 'inside @media still scoped');
e = { type: 'decl', props: 'color', parent: null }; scopeRules(e);
assert.strictEqual(e.props, 'color', 'declarations untouched');
console.log('theme OK');
process.exit(0);
