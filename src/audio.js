/* Synthesised sound: outboard engine, rushing water and the roar of the weir. */
WeirPool.createAudio = () => {
  const { world, util } = WeirPool;
  let context = null;
  let nodes = null;
  let isOn = false;

  /** Create a looping source of white noise. */
  function createNoise() {
    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.start();
    return source;
  }

  /** Create a filter feeding a silent gain that feeds the output. */
  function createChannel(output, type, frequency) {
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.value = 0;
    filter.connect(gain).connect(output);
    return { filter, gain };
  }

  /** Build the audio graph; browsers only allow this after a key press or click. */
  function start() {
    context = new (window.AudioContext || window.webkitAudioContext)();
    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    const engine = createChannel(master, "lowpass", 500);
    const oscillators = [
      ["sawtooth", 1],
      ["square", 0.5],
      ["sawtooth", 1.51],
    ].map(([type, ratio]) => {
      const oscillator = context.createOscillator();
      oscillator.type = type;
      oscillator.connect(engine.filter);
      oscillator.start();
      return { oscillator, ratio };
    });
    const wash = createChannel(master, "bandpass", 900);
    const weir = createChannel(master, "lowpass", 620);
    const noise = createNoise();
    noise.connect(wash.filter);
    noise.connect(weir.filter);
    nodes = { master, engine, oscillators, wash, weir };
  }

  /** Turn sound on or off, returning the new state. */
  function toggle() {
    if (!context) start();
    context.resume();
    isOn = !isOn;
    nodes.master.gain.setTargetAtTime(isOn ? 0.55 : 0, context.currentTime, 0.08);
    return isOn;
  }

  /** Silence the sound while the page is out of sight. */
  function setHidden(isHidden) {
    if (!context) return;
    if (isHidden) context.suspend();
    else context.resume();
  }

  /** Follow the throttle and speed, and the listener's distance from boat and weir. */
  function update(boat, listener) {
    if (!isOn) return;
    const now = context.currentTime;
    const pace = Math.min(1, Math.abs(boat.speed) / 12.8);
    const revs = 34 + Math.abs(boat.throttle) * 62 + pace * 46 + Math.sin(now * 23) * 1.4;
    const toBoat = Math.hypot(listener.x - boat.x, listener.y, listener.z - boat.z);
    const toWeir = util.closestOnPolyline(listener.x, listener.z, world.weir).distance;
    const nearness = 1 / (1 + toBoat / 13);
    for (const { oscillator, ratio } of nodes.oscillators)
      oscillator.frequency.setTargetAtTime(revs * ratio, now, 0.06);
    nodes.engine.filter.frequency.setTargetAtTime(
      260 + Math.abs(boat.throttle) * 900 * nearness + 200,
      now,
      0.1,
    );
    nodes.engine.gain.gain.setTargetAtTime(
      (0.1 + Math.abs(boat.throttle) * 0.16) * nearness,
      now,
      0.08,
    );
    nodes.wash.gain.gain.setTargetAtTime(pace * pace * 0.5 * nearness, now, 0.1);
    nodes.weir.gain.gain.setTargetAtTime(0.75 / (1 + toWeir / 16), now, 0.2);
  }

  return { toggle, setHidden, update };
};
