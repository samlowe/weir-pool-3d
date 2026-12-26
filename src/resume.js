/*
 * Carries a trip on over a reload of the page. A phone may take the graphics card's memory away from a page in the background, and most
 * textures cannot be sent to it again, as src/util.js frees them once they have been. So the page has to be loaded afresh.
 */
WeirPool.resume = (() => {
  const STORAGE_KEY = "weir-pool-resume";

  /**
   * Keep address options for the next time that the page is loaded in this tab. Where the browser allows no storage, nothing is kept.
   * @param {URLSearchParams} options What to start with then, in place of what the address asks for.
   */
  function keep(options) {
    try {
      sessionStorage.setItem(STORAGE_KEY, options.toString());
    } catch {
      return;
    }
  }

  /**
   * Take the options that were kept, which are then forgotten, so that a later reload starts as the address asks.
   * @returns {URLSearchParams|undefined} The options, or undefined if there are none.
   */
  function take() {
    try {
      const kept = sessionStorage.getItem(STORAGE_KEY);
      sessionStorage.removeItem(STORAGE_KEY);
      return kept === null ? undefined : new URLSearchParams(kept);
    } catch {
      return undefined;
    }
  }

  return { keep, take };
})();
