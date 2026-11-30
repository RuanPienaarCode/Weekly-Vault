/* What lies over the board: the tap sheet (where should this card go?),
   Review today (each of today's open cards in turn, then a summary), and the
   daily welcome. Each covers what is on screen even on a board scrolled down
   (top = the scroll position when it opened; its height follows the pane),
   and keeps Tab and Escape to itself while focus is inside it — never
   Obsidian-wide. Their state is the controller's (src/board.js). */
import React, { useLayoutEffect, useRef } from 'react';
import { Box } from '@chakra-ui/react';
import { MONO } from './theme';
import { useUI, edge, FLAT, thin, NUM, ground } from './App';

const D = require('../dates');
const { actionsFor } = require('../plan');
const { dayLabel, noteName } = require('./labels');

const { DOW, dayNum, short } = D;

/* Tab wraps inside el; focus that escaped comes back to the first control. */
function trapTab(e, el, selector) {
  const all = Array.from(el.querySelectorAll(selector));
  if (!all.length) return;
  const first = all[0], last = all[all.length - 1];
  const active = el.ownerDocument.activeElement;
  if (!el.contains(active)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
}

/* ---- the sheet's pieces, shared with Review ------------------------------- */

const shTitle = t => ({ ...thin(t.thin2, '26px', '32px'), letterSpacing: '-.02em', overflowWrap: 'anywhere' });
const shMeta = t => ({ fontSize: '13px', color: t.muted, margin: '4px 0 14px' });
const shH = t => ({ fontSize: '13px', fontWeight: 600, color: t.muted, margin: '18px 0 8px' });
/* In the sheet a disabled answer fades; Review leaves it as Obsidian draws it. */
const faded = sheet => (sheet ? { '&:disabled': { opacity: 0.38, cursor: 'default' } } : {});

function Label({ label, sub, row }) {
  const { t } = useUI();
  return (
    <>
      <Box as="span" className="fn-sh-label" css={{ fontSize: '17px', lineHeight: '22px', fontWeight: 500 }}>{label}</Box>
      {sub ? <Box as="span" className="fn-sh-sub" css={{ fontSize: '13px', lineHeight: '16px', color: t.muted, marginLeft: row ? '10px' : '0' }}>{sub}</Box> : null}
    </>
  );
}

/* The usual answers as big targets (from "Tactile"). */
function Big({ label, sub, ok, onClick, sheet }) {
  const { t } = useUI();
  return (
    <Box as="button" type="button" className="fn-sh-big" disabled={!ok} onClick={ok ? onClick : undefined}
      css={{
        ...FLAT, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: '2px', minHeight: '64px', height: 'auto',
        padding: '10px 14px', borderRadius: '14px', boxShadow: `inset 0 0 0 1px ${t.ring}`, textAlign: 'left',
        '&:hover, &:focus-visible': { background: t.hover }, ...faded(sheet),
      }}>
      <Label label={label} sub={sub} />
    </Box>
  );
}

function Grid({ children }) {
  return <Box className="fn-sh-grid" css={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>{children}</Box>;
}

/* Seven 44px targets where they fit: no column gaps (the buttons are
   transparent, so none shows), and on a 320px screen the grid leans into the
   sheet's side padding (7 x 44 = 308 > 288). */
function Picker({ days, today, current, ok, onPick, sheet }) {
  const { t, L } = useUI();
  return (
    <Box className="fn-picker" css={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '4px 0', ...(L.tiny ? { margin: '0 -10px' } : {}) }}>
      {days.map(date => {
        const can = ok(date);
        return (
          <Box as="button" type="button" key={date} className={['fn-pk', date === current ? 'is-current' : '', date === today ? 'is-today' : ''].filter(Boolean).join(' ')}
            aria-label={dayLabel(date)} disabled={!can} onClick={can ? () => onPick(date) : undefined}
            css={{
              ...FLAT, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '48px', height: 'auto', padding: '4px 0', borderRadius: '10px',
              ...(date === current ? { boxShadow: `inset 0 0 0 1px ${t.ring}` } : {}),
              '&:hover, &:focus-visible': { background: t.hover }, ...faded(sheet),
            }}>
            <Box as="span" className="fn-pk-dow" css={{ fontSize: '11px', lineHeight: '14px', fontWeight: 500, color: t.muted }}>{DOW[D.weekday(date)].slice(0, 2)}</Box>
            <Box as="span" className="fn-pk-num" css={{ ...thin(t.thin2, '20px', '24px'), ...NUM, ...(date === today ? { color: t.accent } : {}) }}>{dayNum(date)}</Box>
          </Box>
        );
      })}
    </Box>
  );
}

function Actions({ children }) {
  const { t } = useUI();
  return <Box className="fn-sh-actions" css={{ marginTop: '16px', ...edge(['top'], t.hair) }}>{children}</Box>;
}

function Row({ kind, label, sub, ok, onClick, sheet, last }) {
  const { t } = useUI();
  const color = kind === 'drop' ? t.drop : kind === 'cancel' ? t.muted : undefined;
  return (
    <Box as="button" type="button" className={'fn-sh-row' + (kind ? ` is-${kind}` : '')} disabled={!ok} onClick={ok ? onClick : undefined}
      css={{
        ...FLAT, display: 'flex', alignItems: 'center', width: '100%', minHeight: '48px', height: 'auto', ...edge(last ? [] : ['bottom'], t.hair),
        fontSize: '17px', textAlign: 'left', ...(color ? { color } : {}),
        ...(kind === 'done' ? { '& .fn-sh-label': { fontWeight: 600 } } : {}), ...faded(sheet),
      }}>
      {sub == null ? label : <Label label={label} sub={sub} row />}
    </Box>
  );
}

/* ---- the tap sheet ------------------------------------------------------- */

/* Big targets for the usual answers, a 14-day picker for the rest, then Done
   / Open / Drop. What doesn't apply to this kind of card is shown but
   disabled. */
export function Sheet() {
  const { ctl, t } = useUI();
  const { card, board, top } = ctl.sheet;
  const ref = useRef(null);
  useLayoutEffect(() => {
    const first = ref.current && ref.current.querySelector('button:not([disabled])');
    if (first) first.focus();
  }, []);
  const today = board.today;
  const tomorrow = D.addDays(today, 1);
  const can = actionsFor(card, board);
  const here = date => date === card.date && !card.fromTray;
  const dayName = date => (date === today ? 'Today' : dayLabel(date));
  const where = card.source === 'event' ? `Fixed event · ${dayName(card.date)}`
    : card.fromTray ? 'Practice · not placed yet'
    : card.date ? `${dayName(card.date)} · ${noteName(card.path)}`
    : `${card.slot === 'nextWeek' ? 'Next week' : 'Later'} · ${noteName(card.path)}`;
  const act = fn => () => ctl.sheetAct(fn);
  const days = board.days.filter(d => !d.past).map(d => d.date).concat(board.nextWeek.days.map(d => d.date)).slice(0, 14);
  const onKey = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); ctl.closeSheet(); return; }
    if (e.key === 'Tab') trapTab(e, ref.current, 'button:not([disabled])');
  };
  return (
    <Box className="fn-sheet-layer" onKeyDown={onKey} style={{ top: `${top}px` }} css={{ position: 'absolute', left: '0', right: '0', top: '0', height: '100%', zIndex: 6 }}>
      <Box className="fn-sheet-back" onClick={() => ctl.closeSheet()} css={{ position: 'absolute', top: '0', right: '0', bottom: '0', left: '0', background: 'rgba(0, 0, 0, .32)' }} />
      <Box ref={ref} className="fn-sheet" role="dialog" aria-modal="true" aria-label={card.text}
        css={{
          position: 'absolute', left: '0', right: '0', bottom: '0', maxWidth: '520px', margin: '0 auto', maxHeight: '88%', overflowY: 'auto',
          padding: '6px max(16px, calc(var(--safe-area-inset-right, 0px) + 8px)) max(24px, calc(var(--safe-area-inset-bottom, 0px) + 8px)) max(16px, calc(var(--safe-area-inset-left, 0px) + 8px))',
          borderRadius: '16px 16px 0 0', backgroundColor: t.paper, boxShadow: '0 -8px 32px rgba(0, 0, 0, .18)',
        }}>
        <Box className="fn-sh-grab" aria-hidden="true" css={{ width: '36px', height: '5px', margin: '0 auto 10px', borderRadius: '3px', background: t.hair }} />
        <Box className="fn-sh-title" css={shTitle(t)}>{card.text || '(untitled)'}</Box>
        <Box className="fn-sh-meta" css={shMeta(t)}>{where}</Box>
        <Grid>
          <Big sheet label="Today" sub={`${DOW[D.weekday(today)]} ${dayNum(today)}`} ok={can.day && !here(today)} onClick={act(() => ctl.moveTo(card, today))} />
          <Big sheet label="Tomorrow" sub={`${DOW[D.weekday(tomorrow)]} ${dayNum(tomorrow)}`} ok={can.day && !here(tomorrow)} onClick={act(() => ctl.moveTo(card, tomorrow))} />
          <Big sheet label="Next week" sub={`from ${short(board.nextWeek.start)}`} ok={can.nextWeek} onClick={act(() => ctl.parkTo(card, ctl.nextDest(board)))} />
          <Big sheet label="Later" sub={can.laterWhy === 'repeats' ? 'repeats' : 'no date'} ok={can.later} onClick={act(() => ctl.parkTo(card, ctl.laterDest()))} />
        </Grid>
        <Box className="fn-sh-h" css={shH(t)}>Pick a day</Box>
        <Picker sheet days={days} today={today} current={card.date} ok={date => can.day && !here(date)} onPick={date => ctl.sheetAct(() => ctl.moveTo(card, date))} />
        <Actions>
          <Row sheet kind="done" label="Done" sub="" ok={can.done} onClick={act(() => ctl.tick(card))} />
          <Row sheet label="Open note" sub="" ok={!!card.path} onClick={act(() => ctl.plugin.openTask(card.fromTray ? { path: card.path, line: 0 } : card))} />
          <Row sheet kind="drop" label="Drop" sub={can.dropWhy === 'repeats' ? 'repeats — tick it instead' : ''} ok={can.drop} onClick={act(() => ctl.dropCard(card))} />
          <Row sheet kind="cancel" label="Cancel" sub="" ok onClick={act(() => {})} last />
        </Actions>
      </Box>
    </Box>
  );
}

/* ---- figures (the welcome's plan and the review's summary) ---------------- */

function Stats({ stats, small }) {
  const { t } = useUI();
  return (
    <Box className="fn-stats" css={{ display: 'flex', width: '100%', ...edge(['top'], t.hair) }}>
      {stats.map((x, i) => (
        <Box key={x.label} className={'fn-stat' + (x.slip ? ' is-slip' : '')}
          css={{ flex: '1 1 0', display: 'flex', flexDirection: 'column', gap: '6px', padding: i ? '16px 20px 0 20px' : '16px 20px 0 0', ...edge(i ? ['left'] : [], t.hair) }}>
          <Box as="span" className="fn-snum" css={{ ...thin(t.thin, small || '64px', small ? (small === '44px' ? '48px' : '44px') : '64px'), letterSpacing: '-.04em', ...NUM, ...(x.slip ? { color: t.slip } : {}) }}>{String(x.n)}</Box>
          <Box as="span" className="fn-slabel" css={{ fontSize: '14px', fontWeight: 500, color: t.muted }}>{x.label}</Box>
        </Box>
      ))}
    </Box>
  );
}

function BigTitle({ children, review }) {
  const { t, L } = useUI();
  /* The narrow welcome keeps 48px: the old `.fn-intro-title.is-big` rule
     outranked its narrow media query. Only the review's title shrinks. */
  const size = L.narrow && review ? ['34px', '40px'] : ['48px', '52px'];
  return <Box className="fn-intro-title is-big" css={{ ...thin(t.thin, size[0], size[1]), letterSpacing: '-.025em', marginBottom: review ? '20px' : '36px' }}>{children}</Box>;
}

/* ---- Review today --------------------------------------------------------- */

export function Review() {
  const { ctl, t } = useUI();
  const rv = ctl.review;
  const ref = useRef(null);
  const summary = rv.step >= rv.cards.length;
  useLayoutEffect(() => {
    const first = ref.current && ref.current.querySelector('.fn-sh-big:not([disabled]), input, button.fn-rv-finish');
    if (first) first.focus();
  }, [rv, rv.moves, summary ? rv.target : null]);
  const onKey = e => {
    if (e.key === 'Escape') {
      /* An Escape that only cancels an IME composition isn't ours. */
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      e.preventDefault(); e.stopPropagation();
      /* Choices already made aren't thrown away by one stray Escape: the
         first moves to Cancel, a second (or a click) discards. */
      const cancel = ref.current.querySelector('.fn-rv-cancel');
      const toLose = rv.choices.size > 0 || rv.reflection.trim() !== '';
      if (toLose && cancel && ref.current.ownerDocument.activeElement !== cancel) { cancel.focus(); return; }
      ctl.closeReview();
      return;
    }
    if (e.key === 'Tab') trapTab(e, ref.current, 'button:not([disabled]), input');
  };
  const quiet = { ...FLAT, minHeight: '44px', height: 'auto', padding: '0 12px', color: t.muted, fontSize: '15px' };
  return (
    <Box ref={ref} className="fn-review" role="dialog" aria-modal="true" aria-label="Review today" onKeyDown={onKey} style={{ top: `${rv.top}px` }}
      css={{ position: 'absolute', top: '0', right: '0', left: '0', height: '100%', zIndex: 7, overflowY: 'auto', ...ground(t) }}>
      <Box className="fn-rv-inner"
        css={{ maxWidth: '560px', margin: '0 auto', padding: '20px max(20px, calc(var(--safe-area-inset-right, 0px) + 8px)) max(40px, calc(var(--safe-area-inset-bottom, 0px) + 16px)) max(20px, calc(var(--safe-area-inset-left, 0px) + 8px))' }}>
        <Box className="fn-rv-head" css={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
          <Box as="span" className="fn-rv-kicker" css={{ fontSize: '13px', fontWeight: 600, color: t.muted }}>Review today</Box>
          <Box as="button" type="button" className="fn-rv-cancel" onClick={() => ctl.closeReview()} css={quiet}>Cancel</Box>
        </Box>
        {summary ? <ReviewSummary quiet={quiet} /> : <ReviewCard card={rv.cards[rv.step]} />}
      </Box>
    </Box>
  );
}

function ReviewCard({ card }) {
  const { ctl, t } = useUI();
  const rv = ctl.review;
  const board = rv.board;
  const can = actionsFor(card, board);
  const titleId = `fn-rv-title-${rv.moves}`;
  const tomorrow = D.addDays(board.today, 1);
  const choose = c => () => ctl.reviewChoose(card, c);
  const days = board.days.filter(d => d.date > board.today).map(d => d.date).concat(board.nextWeek.days.map(d => d.date)).slice(0, 14);
  return (
    <>
      <Box className="fn-rv-prog" css={{ fontSize: '13px', fontWeight: 500, color: t.muted, ...NUM }}>{`${rv.step + 1} of ${rv.cards.length}`}</Box>
      <Box className="fn-rv-bar" css={{ height: '2px', margin: '8px 0 22px', background: t.hair }}>
        <Box className="fn-rv-fill" style={{ width: `${(rv.step / rv.cards.length) * 100}%` }} css={{ height: '2px', background: t.accent, transition: 'width .2s ease' }} />
      </Box>
      <Box className="fn-sh-title" id={titleId} css={shTitle(t)}>{card.text || '(untitled)'}</Box>
      <Box className="fn-sh-meta" css={shMeta(t)}>
        {`${card.date && card.date < board.today ? `Slipped from ${short(card.date)}` : 'Today'} · ${card.source === 'nudge' ? 'Nudge' : noteName(card.path)}`}
      </Box>
      {/* The choices belong to the card named above them: a screen reader
          hears "Done" as an answer about THIS to-do. */}
      <Box className="fn-rv-choices" role="group" aria-labelledby={titleId}>
        <Grid>
          <Big label="Done" sub="it happened" ok={can.done} onClick={choose({ kind: 'done' })} />
          <Big label="Tomorrow" sub={`${DOW[D.weekday(tomorrow)]} ${dayNum(tomorrow)}`} ok={can.day} onClick={choose({ kind: 'day', date: tomorrow })} />
          <Big label="Next week" sub={`from ${short(board.nextWeek.start)}`} ok={can.nextWeek} onClick={choose({ kind: 'nextWeek' })} />
          <Big label="Later" sub={can.laterWhy === 'repeats' ? 'repeats' : 'no date'} ok={can.later} onClick={choose({ kind: 'later' })} />
        </Grid>
        <Box className="fn-sh-h" css={shH(t)}>Pick a day</Box>
        <Picker days={days} today={null} current={null} ok={() => can.day} onPick={date => ctl.reviewChoose(card, { kind: 'day', date })} />
        <Actions>
          <Row kind="drop" label="Drop" sub={can.dropWhy === 'repeats' ? 'repeats — tick it instead' : ''} ok={can.drop} onClick={choose({ kind: 'drop' })} />
          <Row label="Leave it" sub="stays open, slips tomorrow" ok onClick={choose({ kind: 'leave' })} />
          {rv.step > 0 ? <Row kind="cancel" label="Back" ok onClick={() => ctl.reviewBack()} last /> : null}
        </Actions>
      </Box>
    </>
  );
}

function ReviewSummary({ quiet }) {
  const { ctl, t, L } = useUI();
  const rv = ctl.review;
  const p = ctl.reviewParts();
  const stats = [[p.done.length, 'done', false], [p.moved.length, 'moved', false], [p.dropped.length, 'dropped', true], [p.left, 'left open', false]]
    .map(([n, label, slip]) => ({ n, label, slip: slip && n > 0 }));
  /* Enter is the keyboard's Done: put the keyboard away so Finish is in
     view (a phone keyboard otherwise covers it), and leave focus on Finish —
     not on the page behind, where Tab would wander off. */
  const onKeyDown = e => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    const input = e.currentTarget;
    input.blur();
    const go = input.closest('.fn-rv-inner').querySelector('.fn-rv-finish:not([disabled])');
    if (go) go.focus();
  };
  return (
    <>
      <BigTitle review>{rv.cards.length ? 'That’s the day' : 'Nothing left open'}</BigTitle>
      <Stats stats={stats} small={L.narrow ? '40px' : null} />
      <Box className="fn-sh-h" css={shH(t)}>One line about today (optional)</Box>
      <Box as="input" type="text" className="fn-rv-input" placeholder="What went well, what didn’t…" aria-label="Reflection" maxLength={300} enterKeyHint="done"
        value={rv.reflection} onChange={e => ctl.reviewReflect(e.target.value)} onKeyDown={onKeyDown}
        css={{
          width: '100%', height: '44px', padding: '0 12px', borderWidth: '0', borderStyle: 'none', borderRadius: '10px', background: 'transparent',
          boxShadow: `inset 0 0 0 1px ${t.ring}`, color: t.ink, font: 'inherit', fontSize: '15px',
          '&:focus': { boxShadow: `inset 0 0 0 1.5px ${t.accent}`, outline: 'none' },
        }} />
      {rv.target.ok ? null : (
        <Box className="fn-rv-error" css={{ marginTop: '14px', padding: '10px 12px', borderRadius: '10px', boxShadow: `inset 0 0 0 1px ${t.slipRule}`, color: t.slip, fontSize: '13px' }}>
          The review folder in Fortnight’s settings names a note, not a folder. Fix it there — nothing has been changed.
        </Box>
      )}
      <Box className="fn-sh-h" css={shH(t)}>{rv.target.path ? `Will be added to ${rv.target.path}` : 'Will be added to today’s log'}</Box>
      <Box as="pre" className="fn-rv-preview"
        css={{ margin: '0', padding: '12px 14px', borderRadius: '10px', boxShadow: `inset 0 0 0 1px ${t.hair}`, background: t.hover, fontFamily: MONO, fontSize: '12.5px', lineHeight: '18px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        {ctl.reviewPreview()}
      </Box>
      <Box className="fn-rv-actions" css={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '12px', marginTop: '20px' }}>
        {rv.cards.length ? <Box as="button" type="button" className="fn-rv-back" onClick={() => ctl.reviewBack()} css={quiet}>Back</Box> : null}
        {/* Finish takes Fortnight's accent with paper-coloured text — not the
            host's .mod-cta purple, whose text measured 3.05:1 in dark mode. */}
        <Box as="button" type="button" className="fn-rv-finish mod-cta" disabled={!rv.target.ok || rv.finishing} onClick={() => ctl.finishReview()}
          css={{
            minHeight: '44px', padding: '0 20px', borderRadius: '999px', fontSize: '15px', fontWeight: 600, cursor: 'pointer',
            backgroundColor: t.accent, color: t.paper, boxShadow: 'none', '&:hover': { backgroundColor: t.accent }, '&:focus-visible': { outlineOffset: '2px' },
          }}>
          {rv.finishing ? 'Writing…' : 'Finish review'}
        </Box>
      </Box>
    </>
  );
}

/* ---- the daily welcome ----------------------------------------------------- */

/* role=status: announced politely. It takes focus so Escape / Enter / Space
   can dismiss it, and keeps it (Tab does nothing) until it is gone: the board
   underneath is covered, so tabbing into it would be tabbing into the dark. */
export function Intro() {
  const { ctl, t, L } = useUI();
  const intro = ctl.intro;
  const ref = useRef(null);
  useLayoutEffect(() => { if (ref.current) ref.current.focus(); }, []);
  const onKey = e => {
    if (e.key === 'Escape') ctl.introGo(3);
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ctl.introNext(); }
    else if (e.key === 'Tab') { e.preventDefault(); ref.current.focus(); }
  };
  const motion = '@media (prefers-reduced-motion: reduce)';
  /* Out first, then in (the delay equals the fade): the two layouts never
     sit on top of each other. */
  const screen = on => ({
    position: 'absolute', left: L.narrow ? '24px' : '64px', right: L.narrow ? '24px' : '64px', top: '50%',
    opacity: on ? 1 : 0, transform: on ? 'translateY(-50%)' : 'translateY(-50%) translateY(6px)',
    transition: 'opacity .45s ease, transform .45s ease', transitionDelay: on ? '.45s' : '0s', [motion]: { transition: 'none' },
  });
  const plan = intro.plan;
  return (
    <Box ref={ref} className={'fn-intro' + (intro.stage >= 2 ? ' is-out' : '')} role="status" aria-live="polite" tabIndex={-1} onClick={() => ctl.introNext()} onKeyDown={onKey}
      style={{ top: `${intro.top}px` }}
      css={{
        position: 'absolute', top: '0', right: '0', left: '0', height: '100%', zIndex: 5, padding: '24px', cursor: 'pointer',
        opacity: intro.stage >= 2 ? 0 : 1, pointerEvents: intro.stage >= 2 ? 'none' : 'auto', transition: 'opacity .45s ease', '&:focus': { outline: 'none' }, [motion]: { transition: 'none' },
        ...ground(t, '.2', '.14'),
      }}>
      <Box className={'fn-intro-screen is-welcome' + (intro.stage === 0 ? ' is-in' : '')}
        css={{ ...screen(intro.stage === 0), display: 'flex', ...(L.narrow ? { flexDirection: 'column', alignItems: 'flex-start', gap: '8px' } : { alignItems: 'flex-end', gap: '28px' }) }}>
        <Box as="span" className="fn-intro-num" css={{ ...thin(t.thin0, L.narrow ? '120px' : '200px', L.narrow ? '100px' : '150px'), letterSpacing: '-.06em', color: t.accent, marginLeft: '-10px', ...NUM }}>{intro.welcome.day}</Box>
        <Box className="fn-intro-words">
          <Box className="fn-intro-title" css={{ ...thin(t.thin, L.narrow ? '32px' : '40px', L.narrow ? '38px' : '46px'), letterSpacing: '-.025em' }}>{intro.welcome.title}</Box>
          <IntroSub>{intro.welcome.sub}</IntroSub>
        </Box>
      </Box>
      <Box className={'fn-intro-screen is-plan' + (intro.stage === 1 ? ' is-in' : '')} css={screen(intro.stage === 1)}>
        <BigTitle>{plan.title}</BigTitle>
        {plan.stats.length ? <Stats stats={plan.stats} small={L.narrow ? '44px' : null} /> : (
          <Box className="fn-stats" css={{ display: 'flex', width: '100%', ...edge(['top'], t.hair) }}><IntroSub>{plan.summary}</IntroSub></Box>
        )}
      </Box>
      <Box className="fn-intro-hint"
        css={{ position: 'absolute', bottom: 'max(24px, calc(var(--safe-area-inset-bottom, 0px) + 8px))', left: '0', right: '0', textAlign: 'center', fontSize: '12px', color: t.muted }}>
        Tap to skip
      </Box>
    </Box>
  );
}

function IntroSub({ children }) {
  const { t } = useUI();
  return <Box className="fn-intro-sub" css={{ fontSize: '17px', lineHeight: '24px', color: t.muted, marginTop: '6px', fontFamily: 'inherit' }}>{children}</Box>;
}

