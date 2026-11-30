/* Fortnight's "Hairline" look (design/directions-2026.html, direction 1, on
   the "Tactile" gradient ground) as a Chakra UI v3 system. The values are the
   ones src/styles.css carried before the move to React, unchanged: Obsidian's
   own theme variables first (so a community theme still colours the board),
   with Fortnight's fallbacks after them; one accent, on today's numeral; thin
   numerals that go one weight heavier in dark mode.

   Readability rules that keep thin type honest:
   - weights 300 and lighter only at 20px and up, always in full-strength ink;
   - dark mode goes one weight heavier (thin light-on-dark reads thinner);
   - the accent is never used for small text (a theme's accent can be pale);
   - the "slipped" orange is a fixed pair that passes AA on paper in both
     themes, not the theme's --color-orange (#ec7500 is 2.9:1 on white).

   iOS 15 floor: no color-mix(); tints are hsla(<accent hsl>, a). That covers
   Obsidian's variables too: --background-modifier-hover is a color-mix() in
   1.14.4, so the hover wash is a fixed rgba() per theme.

   Fitted to Obsidian:
   - preflight: false   no CSS reset: Obsidian owns the page;
   - disableLayers      no @layer: layered rules lose to Obsidian's unlayered
                        app.css whatever their weight (and @layer needs iOS 15.4);
   - cssVarsRoot        the tokens live on the screen's own box (.fn-app),
                        not :root, so nothing leaks into the rest of the app;
   - no globalCss       none of Chakra's page styles (see `base` below);
   - dark / light       read from a class on .fn-app itself as well as an
                        ancestor, set from Obsidian's theme.
   The components take their colours from TONES by mode (useTones in
   src/ui/App.jsx), so the look doesn't hang on Chakra's colour-mode machinery.

   ESM on purpose: a require() of @chakra-ui/react pulls its whole CommonJS
   build (2.6 MB, and a lookbehind regex the phone can't parse) past
   tree-shaking. */

import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react';

const DISPLAY = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI Variable Display", "Segoe UI", "Helvetica Neue", Inter, sans-serif';
const INTERFACE = 'var(--font-interface, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Inter, sans-serif)';
const MONO = 'var(--font-monospace, ui-monospace, "SF Mono", Menlo, monospace)';

/* The fixed colours, as hex: what the board looks like with no theme
   variables, and what tests/theme.test.cjs checks for contrast. */
const FALLBACK = {
  light: { paper: '#ffffff', ink: '#15171c', muted: '#585e6a', blue: '#3350c4', blueHsl: '228, 58%, 48%', orgb: '214, 104, 16', slip: '#a0460a', drop: '#b3261e' },
  dark: { paper: '#191a1d', ink: '#eef0f4', muted: '#a3a9b5', blue: '#8fa4ff', blueHsl: '228, 100%, 78%', orgb: '255, 173, 102', slip: '#ffad66', drop: '#ff8a80' },
};

/* The colours the components use, by name, in both modes. accent / hsl are
   Fortnight's blue here; the controller swaps in Obsidian's accent when the
   setting asks for it (accentTones). */
const TONES = {
  light: {
    paper: `var(--background-primary, ${FALLBACK.light.paper})`,
    ink: `var(--text-normal, ${FALLBACK.light.ink})`,
    muted: `var(--text-muted, ${FALLBACK.light.muted})`,
    hair: 'var(--background-modifier-border, rgba(21, 23, 28, .13))',
    hover: 'rgba(21, 23, 28, .045)',
    ring: 'rgba(21, 23, 28, .5)',
    orgb: `var(--color-orange-rgb, ${FALLBACK.light.orgb})`,
    slip: FALLBACK.light.slip,
    drop: FALLBACK.light.drop,
    accent: FALLBACK.light.blue,
    hsl: FALLBACK.light.blueHsl,
    thin0: 100, thin: 200, thin2: 300,
  },
  dark: {
    paper: `var(--background-primary, ${FALLBACK.dark.paper})`,
    ink: `var(--text-normal, ${FALLBACK.dark.ink})`,
    muted: `var(--text-muted, ${FALLBACK.dark.muted})`,
    hair: 'var(--background-modifier-border, rgba(238, 240, 244, .13))',
    hover: 'rgba(238, 240, 244, .06)',
    ring: 'rgba(238, 240, 244, .5)',
    orgb: `var(--color-orange-rgb, ${FALLBACK.dark.orgb})`,
    slip: FALLBACK.dark.slip,
    drop: FALLBACK.dark.drop,
    accent: FALLBACK.dark.blue,
    hsl: FALLBACK.dark.blueHsl,
    thin0: 200, thin: 300, thin2: 400,
  },
};

/* The accent for a mode. 'blue': Fortnight's own (the pair the design was
   checked with). 'theme': Obsidian's accent — the clamped copy when it was
   too pale to read (fix = "h, s%, l%"), else the theme's own variables. */
function accentTones(mode, setting, fix) {
  const f = FALLBACK[mode];
  if (setting !== 'theme') return { accent: f.blue, hsl: f.blueHsl };
  if (fix) return { accent: `hsl(${fix})`, hsl: fix };
  return { accent: `var(--interactive-accent, ${f.blue})`, hsl: `var(--color-accent-hsl, ${f.blueHsl})` };
}

const tokenColors = {};
for (const mode of ['light', 'dark']) {
  tokenColors[mode] = {};
  for (const [k, v] of Object.entries(FALLBACK[mode])) if (v[0] === '#') tokenColors[mode][k] = { value: v };
}

const config = defineConfig({
  preflight: false,
  disableLayers: true,
  cssVarsRoot: '.fn-app',
  cssVarsPrefix: 'fnx',
  conditions: {
    dark: '.dark &, &.dark',
    light: '.light &, &.light',
  },
  globalCss: {},
  theme: {
    tokens: {
      colors: { fn: tokenColors },
      fonts: { display: { value: DISPLAY }, body: { value: INTERFACE }, heading: { value: DISPLAY }, mono: { value: MONO } },
      radii: { pill: { value: '999px' }, big: { value: '14px' }, sheet: { value: '16px' }, field: { value: '10px' } },
    },
  },
});

/* Chakra's own page styles go too: `globalCss: {}` above merges into the
   default's instead of replacing it, which would give every element
   `font-feature-settings: "cv11"` (other letter shapes) and Chakra's
   placeholder and selection colours in place of Obsidian's. */
const base = Object.assign({}, defaultConfig, { globalCss: {} });
const system = createSystem(base, config);

export { system, config, TONES, FALLBACK, accentTones, DISPLAY, INTERFACE, MONO };
