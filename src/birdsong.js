/* Blackbirds singing from the trees along the river, played from short recorded phrases. */
WeirPool.createBirdsong = (context, voices) => {
  const { world, util, reaches } = WeirPool;

  const RECORDINGS = "src/birdsong-recordings.js";
  const EARSHOT = 110;
  const REST_SECONDS = [1.2, 5];
  const LEVEL = 0.7;
  const PERCH = { spacing: 16, furthestInland: 45, height: 7 };

  const perchesByReach = new Map();
  const singers = voices.map((voice) => ({ voice, perch: null, until: 0 }));
  let recording = null;
  let lastPhrase = -1;
  let nextSong = 0;

  /** Find wood perches for one reach once its clearance field is ready, caching the result. */
  function perchesFor(reach) {
    if (perchesByReach.has(reach.id)) return perchesByReach.get(reach.id);
    if (!world.isReachReady(reach.id)) return [];
    const found =
      reach.id === "weir"
        ? WeirPool.lockIslandPlants().filter(({ species }) => species === "oak")
        : [];
    const { minX, maxX, minZ, maxZ } = reach.bounds;
    const woods = reach.map?.woods ?? MAP_DATA.woods.map(util.toPoints);
    for (let x = minX; x < maxX; x += PERCH.spacing) {
      for (let z = minZ; z < maxZ; z += PERCH.spacing) {
        const inland = -world.clearance(x, z);
        if (inland < 2 || inland > PERCH.furthestInland) continue;
        if (woods.some((wood) => util.pointInPolygon(x, z, wood))) found.push({ x, z });
      }
    }
    const list = found.map(({ x, z }) => ({ x, y: world.LEVELS.ground + PERCH.height, z }));
    perchesByReach.set(reach.id, list);
    return list;
  }

  perchesFor(reaches.find("weir"));

  /** Fetch the recordings with a script tag, which unlike fetch also works for a page opened from disk. */
  function loadRecordings() {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = RECORDINGS;
      script.addEventListener("load", () => resolve(WeirPool.BIRDSONG));
      script.addEventListener("error", () => reject(new Error("could not be loaded")));
      document.head.append(script);
    });
  }

  /** Load and decode the recordings. Without them the river simply has no birds. */
  async function prepare() {
    try {
      const { mp3, phrases } = await loadRecordings();
      const bytes = Uint8Array.from(atob(mp3), (character) => character.charCodeAt(0));
      recording = { buffer: await context.decodeAudioData(bytes.buffer), phrases };
    } catch (error) {
      console.warn(`Birdsong left out: ${error.message}`);
    }
  }

  /** Pick a phrase at random, but not the one just heard. */
  function choosePhrase() {
    const count = recording.phrases.length;
    const step = 1 + Math.floor(Math.random() * (count - 1));
    lastPhrase = lastPhrase < 0 ? step : (lastPhrase + step) % count;
    return recording.phrases[lastPhrase];
  }

  /** Have a bird sing one phrase from its perch. */
  function sing(singer, perch, now) {
    const [start, duration] = choosePhrase();
    const source = context.createBufferSource();
    source.buffer = recording.buffer;
    source.playbackRate.value = 0.96 + Math.random() * 0.08;
    source.connect(singer.voice.input);
    source.start(now, start, duration);
    Object.assign(singer, { perch, until: now + duration / source.playbackRate.value });
  }

  /** Start a song now and then from a tree within earshot, and keep each singer in its place. */
  function update(listener) {
    if (!recording) return;
    const now = context.currentTime;
    if (now >= nextSong) {
      nextSong = now + util.lerp(...REST_SECONDS, Math.random());
      const isInEarshot = ({ x, z }) => Math.hypot(x - listener.x, z - listener.z) < EARSHOT;
      const nearby = [];
      for (const reach of reaches.all()) {
        const { minX, maxX, minZ, maxZ } = reach.bounds;
        if (
          listener.x < minX - EARSHOT ||
          listener.x > maxX + EARSHOT ||
          listener.z < minZ - EARSHOT ||
          listener.z > maxZ + EARSHOT
        )
          continue;
        for (const perch of perchesFor(reach)) if (isInEarshot(perch)) nearby.push(perch);
      }
      const singer = singers.find(({ until }) => until <= now);
      if (singer && nearby.length)
        sing(singer, nearby[Math.floor(Math.random() * nearby.length)], now);
    }
    for (const { voice, perch, until } of singers)
      if (perch && until > now)
        voice.place(listener, perch, LEVEL / (1 + listener.distanceTo(perch) / 22));
  }

  prepare();
  return { update };
};
