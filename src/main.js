/* Sets the scene up, reads the controls and runs the frame loop. */
(() => {
  const PHYSICS_STEP = 1 / 120;
  const MAX_FRAME = 0.1;
  const DRIVE_KEYS = {
    ArrowUp: "ahead",
    KeyW: "ahead",
    ArrowDown: "astern",
    KeyS: "astern",
    ArrowLeft: "port",
    KeyA: "port",
    ArrowRight: "starboard",
    KeyD: "starboard",
  };
  const VIEW_KEYS = [
    "Digit1",
    "Digit2",
    "Digit3",
    "Digit4",
    "Digit5",
    "Digit6",
    "Digit7",
    "Digit8",
    "Digit9",
    "Digit0",
    "Minus",
    "Equal",
  ];
  const WARM_UP_SECONDS = 5;
  const MAX_PIXEL_RATIO = window.matchMedia("(pointer: coarse)").matches ? 1.5 : 2;
  const element = (id) => document.getElementById(id);
  const options = new URLSearchParams(location.hash.slice(1));

  const canvas = element("scene");
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 3000);
  const sky = WeirPool.createSky(renderer, scene);
  const water = WeirPool.createWater(renderer, sky);
  const spray = WeirPool.createSpray(sky);
  const lifeboat = WeirPool.createLifeboat();
  const dynamics = WeirPool.createDynamics();
  const cameras = WeirPool.createCameras(camera, lifeboat.root, canvas);
  const audio = WeirPool.createAudio();
  const slipway = WeirPool.createSlipway();
  const { boat } = dynamics;
  lifeboat.root.rotation.order = "YXZ";
  scene.add(
    water.group,
    spray.group,
    lifeboat.root,
    WeirPool.createStructures(),
    slipway.group,
    WeirPool.createFerryRoad(),
    WeirPool.createFerrySlipway(),
    WeirPool.createWharf(),
    WeirPool.createWharfBoathouse(),
    WeirPool.createWharfFlats(),
    WeirPool.createRiversideFlats(),
    WeirPool.createManorRoadFlats(),
    WeirPool.createTwickenhamRoad(),
    WeirPool.createBoatTestReach(),
    WeirPool.createLockIslands(),
    WeirPool.createLandscape(),
  );

  const held = new Set();
  const touch = WeirPool.createTouchControls(() => isAutopilot && setAutopilot(false));
  let isAutopilot = true;
  let isPaused = false;
  let quality = 1;
  let qualityCeiling = 1;
  let wasQualityRaised = false;
  let slowFrame = 24;
  let descent = null;
  let shownView = "";
  let frameAverage = 16;
  let sinceQualityCheck = -WARM_UP_SECONDS;
  let accumulator = 0;
  let time = 0;
  let lastFrame = performance.now();

  /** Hand control to the autopilot or the player. */
  function setAutopilot(on) {
    if (on && !isAutopilot) dynamics.rejoinRoute();
    if (on) touch.release();
    else WeirPool.usage.countEvent("took-the-helm", "Took the helm");
    isAutopilot = on;
    element("autopilot").textContent = on ? "Autopilot: on" : "Autopilot: off";
    element("autopilot").setAttribute("aria-pressed", String(on));
    element("driver").textContent = on ? "Autopilot, full speed" : "You have the helm";
  }

  /** Press or release a driving key, taking the helm if the autopilot has it. */
  function hold(control, isDown) {
    if (!isDown) return held.delete(control);
    held.add(control);
    if (isAutopilot) setAutopilot(false);
    return true;
  }

  /** Combine held keys and the touch sliders into throttle and steering. */
  function playerControls() {
    const throttle = held.has("ahead") ? 1 : held.has("astern") ? -1 : 0;
    const steering = (held.has("port") ? 1 : 0) - (held.has("starboard") ? 1 : 0);
    const touched = touch.controls();
    return {
      throttle: WeirPool.util.clamp(throttle + touched.throttle, -1, 1),
      steering: WeirPool.util.clamp(steering + touched.steering, -1, 1),
    };
  }

  /** Hide or show the panels and touch controls. */
  function togglePanels() {
    touch.release();
    document.body.classList.toggle("clean");
  }

  /** Show the selected view in the menu. */
  function refreshView() {
    if (cameras.currentId() === shownView) return;
    shownView = cameras.currentId();
    element("view").value = shownView;
  }

  const ACTIONS = {
    KeyC: () => cameras.cycle(1),
    KeyV: () => cameras.cycle(-1),
    KeyP: () => setAutopilot(!isAutopilot),
    KeyR: () => dynamics.reset(),
    KeyM: () => {
      const isOn = audio.toggle();
      element("sound").textContent = isOn ? "Sound: on" : "Sound: off";
      element("sound").setAttribute("aria-pressed", String(isOn));
    },
    KeyH: togglePanels,
    Space: () => (isPaused = !isPaused),
  };

  /** Attach keyboard and button controls. */
  function bindControls() {
    for (const { id, name } of cameras.VIEWS) element("view").add(new Option(name, id));
    element("view").addEventListener("change", (event) => {
      cameras.select(event.target.value);
      event.target.blur();
    });
    window.addEventListener("keydown", (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const isButton =
        event.target instanceof HTMLButtonElement || event.target instanceof HTMLSelectElement;
      if (isButton && ["Space", "Enter", "ArrowUp", "ArrowDown"].includes(event.code)) return;
      const view = cameras.VIEWS[VIEW_KEYS.indexOf(event.code)];
      if (DRIVE_KEYS[event.code]) hold(DRIVE_KEYS[event.code], true);
      else if (event.repeat) return;
      else if (view) cameras.select(view.id);
      else if (ACTIONS[event.code]) ACTIONS[event.code]();
      else return;
      event.preventDefault();
    });
    window.addEventListener(
      "keyup",
      (event) => DRIVE_KEYS[event.code] && hold(DRIVE_KEYS[event.code], false),
    );
    window.addEventListener("blur", () => held.clear());
    document.addEventListener("visibilitychange", () => {
      held.clear();
      audio.setHidden(document.hidden);
    });
    for (const [id, code] of [
      ["next", "KeyC"],
      ["autopilot", "KeyP"],
      ["sound", "KeyM"],
      ["hide", "KeyH"],
      ["show", "KeyH"],
    ]) {
      element(id).addEventListener("click", (event) => {
        ACTIONS[code]();
        if (event.detail) event.currentTarget.blur();
      });
    }
  }

  /** Fit the drawing buffers to the window at the current quality. */
  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    const ratio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO) * quality;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    water.resize(width * ratio, height * ratio, 0.5);
    spray.resize(height * ratio);
  }

  /**
   * Lower or raise the resolution to hold a smooth frame rate. A level that proved too slow after
   * raising is never tried again, so the buffers cannot keep being rebuilt. If two reductions bring no
   * gain, as when a phone's power saving holds it to 30 frames a second, the resolution is restored.
   */
  function adaptQuality(milliseconds, dt) {
    if (milliseconds > 250) return;
    frameAverage += (Math.min(milliseconds, 100) - frameAverage) * 0.05;
    sinceQualityCheck += dt;
    if (sinceQualityCheck < 2.5) return;
    sinceQualityCheck = 0;
    if (frameAverage <= slowFrame) descent = null;
    else descent ??= { quality, frameAverage };
    if (descent && quality <= descent.quality - 0.29 && frameAverage > descent.frameAverage * 0.9) {
      slowFrame = descent.frameAverage * 1.3;
      quality = descent.quality;
      descent = null;
      resize();
      return;
    }
    const wanted =
      frameAverage > slowFrame ? quality - 0.15 : frameAverage < 13 ? quality + 0.1 : quality;
    const next = WeirPool.util.clamp(wanted, 0.45, qualityCeiling);
    if (next === quality) return;
    if (next < quality && wasQualityRaised) qualityCeiling = next;
    wasQualityRaised = next > quality;
    quality = next;
    resize();
  }

  const chart = createChart();

  /** Prepare the minimap: water, weir and pontoons, drawn once. */
  function createChart() {
    const map = element("map");
    const area = { minX: -480, minZ: -340, width: 624, depth: 472 };
    const scale = map.width / area.width;
    const background = document.createElement("canvas");
    background.width = map.width;
    background.height = map.height;
    const context = background.getContext("2d");
    const trace = (points) => {
      context.beginPath();
      for (const [x, z] of points) context.lineTo((x - area.minX) * scale, (z - area.minZ) * scale);
    };
    for (const [polygon, color] of [
      [WeirPool.world.tidalWater, "#4f86a3"],
      [WeirPool.world.upperWater, "#33617c"],
    ]) {
      context.fillStyle = color;
      trace(polygon);
      context.fill();
    }
    context.lineWidth = 3;
    context.strokeStyle = "#ffffff";
    trace(WeirPool.world.weir);
    context.stroke();
    context.lineWidth = 2;
    context.strokeStyle = "#16303f";
    for (const pier of WeirPool.world.piers) {
      trace(pier);
      context.stroke();
    }
    return { area, scale, background, context: map.getContext("2d") };
  }

  /** Draw the boat's place on the minimap. */
  function drawChart() {
    const { area, scale, background, context } = chart;
    context.clearRect(0, 0, background.width, background.height);
    context.drawImage(background, 0, 0);
    context.save();
    context.translate((boat.x - area.minX) * scale, (boat.z - area.minZ) * scale);
    context.rotate(Math.PI - boat.heading);
    context.fillStyle = "#ff4a12";
    context.strokeStyle = "#fff";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, -12);
    context.lineTo(8, 9);
    context.lineTo(-8, 9);
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }

  /** Run the boat physics in fixed steps. */
  function simulate(dt) {
    accumulator += dt;
    while (accumulator >= PHYSICS_STEP) {
      if (isAutopilot) dynamics.autopilotStep(PHYSICS_STEP);
      else dynamics.step(playerControls(), PHYSICS_STEP);
      accumulator -= PHYSICS_STEP;
      time += PHYSICS_STEP;
    }
  }

  /** Move the boat along with its spray and wake. */
  function advance(dt) {
    simulate(dt);
    spray.update(boat, dt);
    water.advanceWake(boat, dt);
  }

  /** Fast-forward on load, playing only the last few seconds (the wake option) of spray and wake. */
  function skipAhead(seconds) {
    const effects = Math.min(seconds, Number(options.get("wake") ?? 4));
    simulate(seconds - effects);
    for (let i = 0; i < effects * 30; i++) advance(1 / 30);
  }

  /** Advance and draw one frame. */
  function frame(now) {
    const elapsed = Math.max(0, now - lastFrame);
    lastFrame = now;
    const dt = isPaused ? 0 : Math.min(elapsed / 1000, MAX_FRAME);
    advance(dt);
    lifeboat.root.position.set(boat.x, boat.y, boat.z);
    lifeboat.root.rotation.set(boat.pitch, boat.heading, boat.roll);
    lifeboat.animate(boat, time, dt);
    slipway.update(time, dt, boat);
    lifeboat.crew[0].person.visible = !cameras.hidesHelm();
    cameras.update(boat, Math.max(dt, 0.0001));
    sky.update(camera, boat, time);
    water.update({ scene, camera, boat, time, hidden: [spray.group] });
    renderer.render(scene, camera);
    audio.update(boat, camera.position);
    drawChart();
    refreshView();
    element("speed").textContent = Math.round(dynamics.knots());
    if (!options.has("fixed")) adaptQuality(elapsed, elapsed / 1000);
  }

  /** Draw the opening frame behind the loading screen, then reveal it and start the frame loop. */
  function revealFirstFrame(now) {
    frame(now);
    element("loading").remove();
    WeirPool.usage.countVisit();
    renderer.setAnimationLoop(frame);
  }

  bindControls();
  window.addEventListener("resize", resize);
  resize();
  if (options.has("skip")) skipAhead(Number(options.get("skip")));
  if (options.has("view")) cameras.select(options.get("view"));
  WeirPool.debug = { scene, boat, dynamics, renderer, camera, frame };
  renderer.setAnimationLoop(revealFirstFrame);
})();
