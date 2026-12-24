/*
 * The outboard's sound: a 50 hp, three-cylinder two-stroke. Every cylinder fires on every turn of the crank, so the
 * note is revs per second times three: 40 Hz idling in gear at 800 rpm, and 262 Hz flat out at 5250 rpm.
 */
WeirPool.createEngineSound = (context, output) => {
  const { clamp, lerp, smoothstep, seededRandom } = WeirPool.util;

  const CYLINDERS = 3;
  const CYLINDER_STRENGTHS = [1, 0.64, 0.84];
  const IDLE_RPM = 800;
  const THROTTLE_RPM = 2900;
  const SPEED_RPM = 1550;
  const GRIP_LOSS_FLARE = 0.18;
  const TOP_SPEED = 12.8;

  /** Loops of firing pulses, each recorded at the revs where it matters most and sped up or slowed down to suit. */
  const LOOPS = {
    idle: { rpm: 800, turns: 48, level: 0.95, pulse: idlePulse },
    power: { rpm: 4500, turns: 90, level: 0.62, pulse: powerPulse },
    overrun: { rpm: 2400, turns: 80, level: 0.6, pulse: overrunPulse },
  };
  const random = seededRandom(2);

  /** A tone that starts abruptly and dies away. */
  const ring = (t, frequency, decay) =>
    Math.sin(2 * Math.PI * frequency * t) * Math.exp(-t / decay);

  /** A soft, uneven pop: at idle a two-stroke fires weakly or misses altogether on many turns. */
  function idlePulse() {
    const isWeak = random() < 0.34;
    const pop = isWeak ? 0.08 + random() * 0.25 : 0.6 + random() * 0.4;
    const pitch = 125 + random() * 45;
    return {
      delay: random() * 0.2,
      seconds: 0.05,
      at: (t) =>
        pop *
        (ring(t, pitch, 0.009) +
          ring(t, pitch * 3.1, 0.004) * 0.5 +
          (random() * 2 - 1) * Math.exp(-t / 0.0025) * 0.3),
    };
  }

  /** A hard-edged crack with its echo from the exhaust, nearly alike from one turn to the next. */
  function powerPulse(cylinder) {
    const crack = CYLINDER_STRENGTHS[cylinder] * (0.92 + random() * 0.16);
    return {
      delay: random() * 0.03,
      seconds: 0.008,
      at: (t) =>
        crack *
        ((1 - Math.exp(-t / 0.00008)) * Math.exp(-t / 0.0009) -
          (t > 0.0019 ? Math.exp(-(t - 0.0019) / 0.0008) * 0.42 : 0) +
          ring(t, 1350, 0.0011) * 0.4 +
          (random() * 2 - 1) * Math.exp(-t / 0.0006) * 0.22),
    };
  }

  /** A light metallic ping, strong only now and then: the ring-ding of a shut throttle at speed. */
  function overrunPulse(cylinder) {
    const ping = random() < 0.42 ? 0.75 + random() * 0.25 : 0.14 + random() * 0.14;
    return {
      delay: random() * 0.06,
      seconds: 0.025,
      at: (t) =>
        ping *
        CYLINDER_STRENGTHS[cylinder] *
        (ring(t, 240, 0.004) * 0.7 + ring(t, 1150, 0.0035) * 0.5 + ring(t, 2350, 0.002) * 0.35),
    };
  }

  /** Add one pulse to a loop, wrapping its tail round to the start so the loop has no seam. */
  function addPulse(samples, start, { seconds, at }) {
    const length = Math.round(seconds * context.sampleRate);
    for (let i = 0; i < length; i++)
      samples[(start + i) % samples.length] += at(i / context.sampleRate);
  }

  /** Centre a loop on zero and set its loudness, so that levels do not depend on the pulse shapes. */
  function normalise(samples) {
    const mean = samples.reduce((sum, sample) => sum + sample, 0) / samples.length;
    const power = samples.reduce((sum, sample) => sum + (sample - mean) ** 2, 0) / samples.length;
    const scale = 0.25 / Math.sqrt(power);
    for (let i = 0; i < samples.length; i++) samples[i] = (samples[i] - mean) * scale;
  }

  /** Build a loop of firing pulses and start it running silently. */
  function createLoop({ rpm, turns, level, pulse }) {
    const firingInterval = (60 / rpm / CYLINDERS) * context.sampleRate;
    const firings = turns * CYLINDERS;
    const buffer = context.createBuffer(
      1,
      Math.round(firings * firingInterval),
      context.sampleRate,
    );
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < firings; i++) {
      const shape = pulse(i % CYLINDERS);
      addPulse(samples, Math.round((i + shape.delay) * firingInterval), shape);
    }
    normalise(samples);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = IDLE_RPM / rpm;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(body);
    source.start();
    return { rpm, level, source, gain };
  }

  /** Create a filter. */
  function createFilter(type, frequency, q, gain = 0) {
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    filter.gain.value = gain;
    return filter;
  }

  const body = createFilter("peaking", 430, 1.1, 5);
  const rasp = createFilter("peaking", 1700, 0.9, 4);
  const muffler = createFilter("lowpass", 700, 0.6);
  body.connect(rasp).connect(muffler).connect(output);
  const loops = Object.fromEntries(
    Object.entries(LOOPS).map(([name, loop]) => [name, createLoop(loop)]),
  );
  let lastRpm = IDLE_RPM;

  /** How much of its bite the propeller has lost, from 0 to 1, as the hull lifts. */
  const gripLoss = (contact) => smoothstep(0.05, 0.3, 1 - contact);

  /** Work out the revs from the throttle, the flow past the propeller and how well it grips. */
  function engineRpm({ throttle, speed, contact }, now) {
    const load = throttle < 0 ? -throttle * 0.6 : throttle;
    const pace = clamp(Math.abs(speed) / TOP_SPEED, 0, 1);
    const steady = IDLE_RPM + load * THROTTLE_RPM + pace * SPEED_RPM;
    const hunting = (Math.sin(now * 5.3) + Math.sin(now * 3.1 + 1)) * 0.025 * (1 - load * 0.8);
    return steady * (1 + hunting + gripLoss(contact) * load * GRIP_LOSS_FLARE);
  }

  /**
   * Follow the boat's throttle, speed and grip on the water.
   * @param {{throttle: number, speed: number, contact: number}} boat State of the boat from the dynamics.
   * @param {number} nearness How near the listener is, from 0 to 1; distance dulls the sound.
   */
  function update(boat, nearness) {
    const now = context.currentTime;
    const load = Math.abs(boat.throttle);
    const rpm = engineRpm(boat, now);
    const response = rpm > lastRpm ? 0.045 : 0.11;
    lastRpm = rpm;
    const running = smoothstep(1100, 2500, rpm);
    const coasting = 1 - smoothstep(0.08, 0.45, load);
    const levels = {
      idle: (1 - running) * 0.42,
      power: running * (1 - coasting) * lerp(0.5, 1, load),
      overrun: running * coasting * 0.6,
    };
    for (const [name, { rpm: recordedRpm, level, source, gain }] of Object.entries(loops)) {
      source.playbackRate.setTargetAtTime(rpm / recordedRpm, now, response);
      gain.gain.setTargetAtTime(levels[name] * level, now, 0.07);
    }
    const openness = 650 + load * 1500 + coasting * running * 1300 + gripLoss(boat.contact) * 2200;
    muffler.frequency.setTargetAtTime(openness * lerp(0.35, 1, nearness), now, 0.06);
  }

  return { update };
};
