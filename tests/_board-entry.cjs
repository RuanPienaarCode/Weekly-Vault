'use strict';
/* What tests/view.test.cjs bundles: the real view, store and settings. */
module.exports = {
  FortnightView: require('../src/view').FortnightView,
  makeStore: require('../src/store').makeStore,
  DEFAULT_SETTINGS: require('../src/constants').DEFAULT_SETTINGS,
  D: require('../src/dates'),
};
