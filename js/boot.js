// Runs before first paint. Marks the page for the intro build so the hero does
// not flash complete and then hide. Skipped for ?static (PDF build) and for
// reduced motion; a CSS failsafe shows everything if main.js never arrives.
(function () {
  try {
    var s = /[?&]static\b/.test(location.search);
    var r = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!s && !r) document.documentElement.className += " js-intro";
  } catch (e) {}
})();
