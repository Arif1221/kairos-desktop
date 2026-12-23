// Runs before the app loads, so the opening picture already has your theme's colours.
(function () {
  var theme = "dark";
  try {
    theme = JSON.parse(localStorage.getItem("kairos.settings.v2")).state.theme || theme;
  } catch (e) {
    /* first start */
  }
  if (theme === "system") theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
})();
