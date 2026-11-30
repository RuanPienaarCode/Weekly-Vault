'use strict';
/* The built main.js against Obsidian for iOS: the phone parses the bundle
   (React and Chakra included), so the gates run on it.
   1. no lookbehind regex (a SyntaxError before iOS 16.4 kills the whole bundle);
   2. nothing required but `obsidian`, and no Node at all;
   3. no process / Buffer / HTML-injection API / .at() / findLast /
      structuredClone in src/ (src/ui too);
   4. React's production build, and a size the phone can carry. */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
assert.strictEqual(manifest.isDesktopOnly, false, 'manifest.json: isDesktopOnly must be false');

for (const f of fs.readdirSync(path.join(root, 'src'), { recursive: true }).map(String).filter(n => /\.jsx?$/.test(n))) {
  const src = fs.readFileSync(path.join(root, 'src', f), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/\(\?<[=!]/.test(code), `src/${f}: lookbehind regex`);
  assert.ok(!/\bprocess\./.test(code), `src/${f}: process`);
  assert.ok(!/\bBuffer\b/.test(code), `src/${f}: Buffer`);
  assert.ok(!/\binnerHTML\b|insertAdjacentHTML|outerHTML|dangerouslySetInnerHTML/.test(code), `src/${f}: HTML injection API`);
  assert.ok(!/\.at\(|\.findLast(Index)?\(|\bstructuredClone\b/.test(code), `src/${f}: .at() / findLast / structuredClone (iOS 15)`);
  assert.ok(!/\bwindow\.require\b/.test(code), `src/${f}: window.require`);
}
/* Chakra comes in as ESM: a require() of it skips tree-shaking and brings a lookbehind. */
for (const f of fs.readdirSync(path.join(root, 'src'), { recursive: true }).map(String).filter(n => /\.jsx?$/.test(n))) {
  assert.ok(!/require\(\s*['"]@chakra-ui\/react['"]\s*\)/.test(fs.readFileSync(path.join(root, 'src', f), 'utf8')), `src/${f}: require('@chakra-ui/react') — import it`);
}

const bundlePath = path.join(root, 'main.js');
if (!fs.existsSync(bundlePath)) { console.log('bundle mobile OK (src only — main.js not built)'); return; }
const text = fs.readFileSync(bundlePath, 'utf8');
assert.ok(!/\(\?<[=!]/.test(text), 'main.js: lookbehind regex');
const required = [...new Set([...text.matchAll(/\brequire\(\s*["'`]([^"'`]+)["'`]\s*\)/g)].map(m => m[1]))];
assert.deepStrictEqual(required.filter(n => n !== 'obsidian'), [], 'main.js requires only obsidian');
assert.ok(!/\bwindow\.require\b/.test(text), 'main.js: window.require');
assert.ok(!/\b__dirname\b/.test(text), 'main.js: __dirname');
assert.ok(!/process\.env\.NODE_ENV/.test(text), 'main.js: NODE_ENV defined at build');
assert.ok(!/react\.development|Warning: /.test(text.slice(0, 2000)), 'React production build');
assert.ok(text.length < 900 * 1024, `main.js is ${(text.length / 1024).toFixed(0)} KB: keep it under 900 KB for the phone`);
console.log('bundle mobile OK');
