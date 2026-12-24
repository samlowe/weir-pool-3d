/*
 * The launch tractor's sound: a small three-cylinder diesel. A four-stroke fires each cylinder every other turn, so the
 * note is revs per second times one and a half: 24 Hz idling at 950 rpm, and 42 Hz pushing the trailer at 1700 rpm.
 */
WeirPool.createTractorSound = (context, output) => {
  const { clamp, seededRandom } = WeirPool.util;

  const IDLE_RPM = 950;
  const WORKING_RPM = 1700;
  /** Speed in m/s at which the engine is at its working revs. */
  const FULL_PACE = 1.1;
  const FIRINGS_PER_TURN = 1.5;
  const FIRINGS = 60;
  const random = seededRandom(12);

  /** Record a loop of dull knocks at idling revs, each a low thump with a little clatter. */
  function createLoop() {
    const interval = (60 / IDLE_RPM / FIRINGS_PER_TURN) * context.sampleRate;
    const buffer = context.createBuffer(1, Math.round(FIRINGS * interval), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let firing = 0; firing < FIRINGS; firing++) {
      const start = Math.round((firing + random() * 0.04) * interval);
      const strength = [1, 0.82, 0.92][firing % 3] * (0.9 + random() * 0.2);
      for (let i = 0; i < interval * 1.5; i++) {
        const t = i / context.sampleRate;
        const thump = Math.sin(2 * Math.PI * 78 * t) * Math.exp(-t / 0.014);
        const clatter = (random() * 2 - 1) * Math.exp(-t / 0.004) * 0.3;
        samples[(start + i) % samples.length] += strength * (thump + clatter) * 0.5;
      }
    }
    return buffer;
  }

  const source = context.createBufferSource();
  source.buffer = createLoop();
  source.loop = true;
  const muffler = context.createBiquadFilter();
  muffler.type = "lowpass";
  muffler.frequency.value = 500;
  source.connect(muffler).connect(output);
  source.start();

  /**
   * Follow the tractor.
   * @param {number} speed Its speed in m/s, forwards or backwards.
   */
  function update(speed) {
    const work = clamp(Math.abs(speed) / FULL_PACE, 0, 1);
    const now = context.currentTime;
    source.playbackRate.setTargetAtTime(1 + work * (WORKING_RPM / IDLE_RPM - 1), now, 0.25);
    muffler.frequency.setTargetAtTime(500 + work * 700, now, 0.2);
  }

  return { update };
};
