/* Optional visual effects: which are switched on, and which to go without when the frame rate is too low. */
WeirPool.effects = (() => {
  /**
   * Each optional effect. Set isEnabled to false to go without one everywhere. lastTier is the slowest quality tier in
   * src/main.js that still draws it, from 0 (full quality) to 5; Infinity is for effects that cost next to nothing.
   */
  const CONFIG = {
    waterShadows: { isEnabled: true, lastTier: 1 },
    sharpClouds: { isEnabled: true, lastTier: 2 },
    ambientOcclusion: { isEnabled: true, lastTier: Infinity },
    surfaceRelief: { isEnabled: true, lastTier: 1 },
    weathering: { isEnabled: true, lastTier: 2 },
    grassDetail: { isEnabled: true, lastTier: 2 },
    grassTufts: { isEnabled: true, lastTier: 1 },
  };
  const names = Object.keys(CONFIG);
  const allowed = new Set(names.filter((name) => CONFIG[name].isEnabled));
  const listeners = [];
  let tier = 0;

  /**
   * One uniform for each effect, 1 while it is drawn and 0 while it is not. Shaders share these objects and branch on them,
   * so that a change of tier needs no shader to be compiled again.
   */
  const uniforms = Object.fromEntries(
    names.map((name) => [name, { value: allowed.has(name) ? 1 : 0 }]),
  );

  /** Whether an effect may be drawn at any tier, so that what it needs should be built. */
  const isAllowed = (name) => allowed.has(name);

  /** Whether an effect is drawn at the present tier. */
  const isActive = (name) => allowed.has(name) && tier <= CONFIG[name].lastTier;

  /** Bring the uniforms up to date and tell the listeners. */
  function refresh() {
    for (const name of names) uniforms[name].value = isActive(name) ? 1 : 0;
    for (const listener of listeners) listener();
  }

  /**
   * Drop or restore effects to suit a quality tier.
   * @param {number} nextTier Index of the tier, from 0 for full quality.
   */
  function setTier(nextTier) {
    tier = nextTier;
    refresh();
  }

  /**
   * Allow only some effects. Call it before the scene is built.
   * @param {string[]} chosen Names of effects. Any switched off in CONFIG stay off.
   */
  function allowOnly(chosen) {
    for (const name of names) if (!chosen.includes(name)) allowed.delete(name);
    refresh();
  }

  /**
   * Read the effects asked for in the page address: effects=off, or a list such as effects=waterShadows,grassTufts.
   * @param {URLSearchParams} options Address options. Without effects, all those enabled are allowed.
   */
  function applyAddress(options) {
    const choice = options.get("effects");
    if (choice !== null) allowOnly(choice.split(","));
  }

  /**
   * Call a function now and whenever effects are dropped or restored, for changes that a uniform cannot make.
   * @param {() => void} listener What to call, such as one that hides a mesh.
   */
  function onChange(listener) {
    listeners.push(listener);
    listener();
  }

  return {
    uniforms,
    isAllowed,
    isActive,
    setTier,
    allowOnly,
    applyAddress,
    onChange,
    allowedNames: () => [...allowed],
  };
})();
