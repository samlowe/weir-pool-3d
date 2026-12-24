/* The hull's knocks: slaps as the bow drops onto a wave, and thumps when the boat hits something. */
WeirPool.createHullSound = (context, output, noise) => {
  const { clamp, smoothstep } = WeirPool.util;

  const BOW_REACH = 1.7;
  const LONGEST_STEP = 1;
  const SLAP_FALL = { softest: 0.5, hardest: 1.5 };
  const BUMP_SPEED = { softest: 0.7, hardest: 5 };
  const MIN_GAP = 0.28;

  const last = { x: 0, z: 0, fall: 0, isDropping: false };
  let hardestLanding = 0;
  let hardestBump = 0;
  let quietUntil = 0;

  /**
   * Feel for knocks. Call after every physics step, as a knock can come and go between two frames. A knock is
   * remembered until update plays it. A boat that has been moved to another place is not treated as falling.
   * @param {object} boat State of the boat from the dynamics.
   */
  function sense({ x, z, speed, velocityY, pitchRate, impact }) {
    const wasMoved = Math.hypot(x - last.x, z - last.z) > LONGEST_STEP;
    const fall = pitchRate * BOW_REACH - velocityY;
    const isDropping = !wasMoved && fall > last.fall;
    if (wasMoved) hardestLanding = hardestBump = 0;
    else if (last.isDropping && !isDropping) {
      const pace = smoothstep(1.5, 6, Math.abs(speed));
      hardestLanding = Math.max(hardestLanding, last.fall * pace);
    }
    hardestBump = Math.max(hardestBump, impact);
    Object.assign(last, { x, z, fall, isDropping });
  }

  /** Create a gain that jumps to a level and dies away. */
  function createBurst(level, decay, now) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + 0.003);
    gain.gain.setTargetAtTime(0, now + 0.003, decay);
    gain.connect(output);
    return gain;
  }

  /** Play a burst of filtered noise. */
  function playSplash({ level, decay, brightness }, now) {
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(brightness, now);
    filter.frequency.setTargetAtTime(brightness * 0.3, now, decay);
    source.connect(filter).connect(createBurst(level, decay, now));
    source.start(now, Math.random() * (noise.duration - 1), decay * 8);
  }

  /** Play a thud that drops in pitch, like a taut air-filled tube being struck. */
  function playThud({ level, decay, pitch }, now) {
    const oscillator = context.createOscillator();
    oscillator.frequency.setValueAtTime(pitch, now);
    oscillator.frequency.setTargetAtTime(pitch * 0.55, now, decay * 0.6);
    oscillator.connect(createBurst(level, decay, now));
    oscillator.start(now);
    oscillator.stop(now + decay * 8);
  }

  /** Scale a knock from 0 at the softest worth hearing to 1 at the hardest. */
  const hardness = (value, { softest, hardest }) =>
    clamp((value - softest) / (hardest - softest), 0, 1);

  /** Play the hardest knock felt since the last frame, unless one has only just been heard. */
  function update() {
    const now = context.currentTime;
    const landing = hardness(hardestLanding, SLAP_FALL);
    const bump = hardness(hardestBump, BUMP_SPEED);
    hardestLanding = hardestBump = 0;
    if (now < quietUntil || (landing === 0 && bump === 0)) return;
    quietUntil = now + MIN_GAP;
    if (bump > 0) {
      playThud({ level: 0.25 + bump * 1.1, decay: 0.09, pitch: 95 }, now);
      playSplash({ level: 0.15 + bump * 0.9, decay: 0.05, brightness: 700 }, now);
      return;
    }
    playThud({ level: 0.15 + landing * 0.8, decay: 0.045, pitch: 130 }, now);
    playSplash(
      {
        level: 0.3 + landing * 1.3,
        decay: 0.035 + landing * 0.04,
        brightness: 1300 + landing * 2200,
      },
      now,
    );
  }

  return { sense, update };
};
