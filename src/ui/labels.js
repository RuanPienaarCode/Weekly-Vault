'use strict';
/* Words the board and its screens share. */
const D = require('../dates');

const noteName = path => path.split('/').pop().replace(/\.md$/, '');
/* "Wed 7 Oct" — or, for a day that doesn't exist (a line can say ⏳ 2026-09-31),
   the text as written: no weekday invented for it. */
const dayLabel = date => (D.isDate(date) ? `${D.DOW[D.weekday(date)]} ${D.short(date)}` : D.short(date));
/* Slipped shows this many until "Show all". */
const SLIPPED_PREVIEW = 5;

module.exports = { noteName, dayLabel, SLIPPED_PREVIEW };
