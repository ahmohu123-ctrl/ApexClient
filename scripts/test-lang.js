// node scripts/test-lang.js  - the cases the build machine cannot produce
const { languageForLocale } = require('../lang.js');
const cases = [
  ['ar-EG', null, 'ar'], ['ar', null, 'ar'], ['ar-SA', null, 'ar'], ['AR-eg', null, 'ar'],
  ['ar_EG', null, 'ar'], ['en-US', null, 'en'], ['de-DE', null, 'en'], ['', null, 'en'],
  [null, null, 'en'], ['ar-EG', 'en', 'en'], ['en-US', 'ar', 'ar'], ['ar-EG', 'xx', 'ar'],
];
let failed = 0;
for (const [locale, saved, want] of cases) {
  const got = languageForLocale(locale, saved);
  const ok = got === want;
  if (!ok) failed += 1;
  console.log((ok ? 'ok   ' : 'FAIL ') + JSON.stringify(locale) + ' saved=' + JSON.stringify(saved) + ' -> ' + got + (ok ? '' : ' (wanted ' + want + ')'));
}
console.log(failed ? failed + ' failed' : 'all ' + cases.length + ' passed');
process.exit(failed ? 1 : 0);
