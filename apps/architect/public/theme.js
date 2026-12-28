// Chooses the light or the dark colors before the page is first drawn, so that
// nobody sees a flash of the other ones. This is a file of its own because the
// Content-Security-Policy allows no scripts inside index.html, and the app
// itself starts too late. `src/theme/colorTheme.ts` makes the same choice
// again and keeps it up to date; its test compares the two.
(() => {
  let saved = null;
  try {
    saved = localStorage.getItem('architect-v9-color-theme');
  } catch {
    // A browser that refuses storage follows the device.
  }
  const dark =
    saved === 'dark' ||
    (saved !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
