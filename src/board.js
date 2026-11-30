'use strict';
/* The board: what it holds and what each action does. React and Chakra UI v3
   draw it (src/ui/App.jsx, in the Hairline look); this class keeps the state
   and tells the screen to draw again with emit(). What goes where is
   planBoard's call; moving a card is the store's.

   The view (src/view.js) calls start / refresh / relayout / restyle / stop,
   and the commands openReview / showIntro. Light or dark follows Obsidian's
   `theme-dark` class on <body> (re-read on css-change); the layout follows the
   pane's width, not the window's. */

const { Menu, Notice, Platform } = require('obsidian');
const { planBoard, actionsFor } = require('./plan');
const { introScreens, shouldShowIntro } = require('./intro');
const { reviewCards, reviewText } = require('./review');
const H = require('./board-helpers');
const D = require('./dates');

const { dayLabel } = require('./ui/labels');

const { DOW } = D;
const DRAG_TYPE = 'text/x-fortnight-card';

/* The pane widths the layout changes at (they were window media queries
   before; now they follow the pane). */
const PHONE_W = 640;   /* under: one day at a time */
const MID_W = 900;     /* under: Today stops being pinned and narrows */
const NARROW_W = 641;  /* under: the welcome and the review stack up */
const TINY_W = 360;    /* under: the day picker leans into the sheet's padding */

/* The card being dragged, held from dragstart to drop. The drop must move
   THIS card: looking it up by its path:line key at drop time moved a
   different to-do whenever a refresh mid-drag had shifted the lines. (The
   store still checks the line is what this card read, so a stale card is
   refused, never misapplied.) Module-level so a drag between two Fortnight
   windows lands too. */
let dragged = null;

/* Why a write was refused, in words. 'busy' (a double click) is silent. */
const REASON = {
  changed: 'it changed in its note — the board has been refreshed',
  /* Nudge's toggle found the line only by its date-tolerant fallback on a 🔁
     reminder: it rolled on (or was edited) since this board read it. */
  stale: 'that reminder changed in Nudge since this board read it, so nothing was ticked — the board has been refreshed',
  locked: 'events are fixed',
  repeat: "Nudge couldn't work out its next date",
  'done-today': "it's already done today — that promise is kept for its day",
  'done-that-day': "that practice is already done on that day",
  missing: 'its note no longer exists',
  'no-nudge': "Nudge isn't available",
  'no-rhythm': "Rhythm isn't available",
  'nudge-no-due': "this reminder has no 📅 date, and Nudge can only change a reminder's 📅 — set its date in Nudge first",
  'needs-day': 'reminders and practices need a day — drop it on one',
  'not-droppable': 'only to-dos can be dropped',
  'not-done': "Tasks didn't mark it done, so nothing was changed",
  done: "it's done — its date is history",
  repeats: 'it repeats (🔁), and dropping it would end the repeat — tick it instead, or change the repeat in its note',
  'has-deadline': 'it has a 📅 deadline — put it on a day instead, or remove the deadline in its note',
  'due-sooner': "it's due before next week — put it on a day this week instead",
};
/* 'repeats' says different things for a drop and for Later. */
const REASON_LATER_REPEATS = 'it repeats (🔁), and Later has no date to repeat from — put it on a day or in Next week instead';
const why = reason => REASON[reason] || 'something went wrong (see the console)';

/* A Notice with a message and an Undo button, built the way Obsidian builds
   its own (createFragment + createEl) when they exist. onUndo gets the
   notice, to hide it. */
function undoNotice(message, onUndo, ms) {
  const frag = typeof createFragment === 'function' ? createFragment() : document.createDocumentFragment();
  const add = (tag, o) => {
    if (frag.createEl) return frag.createEl(tag, o);
    const el = frag.appendChild(document.createElement(tag));
    el.textContent = o.text;
    if (o.cls) el.className = o.cls;
    return el;
  };
  add('span', { text: message });
  const undo = add('button', { text: 'Undo', cls: 'mod-cta' });
  const notice = new Notice(frag, ms || 8000);
  undo.addEventListener('click', async ev => {
    ev.stopPropagation();
    await onUndo(notice);
  });
}

/* Pixels of any CSS colour the cheap parser can't read (oklch, named, …):
   a 1px canvas parses it for us. null if the browser can't either. */
function canvasRgb(doc, css) {
  try {
    const ctx = doc.createElement('canvas').getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#010203';
    ctx.fillStyle = css;
    if (ctx.fillStyle === '#010203' && !/^#010203$/i.test(css)) return null;
    ctx.fillRect(0, 0, 1, 1);
    const px = ctx.getImageData(0, 0, 1, 1).data;
    return [px[0], px[1], px[2]];
  } catch (e) { return null; }
}

const WELCOME_MS = 1900;
const PLAN_MS = 2800;
const FADE_MS = 450;

class Board {
  constructor(view) {
    this.view = view;
    this.plugin = view.plugin;
    this.root = view.contentEl;
    this.stopped = false;
    this.board = null;
    this.tasks = [];
    this.rhythm = null;
    this.sig = null;
    this.loading = null;
    this.again = false;
    /* A write just landed: the next draw happens even if the board reads the
       same (a refused write leaves buttons half-pressed). */
    this.forceNext = false;
    this.wantWelcome = false;
    this.showAllSlipped = false;
    /* What is typed in each add field, kept across redraws (a sync or the
       previous add landing mid-typing must not wipe it). */
    this.drafts = new Map();
    /* Add fields with a write in flight: a second Enter waits. */
    this.writing = new Set();
    /* Ticks pressed, waiting on the store: shown filled, a second press waits. */
    this.ticking = new Set();
    /* Phone (or a narrow pane): one day at a time. What is shown — a date,
       'nextWeek' or 'later'. */
    this.phoneSel = null;
    /* Next week shown as its seven days (else one summary column). */
    this.nextOpen = false;
    /* Days whose Done group is open, by date. */
    this.openDone = new Set();
    this.sheet = null;
    this.review = null;
    this.intro = null;
    this.accentKey = '';
    this.accentFix = null;
    this.width = 0;
    this.version = 0;
    this.renders = 0;
    this.listeners = new Set();
    /* The control last focused inside the board: if a redraw takes it away
       (a to-do ticked off, moved to another day), focus goes to the top of
       its column instead of falling out of the board. */
    this.lastFocus = null;
    this.timers = new Set();

    this.root.empty();
    this.root.addClass('fortnight');
    this.dark = this.readDark();
    this.measure(true);
    this.readAccent();
    this.onFocusIn = e => {
      const el = e.target;
      const key = el && el.getAttribute ? el.getAttribute('data-fn-focus') : null;
      if (!key) { this.lastFocus = null; return; }
      const col = el.closest('[data-fn-col]');
      this.lastFocus = { el, key, col: col ? col.getAttribute('data-fn-col') : '' };
    };
    this.onFocusOut = e => {
      /* Focus went somewhere else on purpose: forget it. (No relatedTarget is
         also what a removed node gives, so that one keeps it.) */
      if (e.relatedTarget && !this.root.contains(e.relatedTarget)) this.lastFocus = null;
    };
    this.root.addEventListener('focusin', this.onFocusIn);
    this.root.addEventListener('focusout', this.onFocusOut);
    const RO = this.win().ResizeObserver || (typeof ResizeObserver === 'function' ? ResizeObserver : null);
    if (RO) {
      this.ro = new RO(() => this.relayout());
      this.ro.observe(this.root);
    }
    /* Required here, not at the top: src/main.js loads in plain node for the
       wiring tests, which never build a board (and can't read JSX). */
    const { mountApp } = require('./ui/mount');
    this.unmount = mountApp(this.root, this);
  }

  /* The window this view lives in: a pop-out's document and timers are not
     the global ones. */
  doc() { return this.root.ownerDocument; }
  win() { return this.root.ownerDocument.defaultView || window; }
  later(fn, ms) {
    const id = this.win().setTimeout(() => { this.timers.delete(id); fn(); }, ms);
    this.timers.add(id);
    return id;
  }
  cancel(id) { this.win().clearTimeout(id); this.timers.delete(id); }

  /* ---- the screen subscribes here ------------------------------------- */

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  snapshot() { return this.version; }
  emit() { if (this.stopped) return; this.version++; for (const fn of Array.from(this.listeners)) fn(); }

  /* ---- light, dark, the accent, the width ------------------------------ */

  readDark() { const b = this.doc().body; return !!b && b.classList.contains('theme-dark'); }

  /* Following the theme's accent hands Fortnight whatever colour the user
     picked — Obsidian's own default is 2.9:1 on a white page. Where that
     can't be read, lower its lightness (same hue) until it can (4.5:1). */
  readAccent() {
    if (this.plugin.settings.accent !== 'theme') { this.accentFix = null; return; }
    const cs = this.win().getComputedStyle(this.root);
    const accent = cs.getPropertyValue('--interactive-accent').trim();
    const paper = cs.getPropertyValue('--background-primary').trim();
    const key = `${accent}|${paper}`;
    if (key === this.accentKey) return;
    this.accentKey = key;
    const a = accent && (H.parseColor(accent) || canvasRgb(this.doc(), accent));
    const p = paper && (H.parseColor(paper) || canvasRgb(this.doc(), paper));
    this.accentFix = a && p ? H.clampAccent(a, p) : null;
  }

  /* Obsidian's theme or accent changed (its css-change event). */
  restyle() {
    if (this.stopped) return;
    this.dark = this.readDark();
    this.readAccent();
    this.emit();
  }

  measure(quiet) {
    const w = this.root.clientWidth || 0;
    if (w === this.width) return false;
    this.width = w;
    if (!quiet) this.emit();
    return true;
  }

  isPhone() { return !!(Platform && Platform.isPhone) || (this.width > 0 && this.width < PHONE_W); }

  /* What the layout depends on, read once per draw. */
  layout() {
    const w = this.width || 1200;
    const phone = this.isPhone();
    return { phone, mid: w < MID_W, narrow: w < NARROW_W, tiny: w < TINY_W };
  }

  /* ---- loading --------------------------------------------------------- */

  draw(tasks, rhythm, force) {
    if (this.stopped) return;
    this.readAccent();
    this.tasks = tasks;
    this.rhythm = rhythm;
    const board = planBoard({ today: D.todayISO(), tasks, rhythm, settings: this.plugin.settings });
    this.board = board;
    if (this.intro) this.intro.plan = introScreens(board, this.intro.nowAt, this.plugin.settings).plan;
    this.normaliseSel();
    /* Same board, same settings: the screen would come out identical. */
    const sig = H.signature(board, [this.plugin.settings.laterTag || '', this.plugin.settings.accent || '', this.plugin.store.problems()]);
    if (!force && sig !== null && sig === this.sig && this.renders) { if (this.intro) this.emit(); return; }
    this.sig = sig;
    this.renders++;
    this.emit();
  }

  /* View state changed (a toggle, a tab): draw from what is loaded. */
  redraw() { this.emit(); }

  /* One load at a time. A change that arrives mid-load is not dropped: it
     earns exactly one more load once this one finishes. force: a write just
     landed, draw even if nothing reads differently. */
  async refresh(force) {
    if (this.stopped) return;
    if (force) this.forceNext = true;
    if (this.loading) { this.again = true; return this.loading; }
    this.loading = (async () => {
      try {
        do {
          this.again = false;
          const [tasks, rhythm] = await Promise.all([this.plugin.store.load(), this.plugin.store.loadRhythm(D.todayISO())]);
          const f = this.forceNext;
          this.forceNext = false;
          this.draw(tasks, rhythm, f);
        } while (this.again && !this.stopped);
      } finally { this.loading = null; }
    })();
    await this.loading;
    this.maybeWelcome();
  }

  async start() {
    this.wantWelcome = true;
    await this.refresh();
    this.maybeWelcome();
  }

  /* The pane was resized: the layout follows it. */
  relayout() {
    if (this.stopped) return;
    this.measure();
    this.maybeWelcome();
  }

  stop() {
    this.stopped = true;
    for (const id of Array.from(this.timers)) this.cancel(id);
    if (this.intro && this.intro.frame != null) this.win().cancelAnimationFrame(this.intro.frame);
    this.intro = null;
    this.sheet = null;
    this.review = null;
    if (this.ro) this.ro.disconnect();
    this.root.removeEventListener('focusin', this.onFocusIn);
    this.root.removeEventListener('focusout', this.onFocusOut);
    if (this.unmount) { this.unmount(); this.unmount = null; }
    this.root.empty();
    this.root.removeClass('fortnight', 'fn-phone', 'fn-locked');
  }

  /* ---- focus ----------------------------------------------------------- */

  focusable(key) {
    return Array.from(this.root.querySelectorAll('[data-fn-focus]')).find(el => el.getAttribute('data-fn-focus') === key) || null;
  }

  captureFocus() {
    const a = this.doc().activeElement;
    if (!a || !a.getAttribute || !this.root.contains(a)) return null;
    const key = a.getAttribute('data-fn-focus');
    if (!key) return null;
    const col = a.closest('[data-fn-col]');
    return { key, col: col ? col.getAttribute('data-fn-col') : '' };
  }

  /* The control under key — or, if it is gone, the top of its column, or
     Review today. */
  restoreFocus(f) {
    if (!f || this.stopped) return;
    let el = this.focusable(f.key);
    if (!el) {
      const col = f.col && Array.from(this.root.querySelectorAll('[data-fn-col]')).find(c => c.getAttribute('data-fn-col') === f.col);
      el = col ? (col.querySelector('.fn-row') || col.querySelector('.fn-addinput')) : null;
      if (!el) el = this.focusable('review');
    }
    if (el) el.focus({ preventScroll: true });
  }

  /* After every draw: the focused control was taken away by it. */
  afterCommit() {
    this.root.classList.toggle('fn-phone', this.layout().phone);
    this.root.classList.toggle('fn-locked', !!(this.sheet || this.review));
    const f = this.lastFocus;
    if (!f || !f.el || f.el.isConnected || this.sheet || this.review || this.intro) return;
    const a = this.doc().activeElement;
    if (a && a !== this.doc().body && this.root.contains(a)) return;
    this.lastFocus = null;
    this.restoreFocus(f);
  }

  /* ---- writes ---------------------------------------------------------- */

  /* Move a card and redraw. A refusal (the note changed underneath, or the
     card is fixed) is said plainly and the board reloads from the vault. */
  async moveTo(card, date) {
    let r;
    try { r = await this.plugin.store.move(card, date); }
    catch (e) { console.error('Fortnight: move failed', e); r = { ok: false, reason: 'error' }; }
    if (!r.ok && r.reason !== 'busy') {
      new Notice(`Fortnight: couldn't move "${card.text}": ${why(r.reason)}.`);
    }
    await this.refresh(true);
  }

  /* Tick a card done; the store routes it to Tasks, Nudge or Rhythm. */
  async tick(card) {
    if (this.ticking.has(card.key)) return;
    this.ticking.add(card.key);
    this.emit();
    let r;
    try { r = await this.plugin.store.tick(card, D.todayISO()); }
    catch (e) { console.error('Fortnight: tick failed', e); r = { ok: false, reason: 'error' }; }
    if (!r.ok && r.reason !== 'busy') {
      new Notice(`Fortnight: couldn't tick "${card.text}": ${why(r.reason)}.`);
    }
    if (r.plain && !this.plugin._toldPlainTick) {
      this.plugin._toldPlainTick = true;
      new Notice('Fortnight: ticked as a plain [x]. Install the Tasks plugin to get ✅ dates and repeating to-dos.', 8000);
    }
    this.ticking.delete(card.key);
    await this.refresh(true);
  }

  /* Where a card or a new to-do can go: a day, Next week ("any day"), or
     Later. key is what drafts and focus are remembered by. */
  dayDest(date) { return { key: date, date, label: dayLabel(date) }; }
  nextDest(board) { return { key: 'nextWeek', slot: 'nextWeek', monday: board.nextWeek.start, label: 'Next week' }; }
  laterDest() { return { key: 'later', slot: 'later', label: 'Later' }; }

  async parkTo(card, dest) {
    let r;
    try { r = await this.plugin.store.park(card, dest.slot, dest.monday); }
    catch (e) { console.error('Fortnight: move failed', e); r = { ok: false, reason: 'error' }; }
    if (!r.ok && r.reason !== 'busy') {
      const reason = r.reason === 'due-sooner' && r.due
        ? `it's due ${dayLabel(r.due)} — put it on a day before then instead`
        : r.reason === 'repeats' ? REASON_LATER_REPEATS : why(r.reason);
      new Notice(`Fortnight: couldn't move "${card.text}" to ${dest.label}: ${reason}.`);
    }
    /* Tagged in its own note: say where, and offer to take it back. */
    if (r.ok && r.tagged) {
      const tag = this.plugin.settings.laterTag || '#later';
      undoNotice(`"${card.text}" is in Later — tagged ${tag} in ${card.path.replace(/\.md$/, '')}. `, async notice => {
        const back = await this.plugin.store.revert(card, r.after, r.before);
        if (notice && notice.hide) notice.hide();
        if (!back.ok) new Notice(`Fortnight: couldn't undo — the line changed in ${card.path}.`);
        await this.refresh(true);
      });
    }
    await this.refresh(true);
  }

  sendTo(card, dest) { return dest.date ? this.moveTo(card, dest.date) : this.parkTo(card, dest); }

  /* Drop: cancelled in its note, with Undo. */
  async dropCard(card) {
    let r;
    try { r = await this.plugin.store.drop(card); }
    catch (e) { console.error('Fortnight: drop failed', e); r = { ok: false, reason: 'error' }; }
    if (!r.ok) {
      if (r.reason !== 'busy') new Notice(`Fortnight: couldn't drop "${card.text}": ${why(r.reason)}.`);
    } else {
      undoNotice(`Dropped "${card.text}". `, async notice => {
        const back = await this.plugin.store.revert(card, r.after, r.before);
        if (notice && notice.hide) notice.hide();
        if (!back.ok) new Notice(`Fortnight: couldn't undo — the line changed in ${card.path}.`);
        await this.refresh(true);
      });
    }
    await this.refresh(true);
  }

  /* "+ Add a to-do": Enter writes it to the planner note with this place's
     ⏳ (or 🛫, or nothing for Later). */
  setDraft(key, value) { if (value) this.drafts.set(key, value); else this.drafts.delete(key); this.emit(); }

  async add(dest) {
    const text = this.drafts.get(dest.key) || '';
    if (!text.trim() || this.writing.has(dest.key)) return;
    /* The field is left alone while the write runs — not disabled or
       read-only, either of which takes focus (and a phone's keyboard) away.
       A second Enter waits on `writing`; anything typed meanwhile stays. */
    this.writing.add(dest.key);
    this.emit();
    let r;
    try { r = await this.plugin.store.add(dest.date ? { text, date: dest.date } : { text, slot: dest.slot, monday: dest.monday }); }
    catch (err) { console.error('Fortnight: add failed', err); r = { ok: false, reason: 'error' }; }
    this.writing.delete(dest.key);
    if (!r.ok) {
      this.emit();
      new Notice(`Fortnight: couldn't add that to-do (${r.reason === 'error' ? 'see the console' : r.reason}).`);
      return;
    }
    /* Only what was sent is cleared; anything typed since stays. */
    if (this.drafts.get(dest.key) === text) this.drafts.delete(dest.key);
    await this.refresh(true);
    /* Typed with a date the board doesn't reach (or into a note it doesn't
       read): written, but nothing appeared — say where it went. */
    if (r.raw && this.board && !H.boardHasRaw(this.board, r.raw)) {
      new Notice(H.addedNotice(r.raw, this.board, this.plugin.store.plannerPath()), 10000);
    }
  }

  /* ---- view toggles ---------------------------------------------------- */

  toggleNext() { this.nextOpen = !this.nextOpen; this.emit(); }
  toggleSlipped() { this.showAllSlipped = !this.showAllSlipped; this.emit(); }
  toggleDone(date) { if (this.openDone.has(date)) this.openDone.delete(date); else this.openDone.add(date); this.emit(); }
  pick(sel) { this.phoneSel = sel; this.emit(); }

  /* Which of the phone's tabs is showing: a date still open, 'nextWeek' or
     'later' — today if what it held has gone. */
  normaliseSel() {
    const board = this.board;
    const open = board.days.filter(d => !d.past);
    const s = this.phoneSel;
    if (!s || (s !== 'nextWeek' && s !== 'later' && !open.some(d => d.date === s))) this.phoneSel = board.today;
  }

  /* ---- moving by hand -------------------------------------------------- */

  /* Right-click: Obsidian's own menu of the days ahead, Next week and Later. */
  moveMenu(e, card) {
    const board = this.board;
    const menu = new Menu();
    for (const d of board.days.filter(x => !x.past)) {
      menu.addItem(i => i
        .setTitle(d.isToday ? `Today (${DOW[D.weekday(d.date)]})` : dayLabel(d.date))
        .setIcon('calendar')
        .setDisabled(d.date === card.date && !card.fromTray)
        .onClick(() => this.moveTo(card, d.date)));
    }
    if (card.source === 'tasks') {
      /* The same rule as the tap sheet (actionsFor in plan.js). */
      const can = actionsFor(card, board);
      menu.addSeparator();
      menu.addItem(i => i.setTitle('Next week (any day)').setIcon('calendar-range').setDisabled(!can.nextWeek).onClick(() => this.parkTo(card, this.nextDest(board))));
      menu.addItem(i => i.setTitle('Later').setIcon('inbox').setDisabled(!can.later).onClick(() => this.parkTo(card, this.laterDest())));
    }
    menu.showAtMouseEvent(e);
  }

  dragStart(card, e) {
    dragged = card;
    e.dataTransfer.setData(DRAG_TYPE, card.key);
    e.dataTransfer.effectAllowed = 'move';
  }
  dragEnd() { dragged = null; }
  canDrop(e) { return !!(e.dataTransfer && Array.from(e.dataTransfer.types || []).includes(DRAG_TYPE)); }
  drop(e, dest) {
    const card = dragged;
    dragged = null;
    /* Only what was picked up here: the type carries the card's key. */
    if (!card || e.dataTransfer.getData(DRAG_TYPE) !== card.key) return;
    e.preventDefault();
    if (dest.date && card.date === dest.date && !card.fromTray) return;
    if (!dest.date && card.slot === dest.slot && !card.date) return;
    this.sendTo(card, dest);
  }

  /* ---- the tap sheet --------------------------------------------------- */

  /* Where should this card go? Big targets for the usual answers, a 14-day
     picker for the rest, then Done / Open / Drop. */
  openSheet(card) {
    const returnFocus = this.captureFocus();
    this.sheet = { card, board: this.board, returnFocus, top: this.root.scrollTop, id: (this.sheet ? this.sheet.id : 0) + 1 };
    this.emit();
  }

  closeSheet() {
    if (!this.sheet) return;
    const back = this.sheet.returnFocus;
    this.sheet = null;
    this.emit();
    this.restoreFocus(back);
  }

  /* A sheet button: close, then act. */
  sheetAct(fn) { this.closeSheet(); fn(); }

  /* ---- Review today ---------------------------------------------------- */

  /* A full-pane panel over the board: each of today's open cards in turn,
     then a summary with a reflection and the exact text to be written.
     Nothing is written until Finish; Cancel leaves everything as it was. */
  async openReview() {
    if (this.stopped || this.review) return;
    if (!this.board) await this.refresh();
    if (this.stopped || this.review || !this.board) return;
    if (this.sheet) this.closeSheet();
    const board = this.board;
    const cards = reviewCards(board);
    const todayDay = board.days.find(d => d.date === board.today);
    /* Done today: every Tasks / Nudge card ticked today, wherever its plan
       day was (board.doneToday), and the practices ticked today. */
    const doneCards = Array.isArray(board.doneToday)
      ? board.doneToday.concat(todayDay ? todayDay.done.filter(c => c.source === 'practice') : [])
      : (todayDay ? todayDay.done : []);
    /* Where it will be written, with the exact heading — asked now, so the
       preview is the text and a bad folder shows before anything changes. */
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const rv = {
      board, cards, alreadyDone: doneCards.map(c => c.text), choices: new Map(), step: 0, reflection: '',
      time, target: { ok: true, heading: '## Review', path: '' }, finishing: false, top: this.root.scrollTop, moves: 0,
    };
    this.review = rv;
    this.emit();
    this.plugin.store.reviewTarget(board.today, time).then(t => { rv.target = t; if (this.review === rv) this.emit(); });
  }

  /* restore: give focus back to Review today, if focus was in the panel (or
     nowhere) — not if the reader has gone elsewhere since. */
  closeReview(restore = true) {
    if (!this.review) return;
    const a = this.doc().activeElement;
    const layer = this.root.querySelector('.fn-review');
    const had = !a || a === this.doc().body || (layer && layer.contains(a));
    this.review = null;
    this.emit();
    if (!restore || this.stopped || !had) return;
    const rb = this.focusable('review');
    if (rb) rb.focus({ preventScroll: true });
  }

  reviewWhere(c) {
    const board = this.review ? this.review.board : this.board;
    return c.kind === 'day' ? (c.date === D.addDays(board.today, 1) ? 'tomorrow' : dayLabel(c.date))
      : c.kind === 'nextWeek' ? 'next week' : 'Later';
  }

  /* What the choices add up to, as reviewText parts (before writing). */
  reviewParts() {
    const rv = this.review;
    const p = { done: rv.alreadyDone.slice(), moved: [], dropped: [], left: 0, reflection: rv.reflection };
    for (const card of rv.cards) {
      const c = rv.choices.get(card.key) || { kind: 'leave' };
      if (c.kind === 'done') p.done.push(card.text);
      else if (c.kind === 'drop') p.dropped.push(card.text);
      else if (c.kind === 'leave') p.left++;
      else p.moved.push([card.text, this.reviewWhere(c)]);
    }
    return p;
  }

  reviewPreview() {
    return reviewText(Object.assign({ heading: this.review.target.heading || '## Review' }, this.reviewParts()));
  }

  reviewChoose(card, c) { const rv = this.review; rv.choices.set(card.key, c); rv.step++; rv.moves++; this.emit(); }
  reviewBack() { const rv = this.review; if (rv.step > 0) { rv.step--; rv.moves++; this.emit(); } }
  reviewReflect(text) { this.review.reflection = text; this.emit(); }

  /* Apply each choice through the store (so every write keeps its usual
     guards), then write what ACTUALLY happened — a refused move counts as
     left open, and says so. */
  async finishReview() {
    const rv = this.review;
    if (!rv || rv.finishing || !rv.target.ok) return;
    rv.finishing = true;
    this.emit();
    const { board, cards, choices } = rv;
    const p = { done: rv.alreadyDone.slice(), moved: [], dropped: [], left: 0, reflection: rv.reflection };
    const failed = [];
    /* Bottom of each note first: ticking a 🔁 to-do inserts its next
       occurrence above it, which would shift every card below. The text
       keeps the order you reviewed in. */
    const order = cards.slice().sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : (b.line || 0) - (a.line || 0)));
    const outcome = new Map();
    const store = this.plugin.store;
    for (const card of order) {
      const c = choices.get(card.key) || { kind: 'leave' };
      let r = { ok: true };
      try {
        if (c.kind === 'done') r = await store.tick(card, board.today);
        else if (c.kind === 'day') r = await store.move(card, c.date);
        else if (c.kind === 'nextWeek') r = await store.park(card, 'nextWeek', board.nextWeek.start);
        else if (c.kind === 'later') r = await store.park(card, 'later');
        else if (c.kind === 'drop') r = await store.drop(card);
      } catch (e) { console.error('Fortnight: review step failed', e); r = { ok: false, reason: 'error' }; }
      outcome.set(card.key, r);
    }
    for (const card of cards) {
      const c = choices.get(card.key) || { kind: 'leave' };
      const r = outcome.get(card.key);
      if (!r.ok) { failed.push(card.text); p.left++; continue; }
      if (c.kind === 'done') p.done.push(card.text);
      else if (c.kind === 'drop') p.dropped.push(card.text);
      else if (c.kind === 'leave') p.left++;
      else p.moved.push([card.text, this.reviewWhere(c)]);
    }
    let w;
    try { w = await store.writeReview(board.today, p, rv.time, rv.target.heading); }
    catch (e) { console.error('Fortnight: review write failed', e); w = { ok: false }; }
    this.closeReview();
    const stayed = failed.length ? ` ${failed.length} couldn't be changed and stay open (they were edited meanwhile, or no longer match): ${failed.join(', ')}.` : '';
    if (w.ok) new Notice(`Fortnight: review added to ${w.path}.${stayed}`, 10000);
    else new Notice(`Fortnight: couldn't write the review (see the console). Your other choices were applied.${stayed}`, 10000);
    await this.refresh(true);
  }

  /* ---- the welcome ----------------------------------------------------- */

  /* The daily welcome: greeting → "Plan the week" / "Plan today" → the
     board, each fading into the next. A tap moves on at once. One stage
     counter that only moves forward: 0 greeting, 1 plan, 2 fading out,
     3 gone; taps and timers both just ask for the next stage, so a double
     tap can never skip the clean-up. */
  async showIntro() {
    if (this.stopped || this.intro) return;
    if (!this.board) await this.refresh();
    if (this.stopped || this.intro || !this.board) return;
    const now = new Date();
    const nowAt = { date: D.todayISO(now), hour: now.getHours() };
    const screens = introScreens(this.board, nowAt, this.plugin.settings);
    const intro = { nowAt, welcome: screens.welcome, plan: screens.plan, stage: -1, timer: null, frame: null, top: this.root.scrollTop };
    this.intro = intro;
    this.emit();
    /* Next frame, so the greeting fades in rather than appearing. */
    intro.frame = this.win().requestAnimationFrame(() => { intro.frame = null; this.introGo(0); });
  }

  introGo(n) {
    const intro = this.intro;
    if (!intro || n <= intro.stage) return;
    intro.stage = n;
    if (intro.timer != null) this.cancel(intro.timer);
    intro.timer = null;
    if (n === 0) intro.timer = this.later(() => this.introGo(1), WELCOME_MS);
    else if (n === 1) intro.timer = this.later(() => this.introGo(2), PLAN_MS);
    else if (n === 2) intro.timer = this.later(() => this.introGo(3), FADE_MS);
    else { this.introFinish(); return; }
    this.emit();
  }

  introNext() { if (this.intro) this.introGo(this.intro.stage + 1); }

  introFinish() {
    const intro = this.intro;
    if (!intro) return;
    if (intro.timer != null) this.cancel(intro.timer);
    if (intro.frame != null) this.win().cancelAnimationFrame(intro.frame);
    const a = this.doc().activeElement;
    const el = this.root.querySelector('.fn-intro');
    const had = !a || a === this.doc().body || (el && el.contains(a));
    this.intro = null;
    this.emit();
    /* Focus was on the welcome: on to the board's first control. */
    const rb = this.focusable('review');
    if (had && !this.stopped && rb) rb.focus({ preventScroll: true });
  }

  /* Is this board on screen? A tab behind another, or one closed while it
     loaded, has no layout (and nobody to greet). */
  visible() { return !this.stopped && this.root.isConnected && this.root.getClientRects().length > 0; }

  /* First open of the day: remember it at once (without redrawing), so a
     second tab or a reload doesn't greet you twice — but only once the
     welcome really shows, in a view that can be seen. A view opened hidden
     waits (relayout and every refresh ask again). */
  maybeWelcome() {
    if (!this.wantWelcome || !this.visible() || !this.board) return;
    const today = D.todayISO();
    this.wantWelcome = false;
    if (!shouldShowIntro(this.plugin.settings, today)) return;
    this.plugin.settings.lastWelcome = today;
    this.showIntro();
    if (this.plugin.saveData) this.plugin.saveData(this.plugin.settings);
  }
}

function mountBoard(view) { return new Board(view); }

module.exports = { mountBoard, Board, why };
