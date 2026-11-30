/* Screenshots of every screen under Obsidian's own app.css, in a headless
   Chromium: light and dark, wide and narrow (520px: the one-day view). The
   REAL view and store over the sample vault in _preview/entry.js, with the
   `obsidian` stub; nothing touches a vault.

     node scripts/preview.mjs [outDir]       (default: _preview/shots/)

   Borrows playwright-core and a copy of Obsidian's app.css the way Storage
   Compare does: PW_FROM (a package.json whose node_modules has
   playwright-core) and APP_CSS (else the newest sibling _preview/obsidian-app.css). */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import * as esbuild from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] || join(root, '_preview/shots'));
mkdirSync(out, { recursive: true });

const siblings = readdirSync(resolve(root, '..')).map(d => resolve(root, '..', d, '_preview/obsidian-app.css')).filter(existsSync)
  .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
const appCss = process.env.APP_CSS || siblings[0] || '';
if (!existsSync(appCss)) { console.error(`missing Obsidian app.css: ${appCss} (set APP_CSS)`); process.exit(1); }
const pwFrom = process.env.PW_FROM || '/Users/Ruan/Herd/React_Laravel_Template/package.json';
const { chromium } = createRequire(pwFrom)('playwright-core');
const PW_CACHE = join(homedir(), 'Library/Caches/ms-playwright');
const shells = existsSync(PW_CACHE) ? readdirSync(PW_CACHE).filter(d => /^chromium_headless_shell-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1], 10) - parseInt(a.split('-')[1], 10)) : [];
const exe = process.env.PW_EXE || (shells.length ? join(PW_CACHE, shells[0], 'chrome-headless-shell-mac-arm64/chrome-headless-shell') : '');

const built = await esbuild.build({
  entryPoints: [join(root, '_preview/entry.js')], bundle: true, write: false, format: 'iife', platform: 'browser', target: 'safari15',
  jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, alias: { obsidian: join(root, '_preview/obsidian-stub.js') }, logLevel: 'error',
});
writeFileSync(join(out, 'bundle.js'), built.outputFiles[0].text);
writeFileSync(join(out, 'app.css'), readFileSync(appCss, 'utf8'));
writeFileSync(join(out, 'styles.css'), readFileSync(join(root, 'src/styles.css'), 'utf8'));
writeFileSync(join(out, 'index.html'), `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="app.css"><link rel="stylesheet" href="styles.css">
<style>html,body{height:100%;margin:0} .workspace-leaf-content{height:100vh;display:flex;flex-direction:column} .view-content{flex:1}</style></head>
<body class="theme-dark mod-macos"><div class="workspace-leaf-content" data-type="fortnight-planner-view"><div class="view-content" id="app"></div></div>
<script src="bundle.js"></script></body></html>`);

/* name, width, height, query, then what to do once the board is up. */
const click = sel => `document.querySelector(${JSON.stringify(sel)}).click()`;
const SCREENS = [
  ['board', 1440, 1000, 'nowelcome=1', ''],
  ['board-mid', 820, 1000, 'nowelcome=1', ''],
  ['sheet', 1440, 1000, 'nowelcome=1', click('.fn-cardmore')],
  ['review', 1440, 1000, 'nowelcome=1', '__fn.view.ctl.openReview()'],
  ['summary', 1440, 1100, 'nowelcome=1&empty=1', '__fn.view.ctl.openReview()'],
  ['welcome', 1440, 900, 'name=Sam', ''],
  ['plan', 1440, 900, 'name=Sam', 'WAIT_PLAN'],
  ['narrow', 520, 1300, 'nowelcome=1', ''],
  ['narrow-next', 520, 1300, 'nowelcome=1', click('[aria-label^="Next week"]')],
  ['narrow-sheet', 520, 1100, 'nowelcome=1', click('.fn-pbody .fn-row')],
  ['narrow-review', 520, 1100, 'nowelcome=1', '__fn.view.ctl.openReview()'],
  ['narrow-welcome', 520, 900, 'name=Sam', ''],
  ['board-end', 1440, 1000, 'nowelcome=1', `document.querySelector('.fn-board').scrollLeft = 99999`],
  ['next-open', 1440, 1000, 'nowelcome=1', `${click('[data-fn-col="nextWeek"] .fn-more')}; await sleep(300); document.querySelector('.fn-board').scrollLeft = 99999`],
  ['expanded', 1440, 1500, 'nowelcome=1', `${click('.fn-slipcard .fn-more')}; await sleep(300); ${click('.fn-done')}`],
  ['accent', 1440, 1000, 'nowelcome=1&accent=theme&hostaccent=a882ff', ''],
  ['hover', 1440, 1000, 'nowelcome=1', 'HOVER:.fn-col.is-today .fn-list li'],
  ['review-step2', 1440, 1000, 'nowelcome=1', `__fn.view.ctl.openReview(); await sleep(300); ${click('.fn-sh-big:not([disabled])')}`],
  ['narrow-later', 520, 1100, 'nowelcome=1', click('[aria-label^="Later"]')],
];
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const browser = await chromium.launch(existsSync(exe) ? { executablePath: exe } : {});
const shots = [];
for (const theme of ['light', 'dark']) {
  for (const [name, w, h, query, act] of SCREENS) {
    if (only && !only.includes(name)) continue;
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('dialog', d => d.dismiss());
    await page.goto(`${pathToFileURL(join(out, 'index.html')).href}?theme=${theme}&${query}`);
    await page.waitForTimeout(700);
    if (act === 'WAIT_PLAN') await page.waitForTimeout(2600);
    else if (act.startsWith('HOVER:')) { await page.hover(act.slice(6)); await page.waitForTimeout(400); }
    else if (act) { await page.evaluate(`(async () => { const sleep = ms => new Promise(r => setTimeout(r, ms)); ${act}; })()`); await page.waitForTimeout(500); }
    else if (/name=/.test(query)) await page.waitForTimeout(300);
    const file = join(out, `${name}-${theme}.png`);
    await page.screenshot({ path: file });
    shots.push(file);
    if (errors.length) console.log(`${name} ${theme}: ${errors.join(' | ')}`);
    await page.close();
  }
}
await browser.close();
console.log(shots.join('\n'));
