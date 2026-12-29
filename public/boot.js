// Runs before the app loads, so the opening picture already has your theme's colours.
(function () {
  var theme = "dark", set = {};
  try {
    set = JSON.parse(localStorage.getItem("kairos.settings.v2")).state || set;
    theme = set.theme || theme;
  } catch (e) {
    /* first start */
  }
  if (theme === "system") theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  // As lite() and motionOf() in src/theme/settings.ts, which aren't there yet
  var weak = navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 4;
  if (set.motion === "off" || set.perf === "on" || (set.perf !== "off" && weak)) document.documentElement.dataset.motion = "off";
  var glow = localStorage.getItem("kairos.glow"); // the colour of your last song (src/lib/opening.ts)
  if (/^\d+ \d+ \d+$/.test(glow || "")) document.documentElement.style.setProperty("--glow", glow);
})();
