/*
 * Carries a trip on over a reload of the page. A phone may take the graphics card's memory away from a page in the background, and most
 * textures cannot be sent to it again, as src/util.js frees them once they have been. So the page has to be loaded afresh.
 */
WeirPool.resume = (() => {
  const TRIP_KEY = "weir-pool-resume";
  const RELOADS_KEY = "weir-pool-reloads";
  /** How many reloads are let through in how many milliseconds, before it seems that the device cannot manage the scene. */
  const MOST_RELOADS = 2;
  const RELOADS_SPAN = 180_000;

  /**
   * Keep address options for the next time that this address is loaded in this tab. Where the browser allows no storage, nothing is kept.
   * @param {URLSearchParams} options What to start with then, in place of what the address asks for.
   */
  function keep(options) {
    try {
      const trip = { address: location.href, options: options.toString() };
      sessionStorage.setItem(TRIP_KEY, JSON.stringify(trip));
    } catch {
      return;
    }
  }

  /**
   * Take the options that were kept, which are then forgotten, so that a later reload starts as the address asks.
   * @returns {URLSearchParams|undefined} The options, or undefined if there are none for this address.
   */
  function take() {
    try {
      const trip = JSON.parse(sessionStorage.getItem(TRIP_KEY));
      sessionStorage.removeItem(TRIP_KEY);
      return trip?.address === location.href ? new URLSearchParams(trip.options) : undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * Ask to reload the page without the person's say, which is counted if allowed.
   * @returns {boolean} False if that has happened too often of late. Where the browser allows no storage, it is always allowed.
   */
  function claimReload() {
    try {
      const now = Date.now();
      const recent = JSON.parse(sessionStorage.getItem(RELOADS_KEY) ?? "[]").filter(
        (time) => now - time < RELOADS_SPAN,
      );
      if (recent.length >= MOST_RELOADS) return false;
      sessionStorage.setItem(RELOADS_KEY, JSON.stringify([...recent, now]));
    } catch {
      return true;
    }
    return true;
  }

  return { keep, take, claimReload };
})();
