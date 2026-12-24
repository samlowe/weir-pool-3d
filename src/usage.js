/* Anonymous visit counts through GoatCounter, sent only from the published site. */
window.WeirPool = window.WeirPool || {};

WeirPool.usage = (() => {
  const LIVE_HOSTS = ["weirpool.stream", "www.weirpool.stream", "samlowe.github.io"];
  const COUNTER_SCRIPT = "https://gc.zgo.at/count.js";
  const isLive = LIVE_HOSTS.includes(location.hostname);
  const countedEvents = new Set();

  /**
   * Send one hit, fetching the counter first if needed. A blocked or unreachable counter is ignored.
   * It is imported rather than added as a script element because a script element that failed would
   * raise an error event, which the loading screen reports as the game failing to load.
   * @param {object} [hit] GoatCounter path, title and event settings; omitted for a page view.
   */
  async function send(hit) {
    if (!isLive) return;
    window.goatcounter ??= { endpoint: "https://sol.goatcounter.com/count", no_onload: true };
    try {
      await import(COUNTER_SCRIPT);
      window.goatcounter.count(hit);
    } catch {
      return;
    }
  }

  /** Count a visit to the page. */
  const countVisit = () => send();

  /**
   * Count a named event, at most once per page load.
   * @param {string} name Event name, as listed in GoatCounter.
   * @param {string} title Description shown beside the name.
   */
  function countEvent(name, title) {
    if (countedEvents.has(name)) return;
    countedEvents.add(name);
    send({ path: name, title, event: true });
  }

  return { countVisit, countEvent };
})();
