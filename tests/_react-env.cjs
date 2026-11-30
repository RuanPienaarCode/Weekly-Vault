'use strict';
/* A browser for the React board under plain node: happy-dom's window as the
   globals, and a src/ module bundled by esbuild (JSX, Chakra, React) into a
   temporary CommonJS file the test can require, with `obsidian` swapped for
   the recording stand-in in tests/_obsidian.cjs. Not a test file itself. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const esbuild = require('esbuild');
const { Window } = require('happy-dom');

const win = new Window({ url: 'http://localhost/', width: 1400, height: 1000 });
for (const key of Object.getOwnPropertyNames(win)) {
  if (key in globalThis) continue;
  try { globalThis[key] = win[key]; } catch (e) { /* read-only */ }
}
globalThis.window = win;
globalThis.document = win.document;
Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = false;

function load(entry) {
  const root = path.join(__dirname, '..');
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fn-test-')), 'bundle.cjs');
  esbuild.buildSync({
    entryPoints: [path.join(root, entry)], outfile: out, bundle: true, format: 'cjs', platform: 'browser', target: 'es2020',
    jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error',
    alias: { obsidian: path.join(__dirname, '_obsidian.cjs') },
  });
  return require(out);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const text = n => n.textContent.replace(/ /g, ' ');
const all = (root, sel) => Array.from(root.querySelectorAll(sel));

/* React watches an input's value setter: go through the prototype so it sees the change. */
function type(input, value) {
  Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new win.Event('input', { bubbles: true }));
}
function click(n) { n.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true })); }
function key(n, k, opts) { n.dispatchEvent(new win.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, opts))); }

module.exports = { win, load, sleep, text, all, type, click, key };
