/*
 * Zero-build dynamic <script> loader for lazy per-reach code and reloadable baked-field data.
 * Works identically over https://, http://localhost, and file:// with automatic retry backoff.
 */
WeirPool.reachLoader = (() => {
  const RETRY_DELAYS_MS = [500, 1500];
  /** Memoized promises for JS code modules (executed at most once). */
  const loadedCode = new Map();
  /** In-flight promises for reloadable data scripts (never memoized after completion). */
  const inFlightData = new Map();
  /** Prior DOM <script> elements for reloadable data URLs so revisits replace them cleanly. */
  const dataElements = new Map();
  /** URLs that already have a <link rel="preload"> element. */
  const preloadedUrls = new Set();

  /** Wait ms milliseconds. */
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /** Inject one dynamic <script data-lazy-reach="1"> tag and resolve on load. */
  function injectScript(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = url;
      script.dataset.lazyReach = "1";
      script.onload = () => resolve(script);
      script.onerror = () => {
        script.remove();
        reject(new Error(`Failed to load ${url}`));
      };
      document.head.append(script);
    });
  }

  /** Check whether a failed HTTP script URL returned 404 (e.g. a stale hashed chunk after a deploy). */
  async function isHttpNotFound(url) {
    if (location.protocol === "file:" || navigator.onLine === false) return false;
    try {
      const response = await fetch(url, { method: "HEAD", cache: "no-store" });
      return response.status === 404;
    } catch {
      return false;
    }
  }

  /** Inject a script with up to 2 automatic retries when online (skipping retries on HTTP 404). */
  async function injectWithRetry(url) {
    let lastError = null;
    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
      try {
        return await injectScript(url);
      } catch (error) {
        lastError = error;
        if (attempt === 0 && (await isHttpNotFound(url))) {
          lastError.isNotFound = true;
          throw lastError;
        }
        if (attempt < RETRY_DELAYS_MS.length && navigator.onLine !== false) {
          await wait(RETRY_DELAYS_MS[attempt]);
          continue;
        }
        throw lastError;
      }
    }
    throw lastError;
  }

  /**
   * Load a JS code module once, memoizing successful loads and evicting failures so retries work cleanly.
   * @param {string} url Script path relative to index.html.
   * @returns {Promise<void>}
   */
  function loadScript(url) {
    if (loadedCode.has(url)) return loadedCode.get(url);
    const promise = injectWithRetry(url)
      .then(() => undefined)
      .catch((error) => {
        loadedCode.delete(url);
        throw error;
      });
    loadedCode.set(url, promise);
    return promise;
  }

  /**
   * Ask the browser to download scripts in parallel ahead of their <script> tags, without executing them. Skips file: pages and
   * anything already loaded, loading or preloaded. A failure is ignored, as the script's own tag retries and reports it. The links have no crossorigin attribute, to match how the tags fetch.
   * @param {string[]} urls Script paths relative to index.html.
   */
  function preloadScripts(urls) {
    if (location.protocol === "file:") return;
    for (const url of urls) {
      if (preloadedUrls.has(url) || loadedCode.has(url)) continue;
      if (inFlightData.has(url) || dataElements.has(url)) continue;
      const link = document.createElement("link");
      link.rel = "preload";
      link.as = "script";
      link.href = url;
      link.dataset.lazyReach = "1";
      link.onerror = () => {
        link.remove();
        preloadedUrls.delete(url);
      };
      preloadedUrls.add(url);
      document.head.append(link);
    }
  }

  /**
   * Load JS code modules, downloading them in parallel but executing them in order so parse-time dependencies resolve.
   * @param {string[]} urls Script paths relative to index.html.
   * @returns {Promise<void>}
   */
  async function loadScripts(urls) {
    preloadScripts(urls);
    for (const url of urls) await loadScript(url);
  }

  /**
   * Load (or re-execute from browser cache) a reloadable data script such as src/baked-fields/<id>.js.
   * Deduplicates only in-flight loads; never memoizes completed loads so evicted payloads repopulate on revisit.
   * @param {string} url Data script path relative to index.html.
   * @returns {Promise<boolean>} True if loaded, false if missing/failed (optional bake fallback).
   */
  function loadDataScript(url) {
    if (inFlightData.has(url)) return inFlightData.get(url);
    const promise = injectWithRetry(url)
      .then((script) => {
        const previous = dataElements.get(url);
        if (previous && previous !== script) previous.remove();
        dataElements.set(url, script);
        return true;
      })
      .catch(() => false)
      .finally(() => {
        inFlightData.delete(url);
      });
    inFlightData.set(url, promise);
    return promise;
  }

  /**
   * List the code scripts of a reach in execution order (shared helpers, deps, reach scripts, then mainThreadActors).
   * @param {string} id Reach id in WeirPool.REACH_MANIFEST.
   * @param {{includeMainActors?: boolean, includeScenery?: boolean}} [options]
   * @returns {string[]} Script paths, empty for a reach that is not in the manifest.
   */
  function listReachScripts(id, { includeMainActors = true, includeScenery = true } = {}) {
    const manifest = WeirPool.REACH_MANIFEST?.[id];
    if (!manifest) return [];
    const urls = [];
    if (includeScenery) {
      urls.push(...(WeirPool.SHARED_SCENERY_SCRIPTS ?? []), ...manifest.deps, ...manifest.scripts);
    }
    if (includeMainActors) {
      urls.push(...(manifest.mainThreadActors ?? []));
    }
    return urls;
  }

  /**
   * Load the code scripts of a reach.
   * @param {string} id Reach id in WeirPool.REACH_MANIFEST.
   * @param {{includeMainActors?: boolean, includeScenery?: boolean}} [options] As for listReachScripts.
   * @returns {Promise<void>}
   */
  async function loadReachCode(id, options) {
    await loadScripts(listReachScripts(id, options));
  }

  /**
   * Load the optional pre-baked field data for a reach (re-executing on revisit after eviction).
   * @param {string} id Reach id.
   * @returns {Promise<boolean>} Whether the data script loaded.
   */
  async function loadReachBake(id) {
    const url = WeirPool.REACH_MANIFEST?.[id]?.bakedField;
    if (!url) return false;
    return loadDataScript(url);
  }

  return {
    loadScript,
    loadScripts,
    preloadScripts,
    listReachScripts,
    loadDataScript,
    loadReachCode,
    loadReachBake,
  };
})();
