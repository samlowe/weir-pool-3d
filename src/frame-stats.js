/* Frame rate figures in a corner of the screen, for comparing browsers. Asked for with fr in the page address. */

/**
 * Show figures about recent frames, refreshed about twice a second.
 * @param {THREE.WebGLRenderer} renderer The renderer of the scene.
 * @param {() => number} currentTier Gives the quality tier in use, from 0 for the best.
 * @returns {{update: (now: number, workStart: number) => void}} update is to be called at the end of each frame.
 */
WeirPool.createFrameStats = (renderer, currentTier) => {
  /** Enough for the whole window at 240 frames a second. */
  const CAPACITY = 512;
  const WINDOW_MS = 2000;
  const REFRESH_MS = 500;
  /** A longer gap between frames is a stall or a hidden tab, and would distort the averages. */
  const LONGEST_FRAME_MS = 1000;
  const SLOWEST_SHARE = 0.01;
  /** What to cut from a graphics card's name, in this order: wrappers, drivers and versions that do not tell cards apart. */
  const NAME_NOISE = [
    /, or similar$/,
    /^ANGLE \([^,]+, (ANGLE Metal Renderer: )?/,
    /\)$/,
    /, (OpenGL|D3D|Unspecified Version).*$/,
    / Direct3D.*$/,
    / OpenGL Engine/,
    / \(0x[0-9a-f]+\)/i,
    / \([^()]*(LLVM|DRM)[^()]*\)/,
    /\/(PCIe|SSE2).*$/,
    / ?\((R|TM)\)/gi,
    /^Mesa /,
  ];
  const endTimes = new Float64Array(CAPACITY);
  const frameTimes = new Float32Array(CAPACITY);
  const scriptTimes = new Float32Array(CAPACITY);
  const sorted = new Float32Array(CAPACITY);
  const gl = renderer.getContext();
  const graphicsCard = shortenCardName(readGraphicsCard());
  const panel = document.createElement("div");
  let next = 0;
  let filled = 0;
  let previous = null;
  let refreshedAt = -Infinity;

  /**
   * Name the graphics card. The debug extension is only asked where the plain name says nothing, as Firefox warns about
   * it and already gives the card as the plain name.
   */
  function readGraphicsCard() {
    const plainName = gl.getParameter(gl.RENDERER);
    if (plainName !== "WebKit WebGL") return plainName;
    const names = gl.getExtension("WEBGL_debug_renderer_info");
    return names ? gl.getParameter(names.UNMASKED_RENDERER_WEBGL) : plainName;
  }

  /** Cut a graphics card's name down to the card, or to the software renderer standing in for one. */
  function shortenCardName(name) {
    const software = /SwiftShader|llvmpipe/i.exec(name);
    if (software) return `${software[0]} (software)`;
    return NAME_NOISE.reduce((shortened, noise) => shortened.replace(noise, ""), name);
  }

  /** Keep the figures of one frame, over the oldest if the buffer is full. */
  function record(now, frameTime, scriptTime) {
    endTimes[next] = now;
    frameTimes[next] = frameTime;
    scriptTimes[next] = scriptTime;
    next = (next + 1) % CAPACITY;
    filled = Math.min(filled + 1, CAPACITY);
  }

  /** Describe the frame rate and times of the frames within the window. */
  function describeTimes(now) {
    let count = 0;
    let frameTotal = 0;
    let scriptTotal = 0;
    for (let back = 1; back <= filled; back++) {
      const index = (next - back + CAPACITY) % CAPACITY;
      if (now - endTimes[index] > WINDOW_MS) break;
      sorted[count++] = frameTimes[index];
      frameTotal += frameTimes[index];
      scriptTotal += scriptTimes[index];
    }
    if (!count) return ["measuring…"];
    sorted.subarray(0, count).sort();
    const slowestCount = Math.ceil(count * SLOWEST_SHARE);
    let slowestTotal = 0;
    for (let i = count - slowestCount; i < count; i++) slowestTotal += sorted[i];
    const rate = (1000 * count) / frameTotal;
    const mean = Math.round(frameTotal / count);
    const worst = Math.round(slowestTotal / slowestCount);
    return [
      `${rate.toFixed(rate < 9.95 ? 1 : 0)} fps  ${mean} ms  worst 1% ${worst} ms`,
      `JS ${Math.round(scriptTotal / count)} ms  t${currentTier()}  ${describeSize()}`,
    ];
  }

  /** Give the size of the drawing buffer in pixels. */
  function describeSize() {
    return `${gl.drawingBufferWidth}×${gl.drawingBufferHeight}`;
  }

  /** Describe what is being drawn. The renderer's counts are those of its latest render, which is the main view. */
  function describeDrawing() {
    const { calls, triangles } = renderer.info.render;
    const { effects } = WeirPool;
    const active = Object.keys(effects.uniforms).filter((name) => effects.isActive(name));
    return [
      `${calls} calls  ${(triangles / 1e6).toFixed(2)}M tris`,
      `fx ${active.join(" ") || "none"}`,
      graphicsCard,
    ];
  }

  /** Forget when the last frame was, so that the time spent hidden is not counted as a frame. */
  function skipGap() {
    previous = null;
  }

  /**
   * Note a frame that has just been drawn, and bring the figures on screen up to date if it is time to.
   * @param {number} now Time stamp of the animation frame, in milliseconds.
   * @param {number} workStart performance.now() as the frame's JavaScript began.
   */
  function update(now, workStart) {
    const frameTime = previous === null ? Infinity : now - previous;
    previous = now;
    if (frameTime <= LONGEST_FRAME_MS) record(now, frameTime, performance.now() - workStart);
    if (now - refreshedAt < REFRESH_MS) return;
    refreshedAt = now;
    panel.textContent = [...describeTimes(now), ...describeDrawing()].join("\n");
  }

  panel.id = "frame-stats";
  panel.setAttribute("aria-hidden", "true");
  document.body.append(panel);
  document.addEventListener("visibilitychange", skipGap);

  return { update };
};
