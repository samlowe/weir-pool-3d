/* Mixes the sound: outboard, wash, hull knocks, launch tractor, weir and birds, each placed to the left or right of the camera. */
WeirPool.createAudio = () => {
  const { world, util } = WeirPool;

  const VOLUME = 0.55;
  const FADE_OUT_MS = 600;
  const LIMIT_DB = -6;
  const LIMIT_RATIO = 12;
  const TOP_SPEED = 12.8;
  const STERN = -1.9;
  const BOW = 1.7;
  const BIRD_VOICES = 2;
  const TRACTOR_LEVEL = 0.8;
  const PAN = { widest: 0.8, onBoardSpread: 4, weirSpread: 30 };
  const WEIR_POINTS = util
    .walkPolyline(world.weir, 9)
    .map(({ x, z }, i) => ({ x, z, strength: world.weirStrength(i * 9) }));

  let context = null;
  let sounds = null;
  let isOn = false;
  let volume = 0;

  /** Move a sound setting smoothly to a new value. */
  const glide = (param, value, seconds) =>
    param.setTargetAtTime(value, context.currentTime, seconds);

  /** Create two seconds of white noise. */
  function createNoise() {
    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /**
   * How far to one side of the camera a point lies.
   * @param {{x: number, z: number, rightX: number, rightZ: number}} listener Camera position and the way to its right.
   * @param {{x: number, z: number}} point Where the sound comes from.
   * @param {number} spread Metres within which the sound seems to come from all round, not one side.
   * @returns {number} Pan from -1, left, to 1, right.
   */
  function sideways(listener, { x, z }, spread) {
    const [dx, dz] = [x - listener.x, z - listener.z];
    const across = dx * listener.rightX + dz * listener.rightZ;
    return (PAN.widest * across) / (Math.hypot(dx, dz) + spread);
  }

  /** Create a silent input that can be given a loudness and moved between left and right. */
  function createVoice(output) {
    const input = context.createGain();
    input.gain.value = 0;
    const panner = context.createStereoPanner();
    input.connect(panner).connect(output);
    /** Set the level and pan. The square root of two makes up for what a centred panner takes off a mono sound. */
    function set(level, pan) {
      glide(input.gain, level * Math.SQRT2, 0.08);
      glide(panner.pan, pan, 0.08);
    }
    const place = (listener, point, level) =>
      set(level, sideways(listener, point, PAN.onBoardSpread));
    return { input, set, place };
  }

  /** Play endless noise through a filter into a voice, starting part way in so that no two sound alike. */
  function playNoise(noise, voice, type, frequency, offset) {
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    source.connect(filter).connect(voice.input);
    source.start(0, offset);
  }

  /** Create the master volume, with a limiter to catch loud moments and a soft ceiling so nothing can clip. */
  function createMaster() {
    const master = context.createGain();
    master.gain.value = 0;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = LIMIT_DB;
    limiter.knee.value = 0;
    limiter.ratio.value = LIMIT_RATIO;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.15;
    const builtInBoost = 10 ** ((-LIMIT_DB * (1 - 1 / LIMIT_RATIO) * 0.6) / 20);
    const trim = context.createGain();
    trim.gain.value = 1 / builtInBoost;
    const ceiling = context.createWaveShaper();
    ceiling.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const level = i / 1024 - 1;
      const excess = Math.max(0, Math.abs(level) - 0.7);
      return Math.sign(level) * (Math.abs(level) - excess + Math.tanh(excess / 0.25) * 0.25);
    });
    master.connect(limiter).connect(trim).connect(ceiling).connect(context.destination);
    return master;
  }

  /** Build the audio graph; browsers only allow this after a key press or click. */
  function start() {
    context = new (window.AudioContext || window.webkitAudioContext)();
    const master = createMaster();
    const [engine, wash, hull, weir, tractor] = Array.from({ length: 5 }, () =>
      createVoice(master),
    );
    const birds = Array.from({ length: BIRD_VOICES }, () => createVoice(master));
    const noise = createNoise();
    playNoise(noise, wash, "bandpass", 900, 0);
    playNoise(noise, weir, "lowpass", 620, 1);
    sounds = {
      master,
      voices: { engine, wash, hull, weir, tractor },
      engine: WeirPool.createEngineSound(context, engine.input),
      hull: WeirPool.createHullSound(context, hull.input, noise),
      tractor: WeirPool.createTractorSound(context, tractor.input),
      birdsong: WeirPool.createBirdsong(context, birds),
    };
  }

  /** Fade the whole mix to a volume. */
  function fadeTo(wanted) {
    if (wanted === volume) return;
    volume = wanted;
    glide(sounds.master.gain, volume, 0.08);
  }

  /** Stop the audio engine, to save power, unless sound has been turned back on. */
  function suspendIfOff() {
    if (!isOn) context.suspend();
  }

  /** Turn sound on or off, returning the new state. */
  function toggle() {
    if (!context) start();
    isOn = !isOn;
    if (isOn) context.resume();
    else {
      fadeTo(0);
      setTimeout(suspendIfOff, FADE_OUT_MS);
    }
    return isOn;
  }

  /** Silence the sound while the page is out of sight. */
  function setHidden(isHidden) {
    if (!context) return;
    if (isHidden) context.suspend();
    else if (isOn) context.resume();
  }

  /** Feel for hull knocks; call after every physics step. */
  function sense(boat) {
    if (isOn) sounds.hull.sense(boat);
  }

  /** Describe where the camera is and which way is level and to its right. */
  function createListener({ position, matrixWorld }) {
    const [rightX, , rightZ] = matrixWorld.elements;
    const length = Math.hypot(rightX, rightZ) || 1;
    return Object.assign(position.clone(), { rightX: rightX / length, rightZ: rightZ / length });
  }

  /** Average the pan along the weir, so that its near and far ends balance out when the listener is close to it. */
  function weirPan(listener) {
    let total = 0;
    let weight = 0;
    for (const point of WEIR_POINTS) {
      const distance = Math.hypot(point.x - listener.x, point.z - listener.z);
      const loudness = (0.3 + point.strength) / (100 + distance * distance);
      total += sideways(listener, point, PAN.weirSpread) * loudness;
      weight += loudness;
    }
    return total / weight;
  }

  /** Find a point on the boat, some metres ahead of its middle. */
  const pointOnBoat = (boat, ahead) => ({
    x: boat.x + Math.sin(boat.heading) * ahead,
    z: boat.z + Math.cos(boat.heading) * ahead,
  });

  /** Follow the launch tractor, whose engine runs only during a launch. */
  function updateTractor(listener, launch) {
    const { trailer } = launch;
    const distance = Math.hypot(listener.x - trailer.x, listener.y, listener.z - trailer.z);
    const level = launch.isRunning() ? TRACTOR_LEVEL / (1 + distance / 11) : 0;
    sounds.voices.tractor.place(listener, trailer, level);
    sounds.tractor.update(launch.speed());
  }

  /**
   * Follow the boat and the camera. Call once a frame. The outboard is silent while it is tilted out of the water.
   * @param {object} boat State of the boat from the dynamics.
   * @param {THREE.Camera} camera The camera, with its world matrix up to date.
   * @param {boolean} isPaused True to fall silent while nothing is moving.
   * @param {object} launch The launch from the slipway, from createLaunch.
   */
  function update(boat, camera, isPaused, launch) {
    if (!isOn) return;
    fadeTo(isPaused ? 0 : VOLUME);
    if (isPaused) return;
    const listener = createListener(camera);
    const { voices } = sounds;
    const pace = Math.min(1, Math.abs(boat.speed) / TOP_SPEED);
    const toBoat = Math.hypot(listener.x - boat.x, listener.y, listener.z - boat.z);
    const toWeir = util.closestOnPolyline(listener.x, listener.z, world.weir).distance;
    const nearness = 1 / (1 + toBoat / 13);
    const stern = pointOnBoat(boat, STERN);
    voices.engine.place(listener, stern, boat.engineTilt ? 0 : nearness);
    voices.wash.place(listener, stern, pace * pace * 0.5 * nearness);
    voices.hull.place(listener, pointOnBoat(boat, BOW), nearness);
    voices.weir.set(
      (0.75 * WeirPool.riverFlow.weirVigour()) / (1 + toWeir / 16),
      weirPan(listener),
    );
    sounds.engine.update(boat, nearness);
    sounds.hull.update();
    updateTractor(listener, launch);
    sounds.birdsong.update(listener);
  }

  return { toggle, setHidden, sense, update };
};
