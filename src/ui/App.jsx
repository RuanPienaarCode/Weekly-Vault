/* The Fortnight board on Chakra UI v3, in the Hairline look: a kicker and a
   thin date range with Review today and the Practices owed tray; this week's
   days as flat columns with hairline rules, Today pinned on the left, past
   days shrunk to a numeral; then Next week and Later. On a phone (or a pane
   under 640px) one day at a time, with a switcher along the top.

   Each element carries the rule src/styles.css held for it before the move,
   as a Chakra style object, with its colours from TONES (src/ui/theme.js) by
   mode. Everything shown comes from the controller (src/board.js); every
   action goes back to it. Class names starting `fn-` are hooks for the tests,
   the focus keeper and the stylesheet. */
import React, { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { Box } from '@chakra-ui/react';
import { TONES, accentTones, DISPLAY, INTERFACE } from './theme';
import { Sheet, Review, Intro } from './Overlays';

const { setIcon } = require('obsidian');
const D = require('../dates');
const { dayLabel, noteName, SLIPPED_PREVIEW } = require('./labels');

const { DOW, dayNum, short } = D;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const UI = createContext(null);
export function useUI() { return useContext(UI); }

/* The tones for the controller's mode and accent setting. */
function tonesFor(ctl) {
  const mode = ctl.dark ? 'dark' : 'light';
  const t = Object.assign({}, TONES[mode], accentTones(mode, ctl.plugin.settings.accent, ctl.accentFix));
  t.mode = mode;
  t.slipRule = `rgba(${t.orgb}, ${mode === 'dark' ? '.5' : '.55'})`;
  return t;
}

/* ---- small pieces shared with the overlays ------------------------------ */

/* Hairlines as longhands only: v3 can emit a `border` shorthand after the
   colour and reset it to currentColor. */
export function edge(sides, color, width = '1px', style = 'solid') {
  const out = {};
  for (const s of ['Top', 'Right', 'Bottom', 'Left']) {
    const on = sides.includes(s.toLowerCase());
    out[`border${s}Width`] = on ? width : '0';
    out[`border${s}Style`] = on ? style : 'none';
    if (on) out[`border${s}Color`] = color;
  }
  return out;
}
/* What every flat button resets of Obsidian's own button look. */
export const FLAT = { margin: '0', padding: '0', borderWidth: '0', borderStyle: 'none', borderRadius: '0', background: 'transparent', boxShadow: 'none', cursor: 'pointer' };
export const thin = (weight, size, line) => ({ fontFamily: DISPLAY, fontWeight: weight, fontSize: size, lineHeight: line });
export const NUM = { fontVariantNumeric: 'tabular-nums' };
export const NO_HOVER = '@media (hover: none)';

/* One of Obsidian's lucide icons, drawn by Obsidian itself (setIcon) into
   the element itself, as before the move: React renders no children there. */
export function useIcon(name) {
  const ref = useRef(null);
  useLayoutEffect(() => { if (ref.current) { ref.current.textContent = ''; setIcon(ref.current, name); } }, [name]);
  return ref;
}
export function Icon({ name, className, label, css }) {
  const ref = useIcon(name);
  return <Box as="span" ref={ref} className={className} aria-label={label} css={css} />;
}

/* The Tactile ground: paper with two soft washes — the accent from the
   top-left, a warm tint from the bottom-right. */
export const ground = (t, a = '.16', b = '.10') => ({
  backgroundColor: t.paper,
  backgroundImage: `radial-gradient(60% 45% at 6% 0%, hsla(${t.hsl}, ${a}), hsla(${t.hsl}, 0) 70%), radial-gradient(55% 45% at 100% 100%, rgba(${t.orgb}, ${b}), rgba(${t.orgb}, 0) 70%)`,
});

/* ---- the screen ---------------------------------------------------------- */

export function App({ ctl }) {
  const t = tonesFor(ctl);
  const L = ctl.layout();
  useLayoutEffect(() => { ctl.afterCommit(); });
  const board = ctl.board;
  return (
    <UI.Provider value={{ ctl, t, L, board }}>
      <Box className={`fn-app ${t.mode}`} style={{ '--fn-accent': t.accent }}
        css={{ color: t.ink, fontFamily: INTERFACE, fontSize: '15px', lineHeight: '20px', minHeight: '100%', ...ground(t) }}>
        {board ? (
          <Box className="fn-main" css={L.phone ? { paddingBottom: 'var(--view-bottom-spacing, 0px)', paddingLeft: 'var(--safe-area-inset-left, 0px)', paddingRight: 'var(--safe-area-inset-right, 0px)' } : {}}>
            <Top />
            {L.phone ? <Phone /> : (
              <Box className="fn-board" css={{ display: 'flex', alignItems: 'stretch', ...edge(['top'], t.hair), overflowX: 'auto', paddingBottom: '32px' }}>
                {board.days.map(d => <Day key={d.date} day={d} />)}
                <NextWeek />
                <Later />
              </Box>
            )}
          </Box>
        ) : null}
        {board && ctl.sheet ? <Sheet key={ctl.sheet.id} /> : null}
        {board && ctl.review ? <Review /> : null}
        {board && ctl.intro ? <Intro /> : null}
      </Box>
    </UI.Provider>
  );
}

/* ---- header: kicker, thin range, Review today, tray ---------------------- */

function Top() {
  const { ctl, t, L, board } = useUI();
  const problem = ctl.plugin.store.problems().includes('nudge');
  return (
    <Box className="fn-top" css={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: L.phone ? '10px' : '16px 48px', padding: L.phone ? '16px 16px 12px' : '28px 32px 24px' }}>
      <Box className="fn-titlebox">
        <Box className="fn-kicker" css={{ fontSize: '13px', fontWeight: 500, color: t.muted, marginBottom: '2px' }}>
          {board.weekStart > board.today ? 'Today, then the week' : 'This week'}
        </Box>
        <Box className="fn-range" css={{ ...thin(t.thin, L.phone ? '26px' : '34px', L.phone ? '32px' : '40px'), letterSpacing: '-.02em', ...NUM }}>
          {`${short(board.weekStart)} – ${short(D.addDays(board.weekStart, 6))}`}
        </Box>
      </Box>
      {/* Installed but unreadable: say so quietly, once, above the board. */}
      {problem ? <Box as="span" className="fn-problem" css={{ fontSize: '12px', color: t.muted }}>Nudge reminders could not be read — they are missing from this board.</Box> : null}
      <Box as="button" type="button" className="fn-reviewbtn" data-fn-focus="review" onClick={() => ctl.openReview()}
        css={{ ...FLAT, height: L.phone ? '44px' : '36px', padding: '0 16px', borderRadius: '999px', boxShadow: `inset 0 0 0 1px ${t.ring}`, fontSize: '14px', fontWeight: 500, '&:hover, &:focus-visible': { background: t.hover } }}>
        Review today
      </Box>
      {board.tray.length ? <Tray /> : null}
    </Box>
  );
}

/* Weekly practices still looking for a day, per Rhythm. One line that
   scrolls sideways, so many practices don't push the board down; the edge
   fades where more chips wait, and "+N" says how many. */
function Tray() {
  const { ctl, t, L, board } = useUI();
  const trayRef = useRef(null);
  const [hidden, setHidden] = useState(0);
  const count = () => {
    const card = trayRef.current;
    if (!card) return;
    const edgeX = card.getBoundingClientRect().right;
    setHidden(Array.from(card.children).filter(c => c.getBoundingClientRect().left > edgeX - 24).length);
  };
  useLayoutEffect(() => {
    const win = ctl.win();
    const f = win.requestAnimationFrame(count);
    return () => win.cancelAnimationFrame(f);
  });
  const muted = { fontSize: '13px', fontWeight: 500, color: t.muted };
  return (
    <Box className="fn-traywrap" css={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '12px', flex: L.phone ? '1 1 100%' : '1 1 320px', minWidth: '0', marginLeft: L.phone ? '0' : 'auto' }}>
      {L.phone ? null : <Box as="span" className="fn-traylabel" css={{ flex: 'none', whiteSpace: 'nowrap', ...muted, marginRight: '6px' }}>Practices owed</Box>}
      <Box ref={trayRef} className={'fn-tray' + (hidden ? ' has-more' : '')} onScroll={count}
        css={{
          display: 'flex', flexWrap: 'nowrap', alignItems: 'center', gap: '10px', minWidth: '0', overflowX: 'auto', scrollbarWidth: 'none', padding: '2px 0',
          '&::-webkit-scrollbar': { display: 'none' },
          ...(hidden ? { WebkitMaskImage: 'linear-gradient(to right, #000 calc(100% - 48px), transparent)', maskImage: 'linear-gradient(to right, #000 calc(100% - 48px), transparent)' } : {}),
        }}>
        {board.tray.map(tr => <Chip key={tr.name} tray={tr} />)}
      </Box>
      <Box as="span" className="fn-traymore" css={{ flex: 'none', ...muted, ...NUM }}>{hidden ? `+${hidden}` : ''}</Box>
    </Box>
  );
}

function Chip({ tray }) {
  const { ctl, t, L } = useUI();
  /* Drag a practice onto a day to promise it there, in Rhythm's log — or tap
     / press it and pick the day (the sheet has Open note too). */
  const pc = { key: `tray:${tray.name}`, source: 'practice', fromTray: true, text: tray.name, path: tray.path };
  const [dragging, setDragging] = useState(false);
  const drag = L.phone ? {} : {
    draggable: 'true',
    onDragStart: e => { ctl.dragStart(pc, e); setDragging(true); },
    onDragEnd: () => { ctl.dragEnd(); setDragging(false); },
    onContextMenu: e => { e.preventDefault(); ctl.moveMenu(e.nativeEvent, pc); },
  };
  return (
    <Box as="button" type="button" className={'fn-chip' + (dragging ? ' is-dragging' : '')} title={`Choose a day for ${tray.name}`} data-fn-focus={`chip:${tray.name}`}
      onClick={() => ctl.openSheet(pc)} {...drag}
      css={{
        ...FLAT, flex: 'none', display: 'inline-flex', alignItems: 'center', gap: '8px', height: L.phone ? '44px' : '36px', padding: '0 16px 0 12px', borderRadius: '999px',
        boxShadow: `inset 0 0 0 1px ${t.ring}`, fontSize: '14px', fontWeight: 500, cursor: 'grab', opacity: dragging ? 0.45 : 1,
        '&:hover': { background: t.hover },
        '&:hover .fn-grip, &:focus-visible .fn-grip': { opacity: 1 },
      }}>
      {/* A drag grip that only shows on hover or focus; a touch screen has no
          hover to reveal it (an iPad can still drag a chip); on the phone
          nothing drags, so there is no grip at all. */}
      {L.phone ? null : (
        <Box as="span" className="fn-grip" aria-hidden="true"
          css={{ width: '6px', height: '12px', opacity: 0, backgroundImage: `radial-gradient(circle, ${t.muted} 1px, transparent 1.2px)`, backgroundSize: '3px 4px', transition: 'opacity .12s', [NO_HOVER]: { opacity: 1 } }} />
      )}
      <span>{tray.name}</span>
      <Box as="span" className="fn-chip-n" css={{ fontWeight: 400, color: t.muted }}>{tray.target > 1 ? `${tray.need} of ${tray.target} left` : 'to place'}</Box>
    </Box>
  );
}

/* ---- columns --------------------------------------------------------------- */

/* A column cards can be dropped on. The highlight is a tint LAID OVER the
   column, never its background colour: the pinned Today column must stay
   opaque while days scroll under. */
function Column({ dest, className, colKey, css, children }) {
  const { ctl, t, L } = useUI();
  const [over, setOver] = useState(false);
  const drop = L.phone ? {} : {
    onDragOver: e => { if (!ctl.canDrop(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (!over) setOver(true); },
    onDragLeave: e => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); },
    onDrop: e => { setOver(false); ctl.drop(e, dest); },
  };
  const tint = over ? { backgroundImage: `linear-gradient(hsla(${t.hsl}, .08), hsla(${t.hsl}, .08))`, boxShadow: `inset 0 0 0 2px hsla(${t.hsl}, .45)` } : {};
  return (
    <Box className={'fn-col' + (className ? ' ' + className : '') + (over ? ' is-drop' : '')} data-fn-col={colKey} {...drop} css={{ ...css, ...tint }}>
      {children}
    </Box>
  );
}

/* The column box for a day, Next week or Later, wide or in the phone body. */
function colCss(t, L, kind) {
  if (L.phone) return { flex: 'none', position: 'static', width: 'auto', padding: '0 16px 24px', ...edge(kind === 'nextweek' ? ['top'] : [], t.hair), background: 'transparent' };
  const base = { flex: 'none', width: '204px', padding: '0 20px 24px', ...edge(['right'], t.hair) };
  if (kind === 'today') {
    if (L.mid) return { ...base, position: 'static', width: '300px', padding: '0 20px 24px 24px', backgroundColor: t.paper, backgroundImage: `radial-gradient(90% 40% at 10% 0%, hsla(${t.hsl}, .16), hsla(${t.hsl}, 0) 70%)` };
    /* Pinned on the left while the week scrolls, with its own copy of the
       accent wash so it doesn't cut a hard edge in the ground. */
    return { ...base, position: 'sticky', left: '0', zIndex: 2, width: '360px', padding: '0 28px 24px 32px', backgroundColor: t.paper, backgroundImage: `radial-gradient(90% 40% at 10% 0%, hsla(${t.hsl}, .16), hsla(${t.hsl}, 0) 70%)` };
  }
  if (kind === 'next') return { ...base, width: '240px' };
  if (kind === 'later') return { ...base, width: '260px' };
  if (kind === 'lead') return { ...base, ...edge(['right'], t.hair, '3px', 'double') };
  return base;
}

function headCss(t, L, today) {
  return {
    height: L.phone ? 'auto' : '132px', paddingTop: L.phone ? '16px' : '0', display: 'flex', paddingBottom: '14px', ...edge(['bottom'], t.hair), marginBottom: '4px',
    ...(today ? { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'flex-start', gap: '16px' } : { flexDirection: 'column', justifyContent: 'flex-end' }),
  };
}

const dowLine = t => ({ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: '10px', fontSize: '13px', fontWeight: 500, color: t.muted });

function Daily({ day }) {
  const { t } = useUI();
  if (!day.dailyCount) return null;
  return (
    <Box as="span" className="fn-daily" title={`${day.dailyCount} daily practices in Rhythm`} css={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: 500, color: t.muted }}>
      <Icon className="fn-ic" name="sun" />
      <span>{`${day.dailyCount} daily`}</span>
    </Box>
  );
}

function Day({ day, nextWeek }) {
  const { ctl, t, L, board } = useUI();
  const lead = day.date < board.weekStart && !day.past;
  if (day.past) {
    /* A day gone by: a thin numeral. What was left open has moved up into
       Slipped. */
    return (
      <Box className="fn-col is-past" data-fn-col={day.date}
        css={{ flex: 'none', ...edge(['right'], t.hair), width: '64px', padding: '74px 0 0', display: 'flex', flexDirection: 'column', alignItems: 'center', color: t.muted }}>
        <Box as="span" className="fn-pastnum" css={{ ...thin(t.thin2, '28px', '32px'), letterSpacing: '-.02em', color: t.ink }}>{dayNum(day.date)}</Box>
        <Box as="span" className="fn-pastdow" css={{ fontSize: '12px', fontWeight: 500, marginTop: '2px' }}>{DOW[D.weekday(day.date)]}</Box>
        {day.done.length ? <Box as="span" className="fn-pastdone" css={{ fontSize: '12px', fontWeight: 500, marginTop: '28px' }}>{`${day.done.length} done`}</Box> : null}
      </Box>
    );
  }
  const kind = day.isToday ? 'today' : lead ? 'lead' : nextWeek ? 'nextweek' : 'day';
  const cls = (day.isToday ? 'is-today' : '') + (lead ? ' is-lead' : '') + (nextWeek ? ' is-nextweek' : '');
  return (
    <Column dest={ctl.dayDest(day.date)} colKey={day.date} className={cls.trim()} css={colCss(t, L, kind)}>
      {/* Hairline: the date's numeral carries the column — today's large and
          in the accent colour. */}
      <Box className={'fn-head' + (day.isToday ? ' is-today' : '')} css={headCss(t, L, day.isToday)}>
        {/* Today's numeral stays 120px on any desktop width: the old
            stylesheet's narrower-pane size came before its base rule and
            never applied, so that is the look being kept. */}
        {day.isToday ? (
          <>
            <Box as="span" className="fn-bignum" css={{ ...thin(t.thin, L.phone ? '96px' : '120px', L.phone ? '80px' : '96px'), letterSpacing: '-.05em', color: t.accent, marginLeft: '-6px', ...NUM }}>{dayNum(day.date)}</Box>
            <Box className="fn-todaylabels" css={{ display: 'flex', flexDirection: 'column', gap: '2px', paddingBottom: '2px' }}>
              <Box as="strong" css={{ fontWeight: 600 }}>Today</Box>
              <Box as="span" css={{ color: t.muted }}>{DAYS[D.weekday(day.date)]}</Box>
              <Daily day={day} />
            </Box>
          </>
        ) : (
          <>
            <Box as="span" className="fn-num" css={{ ...thin(t.thin, '56px', '56px'), letterSpacing: '-.035em', ...NUM }}>{dayNum(day.date)}</Box>
            <Box className="fn-dowline" css={dowLine(t)}>
              <span>{DOW[D.weekday(day.date)]}</span>
              <Daily day={day} />
            </Box>
          </>
        )}
      </Box>
      {day.isToday && board.slipped.length ? <Slipped /> : null}
      <Box className="fn-card">
        {day.cards.length
          ? <List label={dayLabel(day.date)} cards={day.cards} />
          : <Empty text={day.done.length ? 'All done' : 'Nothing planned'} />}
        <Add dest={ctl.dayDest(day.date)} />
        <DoneGroup day={day} />
      </Box>
    </Column>
  );
}

function Empty({ text }) {
  const { t } = useUI();
  return <Box className="fn-empty-day" css={{ fontSize: '13px', color: t.muted, padding: '14px 0' }}>{text}</Box>;
}

function Subhead({ children }) {
  const { t } = useUI();
  return <Box className="fn-subhead" css={{ fontSize: '13px', lineHeight: '16px', fontWeight: 600, color: t.muted, padding: '16px 0 6px' }}>{children}</Box>;
}

/* A toggle under a list: Show all / Show 7 days (ink) or Done · n (muted). */
function Toggle({ className, focus, expanded, onClick, children }) {
  const { t } = useUI();
  const more = className === 'fn-more';
  return (
    <Box as="button" type="button" className={className} data-fn-focus={focus} aria-expanded={expanded == null ? undefined : String(expanded)} onClick={onClick}
      css={{
        ...FLAT, display: 'flex', alignItems: 'center', gap: '6px', width: '100%', height: 'auto', minHeight: '44px', ...edge(['top'], t.hair),
        fontSize: '13px', fontWeight: 500, textAlign: 'left', color: more ? t.ink : t.muted,
        ...(more
          ? { '&:hover, &:focus-visible': { textDecoration: 'underline', textDecorationColor: t.accent, textUnderlineOffset: '4px' } }
          : { '&:hover': { color: t.ink } }),
      }}>
      {children}
    </Box>
  );
}

/* What you got through: collapsed under the day, a tap to open. */
function DoneGroup({ day }) {
  const { ctl } = useUI();
  if (!day.done.length) return null;
  const open = ctl.openDone.has(day.date);
  return (
    <>
      <Toggle className="fn-done" focus={`done:${day.date}`} expanded={open} onClick={() => ctl.toggleDone(day.date)}>{`Done · ${day.done.length}`}</Toggle>
      {open ? <List className="fn-donelist" label={`Done, ${dayLabel(day.date)}`} cards={day.done} /> : null}
    </>
  );
}

/* Still open from a day gone by: oldest first, a few at a time. */
function Slipped() {
  const { ctl, t, board } = useUI();
  const all = board.slipped;
  const shown = ctl.showAllSlipped ? all : all.slice(0, SLIPPED_PREVIEW);
  return (
    <>
      <Box className="fn-gh fn-gh-slip" css={{ fontSize: '13px', lineHeight: '16px', fontWeight: 600, padding: '20px 0 8px', color: t.slip, ...edge(['bottom'], t.slipRule) }}>{`Slipped · ${all.length}`}</Box>
      <Box className="fn-card fn-slipcard" css={{ marginBottom: '12px' }}>
        <List label="Slipped" cards={shown} slipped />
        {all.length > SLIPPED_PREVIEW ? (
          <Toggle className="fn-more" focus="slipMore" onClick={() => ctl.toggleSlipped()}>{ctl.showAllSlipped ? 'Show fewer' : `Show all ${all.length}`}</Toggle>
        ) : null}
      </Box>
    </>
  );
}

/* Next week: "any day" cards, a line per day saying how much is there, and a
   button to open it out into its seven days. On a phone the Next tab always
   shows the days: no toggle. */
function NextWeek({ open }) {
  const { ctl, t, L, board } = useUI();
  const nw = board.nextWeek;
  const days = open || ctl.nextOpen;
  return (
    <>
      <Column dest={ctl.nextDest(board)} colKey="nextWeek" className="fn-next" css={colCss(t, L, 'next')}>
        <Box className="fn-head" css={headCss(t, L, false)}>
          <Box as="span" className="fn-coltitle" css={{ ...thin(t.thin, '34px', '40px'), letterSpacing: '-.02em' }}>Next week</Box>
          <Box className="fn-dowline" css={dowLine(t)}>{`${short(nw.start)} – ${short(D.addDays(nw.start, 6))}`}</Box>
        </Box>
        <Box className="fn-card">
          <Subhead>{nw.anyDay.length ? `Any day · ${nw.anyDay.length}` : 'Any day'}</Subhead>
          {nw.anyDay.length ? <List label="Next week, any day" cards={nw.anyDay} /> : null}
          {/* (The old `.fn-nd:first-of-type` top margin never matched — the
              subhead is the first div — so none is drawn here either.) */}
          {days ? null : nw.days.map(d => (
            <Box key={d.date} className="fn-nd" css={{ display: 'flex', alignItems: 'center', gap: '10px', height: '30px', fontSize: '13px' }}>
              <Box as="span" className="fn-nd-dow" css={{ width: '52px', color: t.muted, ...NUM }}>{`${DOW[D.weekday(d.date)]} ${dayNum(d.date)}`}</Box>
              <Box as="span" className="fn-nd-dots" css={{ flex: '1 1 auto', display: 'flex', gap: '5px' }}>
                {d.cards.slice(0, 6).map((c, j) => (
                  <Box as="i" key={j} className={c.source === 'event' ? 'is-event' : ''}
                    css={c.source === 'event'
                      ? { width: '6px', height: '6px', background: 'transparent', boxShadow: `inset 0 0 0 1.25px ${t.ink}`, borderRadius: '1px' }
                      : { width: '6px', height: '6px', borderRadius: '50%', background: t.ink }} />
                ))}
              </Box>
              <Box as="span" className="fn-nd-n" css={{ color: t.muted, ...NUM }}>{d.cards.length ? String(d.cards.length) : ''}</Box>
            </Box>
          ))}
          <Add dest={ctl.nextDest(board)} />
          {L.phone ? null : (
            <Toggle className="fn-more" focus="nextToggle" expanded={ctl.nextOpen} onClick={() => ctl.toggleNext()}>{ctl.nextOpen ? 'Hide the days' : 'Show 7 days'}</Toggle>
          )}
        </Box>
      </Column>
      {days ? nw.days.map(d => <Day key={d.date} day={Object.assign({ past: false, isToday: false }, d)} nextWeek />) : null}
    </>
  );
}

/* Later: undated to-dos waiting for a week. */
function Later() {
  const { ctl, t, L, board } = useUI();
  const own = board.later.filter(c => !c.tagged);
  const tagged = board.later.filter(c => c.tagged);
  const tag = ctl.plugin.settings.laterTag || '#later';
  return (
    <Column dest={ctl.laterDest()} colKey="later" className="fn-later" css={colCss(t, L, 'later')}>
      <Box className="fn-head" css={headCss(t, L, false)}>
        <Box as="span" className="fn-coltitle" css={{ ...thin(t.thin, '34px', '40px'), letterSpacing: '-.02em' }}>Later</Box>
        <Box className="fn-dowline" css={dowLine(t)}>{board.later.length ? `${board.later.length} parked · no date` : 'Drop here to park without a date'}</Box>
      </Box>
      <Box className="fn-card">
        {board.later.length ? null : <Empty text="Nothing parked" />}
        {own.length ? (
          <>
            {tagged.length ? <Subhead>{`Planner note · ${own.length}`}</Subhead> : null}
            <List label="Later" cards={own} />
          </>
        ) : null}
        {tagged.length ? (
          <>
            <Subhead>{`Tagged ${tag} · ${tagged.length}`}</Subhead>
            <List label={`Later, tagged ${tag}`} cards={tagged} />
          </>
        ) : null}
        <Add dest={ctl.laterDest()} />
      </Box>
    </Column>
  );
}

/* ---- cards ------------------------------------------------------------------ */

function List({ cards, label, slipped, className }) {
  const { t } = useUI();
  return (
    <Box as="ul" className={'fn-list' + (className ? ' ' + className : '')} aria-label={label}
      css={{ listStyle: 'none', margin: '0', padding: '0', '& > li + li': edge(['top'], t.hair) }}>
      {cards.map(c => <Card key={c.key} card={c} slipped={slipped} />)}
    </Box>
  );
}

function Card({ card, slipped }) {
  const { ctl, t, L, board } = useUI();
  const moreRef = useIcon('more-horizontal');
  const [dragging, setDragging] = useState(false);
  const event = card.source === 'event';
  const ticking = ctl.ticking.has(card.key);
  const drag = !card.done && !L.phone && !event ? {
    draggable: 'true',
    onDragStart: e => { ctl.dragStart(card, e); setDragging(true); },
    onDragEnd: () => { ctl.dragEnd(); setDragging(false); },
    onContextMenu: e => { e.preventDefault(); ctl.moveMenu(e.nativeEvent, card); },
  } : {};
  /* A due date only earns a label when it adds something: a deadline-only
     card, or a planned card due on another day. On its due day a
     deadline-only card just says so; a planned card due later says when. */
  const showDue = card.due && (card.deadlineOnly || card.due !== card.date || slipped);
  const dueText = card.deadlineOnly ? 'Deadline'
    : card.due === board.today ? 'Due today' : D.isDate(card.due) ? `Due ${DOW[D.weekday(card.due)]} ${dayNum(card.due)}` : `Due ${card.due}`;
  const dueNow = showDue && card.due <= board.today;
  const metaSpan = { display: 'inline-flex', alignItems: 'center', gap: '4px' };
  return (
    <Box as="li" className={[`is-${card.source}`, slipped ? 'is-slipped' : '', card.done ? 'is-done' : ''].filter(Boolean).join(' ')}
      css={{
        display: 'flex', alignItems: 'flex-start', position: 'relative',
        '&:hover, &:focus-within': { background: t.hover },
        '&:hover > .fn-cardmore, &:focus-within > .fn-cardmore': { opacity: 1 },
        '&:hover .fn-lock, &:focus-within .fn-lock': { opacity: 1 },
      }}>
      {/* The tick sits beside the row, not inside it: a button can't hold a
          button. Events are fixed, done cards are done. It is marked busy,
          not disabled: a disabled button gives up keyboard focus. */}
      {!event && !card.done ? (
        <Box as="button" type="button" className={'fn-tick' + (ticking ? ' is-ticking' : '')} aria-label={`Mark "${card.text}" done`} aria-disabled={ticking ? 'true' : undefined}
          data-fn-focus={`tick:${card.key}`} onClick={e => { e.stopPropagation(); ctl.tick(card); }}
          css={{
            ...FLAT, flex: 'none', display: 'flex', alignItems: 'flex-start', width: '44px', height: '44px', margin: '0 0 0 -14px', padding: '12px 0 0 14px',
            '&:hover .fn-ring, &:focus-visible .fn-ring': { boxShadow: `inset 0 0 0 1.5px ${t.accent}` },
            '&.is-ticking .fn-ring, &.is-ticking:hover .fn-ring, &.is-ticking:focus-visible .fn-ring': { backgroundColor: t.accent, boxShadow: 'none' },
          }}>
          <Box as="span" className="fn-ring"
            css={{ display: 'block', width: '18px', height: '18px', borderRadius: '50%', boxShadow: `inset 0 0 0 1.25px ${t.ring}`, transition: 'box-shadow .12s, background-color .12s' }} />
        </Box>
      ) : null}
      <Box as="button" type="button" className={'fn-row' + (dragging ? ' is-dragging' : '')} title={`Open in ${card.path}`} data-fn-focus={`row:${card.key}`}
        onClick={() => (L.phone ? ctl.openSheet(card) : ctl.plugin.openTask(card))} {...drag}
        css={{ ...FLAT, flex: '1 1 auto', minWidth: '0', display: 'flex', alignItems: 'flex-start', height: 'auto', minHeight: '44px', textAlign: 'left', cursor: drag.draggable ? 'grab' : 'pointer', opacity: dragging ? 0.45 : 1 }}>
        {/* A fixed appointment: time in front, a lock — it can't be dragged. */}
        {event ? (
          <Box as="span" className={'fn-evtime' + (card.time ? '' : ' is-allday')}
            css={card.time
              ? { flex: 'none', width: '58px', paddingTop: '10px', ...thin(t.thin, '20px', '24px'), letterSpacing: '-.02em', ...NUM }
              : { flex: 'none', width: '58px', fontFamily: INTERFACE, fontWeight: 500, fontSize: '12px', lineHeight: '16px', color: t.muted, paddingTop: '14px', letterSpacing: '0', ...NUM }}>
            {card.time || 'All day'}
          </Box>
        ) : null}
        <Box className="fn-body" css={{ flex: '1 1 auto', minWidth: '0', display: 'block', padding: '12px 0 11px' }}>
          <Box as="span" className="fn-title"
            css={{ display: 'block', fontSize: '15px', lineHeight: '20px', fontWeight: 400, whiteSpace: 'normal', wordBreak: 'break-word', overflowWrap: 'anywhere', ...(card.done ? { color: t.muted, textDecoration: 'line-through' } : {}) }}>
            {card.text || '(untitled)'}
          </Box>
          <Box className="fn-meta" css={{ display: 'flex', flexWrap: 'wrap', gap: '3px 10px', marginTop: '4px', fontSize: '12px', lineHeight: '16px', fontWeight: 500, color: t.muted }}>
            {slipped ? <Box as="span" className="fn-slip-from" css={{ ...metaSpan, color: t.slip, fontWeight: 600 }}>{`from ${dayLabel(card.date)}`}</Box> : null}
            {card.time && !event ? <Box as="span" className="fn-time" css={{ ...metaSpan, color: t.ink, ...NUM }}>{card.time}</Box> : null}
            {showDue ? (
              <Box as="span" className={['fn-due', dueNow ? 'is-now' : '', card.deadlineOnly ? 'is-deadline' : ''].filter(Boolean).join(' ')}
                css={{
                  ...metaSpan, fontWeight: 600, color: dueNow || card.deadlineOnly ? t.slip : t.ink,
                  ...(card.deadlineOnly ? { padding: '0 7px', borderRadius: '999px', boxShadow: `inset 0 0 0 1px ${t.slipRule}` } : {}),
                }}>
                {dueText}
              </Box>
            ) : null}
            {event || card.source === 'practice' ? (
              <Box as="span" className="fn-from fn-rhythm" css={metaSpan}>
                {card.source === 'practice' ? <Icon className="fn-ic" name="repeat" /> : null}
                <span>{card.area || 'Rhythm'}</span>
              </Box>
            ) : card.source === 'nudge' ? (
              <Box as="span" className="fn-from fn-nudge" aria-label="Nudge reminder" css={metaSpan}>
                <Icon className="fn-ic" name="bell" />
                <span>Nudge</span>
              </Box>
            ) : (
              /* Tagged into Later from elsewhere: the folder too, so you know
                 which project it came from. */
              <Box as="span" className="fn-from" css={metaSpan}>{card.tagged ? card.path.replace(/\.md$/, '') : noteName(card.path)}</Box>
            )}
          </Box>
        </Box>
        {event ? (
          <Icon className="fn-ic fn-lock" name="lock" label="Fixed event" css={{ flex: 'none', padding: '14px 0 0 6px', color: t.muted, opacity: 0, transition: 'opacity .12s' }} />
        ) : null}
      </Box>
      {/* The way to move a card without a mouse or a long press: a button
          that opens the same sheet a phone tap does. It stays out of sight
          until the card is hovered or has focus; a touch screen can't hover,
          so there it stays, at full tap size. (On a phone the row itself
          opens the sheet.) */}
      {L.phone ? null : (
        <Box as="button" type="button" ref={moreRef} className="fn-cardmore" aria-label={`More actions for "${card.text || '(untitled)'}"`} title="More actions" data-fn-focus={`more:${card.key}`}
          onClick={e => { e.stopPropagation(); ctl.openSheet(card); }}
          css={{
            ...FLAT, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '24px', height: '44px', color: t.muted, fontSize: '16px', lineHeight: '1',
            opacity: 0, transition: 'opacity .12s', '& svg': { width: '16px', height: '16px' }, '&:hover': { color: t.ink }, '&:focus-visible': { opacity: 1 },
            [NO_HOVER]: { opacity: 1, width: '44px' },
          }} />
      )}
    </Box>
  );
}

/* "+ Add a to-do": Enter writes it to the planner note, already placed. */
function Add({ dest }) {
  const { ctl, t } = useUI();
  const [focused, setFocused] = useState(false);
  const value = ctl.drafts.get(dest.key) || '';
  const onKeyDown = e => {
    if (e.key === 'Escape') { ctl.setDraft(dest.key, ''); e.currentTarget.blur(); return; }
    /* keyCode 229: WebKit's Enter that only confirms an IME word. */
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    ctl.add(dest);
  };
  return (
    <Box className={'fn-addrow' + (focused ? ' is-focused' : '')}
      css={{ display: 'flex', alignItems: 'center', gap: '12px', minHeight: '44px', paddingLeft: '2px', ...edge(['top'], t.hair), color: t.muted, ...(focused ? { boxShadow: `inset 0 -1px 0 ${t.accent}` } : {}) }}>
      <Icon className="fn-ic fn-add-ic" name="plus" css={{ display: 'inline-flex', color: t.accent, '& svg': { width: '16px', height: '16px' } }} />
      <Box as="input" type="text" className="fn-addinput" placeholder="Add a to-do" aria-label={`Add a to-do: ${dest.label}`} enterKeyHint="done"
        aria-busy={ctl.writing.has(dest.key) ? 'true' : undefined} data-fn-focus={`add:${dest.key}`}
        value={value} onChange={e => ctl.setDraft(dest.key, e.target.value)} onKeyDown={onKeyDown}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        css={{
          flex: '1 1 auto', minWidth: '0', height: '44px', padding: '0', borderWidth: '0', borderStyle: 'none', borderRadius: '0', background: 'transparent', boxShadow: 'none',
          color: t.ink, font: 'inherit', fontSize: '14px',
          '&:focus': { boxShadow: 'none', outline: 'none' }, '&::placeholder': { color: t.muted, opacity: 1 },
        }} />
    </Box>
  );
}

/* ---- phone --------------------------------------------------------------- */

/* One day at a time: a row of thin numerals to switch, then Next and Later;
   the chosen day as a single full-width column. */
function Phone() {
  const { ctl, t, board } = useUI();
  const swRef = useRef(null);
  const open = board.days.filter(d => !d.past);
  const sel = ctl.phoneSel;
  /* Centre the chosen day in the switcher — scrolling the switcher only,
     never the pane (scrollIntoView would jump the whole view). */
  useLayoutEffect(() => {
    const sw = swRef.current;
    const on = sw && sw.querySelector('.is-on');
    if (on) sw.scrollLeft = Math.max(0, on.offsetLeft - (sw.clientWidth - on.offsetWidth) / 2);
  }, [sel]);
  const cards = n => `${n} ${n === 1 ? 'card' : 'cards'}`;
  const tab = (key, label, num, count, name) => {
    const on = sel === key;
    return (
      <Box as="button" type="button" key={key} className={'fn-sw' + (on ? ' is-on' : '')} aria-label={name} aria-current={on ? 'true' : undefined} data-fn-focus={`sw:${key}`}
        onClick={() => ctl.pick(key)}
        css={{
          ...FLAT, position: 'relative', flex: '0 0 auto', minWidth: '52px', height: '60px', padding: '0 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
          ...(on ? { '&::after': { content: '""', position: 'absolute', left: '12px', right: '12px', bottom: '-1px', height: '2px', background: t.accent } } : {}),
        }}>
        <Box as="span" className="fn-swl" css={{ fontSize: '12px', lineHeight: '14px', fontWeight: 500, color: t.muted }}>{label}</Box>
        <Box as="span" className="fn-swn" css={{ ...thin(t.thin2, '24px', '28px'), ...NUM, ...(on ? { color: t.accent } : {}) }}>{num}</Box>
        {count ? <Box as="span" className="fn-swc" css={{ position: 'absolute', top: '6px', right: '4px', fontSize: '11px', fontWeight: 600, color: t.muted }}>{String(count)}</Box> : null}
      </Box>
    );
  };
  return (
    <>
      <Box ref={swRef} className="fn-switch" role="group" aria-label="Day"
        css={{ display: 'flex', overflowX: 'auto', scrollbarWidth: 'none', ...edge(['top', 'bottom'], t.hair), padding: '0 8px', '&::-webkit-scrollbar': { display: 'none' } }}>
        {open.map(d => tab(d.date, d.isToday ? 'Today' : DOW[D.weekday(d.date)], dayNum(d.date), 0, `${d.isToday ? 'Today, ' : ''}${dayLabel(d.date)}`))}
        {tab('nextWeek', 'Next', '›', board.nextWeek.count, board.nextWeek.count ? `Next week, ${cards(board.nextWeek.count)}` : 'Next week')}
        {tab('later', 'Later', '…', board.later.length, board.later.length ? `Later, ${cards(board.later.length)}` : 'Later')}
      </Box>
      <Box className="fn-pbody">
        {sel === 'nextWeek' ? <NextWeek open /> : sel === 'later' ? <Later /> : <Day day={open.find(d => d.date === sel)} />}
      </Box>
    </>
  );
}
