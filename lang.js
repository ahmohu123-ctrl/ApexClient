/* Which language the launcher opens in.
 *
 * Kept as a pure function, in its own file, because the cases that matter cannot be
 * produced on the machine the launcher is built on: an Arabic Windows, an Arabic
 * phone, a machine that reports nothing at all. A saved choice always wins; with no
 * saved choice the operating system's own locale decides.
 *
 * Tested by scripts/test-lang.js.
 */
(function (root) {
  function languageForLocale(locale, saved) {
    if (saved === "ar" || saved === "en") return saved;
    var tag = String(locale || "").trim();
    if (!tag) return "en";
    // "ar", "ar-EG", "ar_SA", "AR-eg" are all Arabic; nothing else is
    return /^ar([-_]|$)/i.test(tag) ? "ar" : "en";
  }
  root.ApexLang = { languageForLocale: languageForLocale };
  if (typeof module !== "undefined" && module.exports) module.exports = { languageForLocale: languageForLocale };
})(typeof window !== "undefined" ? window : globalThis);
