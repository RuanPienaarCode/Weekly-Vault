'use strict';
/* The React board (src/board.js + src/ui/) in happy-dom (tests/_react-env.cjs),
   through the REAL view and store over the in-memory vault (tests/_stub.cjs):
   it draws once on open; the add field keeps its node while typing and writes
   to the planner note; ticking writes [x] and focus stays in the column; the
   ⋯ sheet moves, drops (with Undo) and closes on Escape with focus back;
   Show all / Done / Show 7 days; right-click opens Obsidian's menu; the phone
   day view under 640px; Review today writes the summary; the welcome; light
   and dark follow Obsidian's body class through css-change; the accent
   setting; Chakra's rules are scoped under .fortnight and removed on close. */
const assert = require('node:assert');
const { win, load, sleep, text, all, type, click, key } = require('./_react-env.cjs');
const { FortnightView, makeStore, DEFAULT_SETTINGS, D } = load('tests/_board-entry.cjs');
const { makeApp } = require('./_stub.cjs');

const rec = globalThis.__obsidian;
const tick = () => sleep(30);
const T = D.todayISO();
const d = n => D.addDays(T, n);
const until = async (fn, what) => { for (let i = 0; i < 100; i++) { if (fn()) return; await sleep(10); } assert.fail(`timed out: ${what}`); };

const files = {
  'Home.md': ['# Home', '', `- [ ] Call plumber ⏳ ${d(0)}`, `- [ ] Buy bulbs ⏳ ${d(0)}`, `- [ ] Book car service ⏳ ${d(1)} 📅 ${d(3)}`, `- [x] Water garden ⏳ ${d(0)} ✅ ${d(0)}`].join('\n'),
  'Work.md': ['# Work', '', ...Array.from({ length: 7 }, (_, i) => `- [ ] Old thing ${i + 1} ⏳ ${d(-(40 + i))}`)].join('\n'),
  'Planning/Fortnight.md': ['# Fortnight', '', '## Inbox', '- [ ] Learn to bake', ''].join('\n'),
};

(async () => {
  const app = makeApp(files, {});
  const handlers = {};
  const opened = [];
  app.workspace = { on: (name, cb) => { (handlers[name] = handlers[name] || []).push(cb); return { name, cb }; } };
  const plugin = { app, settings: Object.assign({}, DEFAULT_SETTINGS, { showWelcome: false }), saved: 0, async saveData() { this.saved++; } };
  plugin.store = makeStore(plugin);
  plugin.openTask = async card => opened.push(`${card.path}:${card.line}`);
  const contentEl = document.body.appendChild(document.createElement('div'));
  contentEl.className = 'view-content';
  const view = new FortnightView({ contentEl, app }, plugin);
  const q = sel => contentEl.querySelector(sel);
  const qa = sel => all(contentEl, sel);
  const file = p => app.files.get(p);

  await view.onOpen();
  await until(() => q('.fn-app'), 'the board draws');
  const ctl = view.ctl;
  assert.strictEqual(ctl.renders, 1, 'opening draws once');
  assert.ok(contentEl.classList.contains('fortnight'));
  assert.ok(q('.fn-app').classList.contains('light'), 'light by default');
  assert.strictEqual(text(q('.fn-bignum')), String(+T.slice(8)), "today's numeral");
  assert.ok(text(q('.fn-col.is-today')).includes('Call plumber'));
  assert.ok(q('.fn-cardmore'), 'the ⋯ button on desktop');
  assert.ok(!q('.fn-switch'), 'no day switcher on desktop');
  assert.ok(rec.icons.includes('plus') && rec.icons.includes('more-horizontal'), "Obsidian's own icons");
  assert.ok(q('.fn-add-ic > svg'), 'setIcon draws into the element itself');

  /* Emotion's rules sit under .fortnight.fortnight; nothing Chakra writes reaches the page. */
  const css = all(document, 'style').map(s => s.textContent).join('\n') + all(document, 'style').map(s => (s.sheet ? Array.from(s.sheet.cssRules).map(r => r.cssText).join('\n') : '')).join('\n');
  assert.ok(/\.fortnight\.fortnight \.fnx-/.test(css), 'scoped emotion rules');
  assert.ok(!/(^|\})\s*\.fnx-[\w-]+\s*\{/.test(css), 'no unscoped emotion rule');
  assert.ok(!/cv11/.test(css), "none of Chakra's page styles");

  /* Slipped: five, then all seven. */
  assert.strictEqual(text(q('.fn-gh-slip')), 'Slipped · 7');
  assert.strictEqual(qa('.fn-slipcard li').length, 5);
  click(q('.fn-slipcard .fn-more'));
  await tick();
  assert.strictEqual(qa('.fn-slipcard li').length, 7);
  assert.strictEqual(text(q('.fn-slipcard .fn-more')), 'Show fewer');

  /* Done · 1 opens the done list. */
  const doneBtn = q('.fn-col.is-today .fn-done');
  assert.strictEqual(text(doneBtn), 'Done · 1');
  click(doneBtn);
  await tick();
  assert.ok(text(q('.fn-donelist')).includes('Water garden'));
  assert.strictEqual(q('.fn-col.is-today .fn-done').getAttribute('aria-expanded'), 'true');

  /* Next week: a summary, then its seven days. */
  assert.strictEqual(qa('.fn-nd').length, 7);
  click(q('[data-fn-col="nextWeek"] .fn-more'));
  await tick();
  assert.strictEqual(qa('.fn-nd').length, 0);
  assert.strictEqual(qa('.fn-col.is-nextweek').length, 7);
  click(q('[data-fn-col="nextWeek"] .fn-more'));
  await tick();

  /* Add: the field keeps its node while typing; Enter writes to the planner note. */
  const addSel = `[data-fn-col="${T}"] .fn-addinput`;
  const input = q(addSel);
  input.focus();
  type(input, 'Ring Mo');
  await tick();
  assert.strictEqual(q(addSel), input, 'same node after a keystroke');
  assert.strictEqual(input.value, 'Ring Mo');
  assert.strictEqual(ctl.drafts.get(T), 'Ring Mo');
  key(input, 'Enter');
  await until(() => /Ring Mo/.test(file('Planning/Fortnight.md')), 'the add is written');
  assert.match(file('Planning/Fortnight.md'), new RegExp(`## Inbox[\\s\\S]*- \\[ \\] Ring Mo ⏳ ${T}`));
  await until(() => text(q('.fn-col.is-today')).includes('Ring Mo') && q(addSel).value === '', 'the card appears, the field clears');
  assert.strictEqual(document.activeElement, q(addSel), 'focus stays in the field');

  /* Tick: [x] in its note; the focused tick went away, so focus goes to the top of the column. */
  const tickBtn = qa('.fn-col.is-today .fn-tick').find(b => /Buy bulbs/.test(b.getAttribute('aria-label')));
  tickBtn.focus();
  click(tickBtn);
  await until(() => /- \[x\] Buy bulbs/.test(file('Home.md')), 'the tick is written');
  await until(() => !qa('.fn-tick').some(b => /Buy bulbs/.test(b.getAttribute('aria-label'))), 'the card leaves the open list');
  await tick();
  assert.ok(document.activeElement && document.activeElement.classList.contains('fn-row'), 'focus lands on a row');
  assert.strictEqual(document.activeElement.closest('[data-fn-col]').getAttribute('data-fn-col'), T, 'in the same column');

  /* The ⋯ sheet: focus inside, Escape closes, focus back on ⋯. */
  const plumberMore = qa('.fn-cardmore').find(b => /Call plumber/.test(b.getAttribute('aria-label')));
  plumberMore.focus();
  click(plumberMore);
  await tick();
  const sheet = q('.fn-sheet');
  assert.ok(sheet && sheet.getAttribute('role') === 'dialog');
  assert.ok(contentEl.classList.contains('fn-locked'), 'the pane behind is locked');
  assert.ok(sheet.contains(document.activeElement), 'focus is in the sheet');
  assert.strictEqual(text(q('.fn-sh-title')), 'Call plumber');
  assert.ok(q('.fn-sh-big').disabled, 'Today is where it already is');
  key(document.activeElement, 'Escape');
  await tick();
  assert.ok(!q('.fn-sheet'), 'Escape closes');
  assert.ok(!contentEl.classList.contains('fn-locked'));
  assert.ok(document.activeElement.classList.contains('fn-cardmore'), 'focus back on ⋯');

  /* Tomorrow moves its ⏳. */
  click(qa('.fn-cardmore').find(b => /Call plumber/.test(b.getAttribute('aria-label'))));
  await tick();
  click(all(q('.fn-sheet'), '.fn-sh-big').find(b => text(b).startsWith('Tomorrow')));
  await until(() => new RegExp(`Call plumber ⏳ ${d(1)}`).test(file('Home.md')), 'moved to tomorrow');
  assert.ok(!q('.fn-sheet'));

  /* Drop: [-] with a ❌ date, and Undo puts it back. */
  click(qa('.fn-cardmore').find(b => /Learn to bake/.test(b.getAttribute('aria-label'))));
  await tick();
  click(all(q('.fn-sheet'), '.fn-sh-row').find(b => text(b).startsWith('Drop')));
  await until(() => /- \[-\] Learn to bake/.test(file('Planning/Fortnight.md')), 'dropped');
  await until(() => /Dropped/.test(rec.notices[rec.notices.length - 1].msg), 'the Undo notice');
  const undo = rec.notices[rec.notices.length - 1];
  assert.match(undo.msg, /Dropped "Learn to bake"/);
  click(undo.body.querySelector('button'));
  await until(() => /- \[ \] Learn to bake/.test(file('Planning/Fortnight.md')), 'undone');

  /* Right-click a card: Obsidian's own menu. */
  const row = qa('.fn-row').find(r => /Book car service/.test(text(r)));
  assert.strictEqual(row.getAttribute('draggable'), 'true');
  row.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  const menu = rec.menus[rec.menus.length - 1];
  assert.ok(menu && menu.items.some(i => i.title === 'Later'), 'the move menu');

  /* A click on a row opens its note on desktop. */
  click(row);
  assert.match(opened[opened.length - 1], /^Home\.md:\d+$/);

  /* Light and dark follow Obsidian, through css-change. */
  document.body.classList.add('theme-dark');
  handlers['css-change'].forEach(cb => cb());
  await tick();
  assert.ok(q('.fn-app').classList.contains('dark'));
  document.body.classList.remove('theme-dark');
  handlers['css-change'].forEach(cb => cb());
  await tick();
  assert.ok(q('.fn-app').classList.contains('light'));

  /* The accent: Fortnight's blue, or the theme's. */
  assert.strictEqual(q('.fn-app').style.getPropertyValue('--fn-accent'), '#3350c4');
  plugin.settings.accent = 'theme';
  handlers['css-change'].forEach(cb => cb());
  await tick();
  assert.match(q('.fn-app').style.getPropertyValue('--fn-accent'), /var\(--interactive-accent, #3350c4\)/);
  plugin.settings.accent = 'blue';
  handlers['css-change'].forEach(cb => cb());
  await tick();

  /* Review today: Done for the first card, leave the rest, Finish writes the log. */
  click(q('.fn-reviewbtn'));
  await until(() => q('.fn-review'), 'the review opens');
  const total = ctl.review.cards.length;
  assert.ok(total >= 2);
  assert.strictEqual(text(q('.fn-rv-prog')), `1 of ${total}`);
  assert.ok(q('.fn-review').contains(document.activeElement), 'focus in the review');
  const first = ctl.review.cards[0].text;
  click(all(q('.fn-review'), '.fn-sh-big').find(b => text(b).startsWith('Done')));
  await tick();
  assert.strictEqual(text(q('.fn-rv-prog')), `2 of ${total}`);
  assert.ok(all(q('.fn-review'), '.fn-sh-row').some(b => text(b) === 'Back'), 'Back from step 2');
  /* One stray Escape with a choice made only moves to Cancel. */
  key(document.activeElement, 'Escape');
  await tick();
  assert.ok(q('.fn-review'), 'still open');
  assert.ok(document.activeElement.classList.contains('fn-rv-cancel'));
  for (let i = 1; i < total; i++) {
    click(all(q('.fn-review'), '.fn-sh-row').find(b => text(b).startsWith('Leave it')));
    await tick();
  }
  await until(() => q('.fn-rv-finish'), 'the summary');
  assert.strictEqual(text(q('.fn-review .fn-intro-title')), 'That’s the day');
  const reflect = q('.fn-rv-input');
  type(reflect, 'A good day');
  await tick();
  assert.match(text(q('.fn-rv-preview')), /- Reflection: A good day/);
  assert.match(text(q('.fn-rv-preview')), new RegExp(`- Done: \\d+ — .*${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  click(q('.fn-rv-finish'));
  await until(() => !q('.fn-review'), 'the review closes');
  const reviewPath = [...app.files.keys()].find(p => p.startsWith('Reviews/'));
  assert.ok(reviewPath, 'a review note is written');
  assert.match(file(reviewPath), /## Review[\s\S]*- Reflection: A good day/);
  assert.match(rec.notices[rec.notices.length - 1].msg, /review added to Reviews\//);

  /* The welcome: greeting, then a tap on, then Escape away. */
  await ctl.showIntro();
  await until(() => q('.fn-intro'), 'the welcome');
  assert.match(text(q('.fn-intro-title')), /^Good (morning|afternoon|evening)$/);
  await until(() => ctl.intro && ctl.intro.stage === 0, 'stage 0');
  assert.ok(q('.fn-intro-screen.is-welcome').classList.contains('is-in'));
  click(q('.fn-intro'));
  await tick();
  assert.ok(q('.fn-intro-screen.is-plan').classList.contains('is-in'));
  key(q('.fn-intro'), 'Escape');
  await tick();
  assert.ok(!q('.fn-intro'), 'gone');

  /* The phone: a pane under 640px shows one day at a time. */
  let width = 500;
  Object.defineProperty(contentEl, 'clientWidth', { configurable: true, get: () => width });
  view.onResize();
  await tick();
  assert.ok(contentEl.classList.contains('fn-phone'));
  assert.ok(q('.fn-switch') && !q('.fn-board'), 'the day view');
  assert.ok(!q('.fn-cardmore'), 'no ⋯ on the phone');
  assert.strictEqual(q('.fn-sw.is-on').getAttribute('aria-current'), 'true');
  assert.ok(!q('.fn-row[draggable]'), 'nothing drags on the phone');
  click(q('.fn-pbody .fn-row'));
  await tick();
  assert.ok(q('.fn-sheet'), 'a tap opens the sheet');
  click(all(q('.fn-sheet'), '.fn-sh-row').find(b => text(b) === 'Cancel'));
  await tick();
  click(qa('.fn-sw').find(b => /^Later/.test(b.getAttribute('aria-label'))));
  await tick();
  assert.ok(q('.fn-pbody .fn-later'), 'the Later tab');
  assert.ok(!q('.fn-traylabel'));
  width = 1200;
  view.onResize();
  await tick();
  assert.ok(q('.fn-board') && !contentEl.classList.contains('fn-phone'), 'back to the board');

  /* Close: the board is gone, and so are its styles. */
  await view.onClose();
  await tick();
  assert.strictEqual(contentEl.children.length, 0);
  assert.ok(!contentEl.classList.contains('fortnight'));
  const left = all(document, 'style[data-emotion^="fnx"]').map(s => s.textContent).join('');
  assert.strictEqual(left.trim(), '', 'the style cache is flushed when the last board closes');

  console.log('view OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
