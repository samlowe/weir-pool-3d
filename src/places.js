/* Places the boat can be put: named ones for the menu, and names or coordinates from the page address. */

/**
 * Create the list of places.
 * @param {{x: number, z: number, heading: number}} start Where the boat usually starts, which is the first place.
 * @returns {{PLACES: object[], find: Function, fromAddress: Function, toAddress: Function, readNumber: Function}} The named places, each
 *   with an id, name, position and heading, or marked isLaunch; and functions to find one by id, to read a place or a number from the
 *   page address, and to describe a place as the address does.
 */
WeirPool.createPlaces = (start) => {
  const { world, util } = WeirPool;

  /** Convert a compass bearing in degrees to the scene's heading, which is measured from south towards east. */
  const headingFromBearing = (bearing) =>
    util.wrapAngle(Math.PI - THREE.MathUtils.degToRad(bearing % 360));

  /** Convert the scene's heading to a compass bearing in degrees. */
  const bearingFromHeading = (heading) => 180 - THREE.MathUtils.radToDeg(heading);

  /** Describe a named place from its coordinates and the compass bearing the boat faces there. */
  const createPlace = (id, name, lat, lon, bearing) => ({
    id,
    name,
    ...world.fromLatLon(lat, lon),
    heading: headingFromBearing(bearing),
  });

  /** The start of a launch, on the trailer at the slipway: launching puts the boat there, so it has no position here. */
  const LAUNCH = { id: "launch", name: "Launch", isLaunch: true };

  const PLACES = [
    { id: "start", name: "Usual start", ...start },
    createPlace("footbridge", "Under the footbridge", 51.4301, -0.32201, 290),
    createPlace("ferry-road", "Ferry Road slipway", 51.42998, -0.32219, 40),
    createPlace("lifeboat-station", "Lifeboat slipway", 51.43141, -0.32552, 300),
    LAUNCH,
    createPlace("barge-lock", "Barge lock", 51.432476, -0.325673, 125.5),
    createPlace("jh", "JH (Boat handling)", 51.433603, -0.327979, 251),
    createPlace("mallard-place", "Mallard Place", 51.43661, -0.328688, 297),
    ...[
      createPlace("young-mariners", "Thames Young Mariners", 51.438201, -0.329368, 114),
      createPlace("swan-island", "Swan Island", 51.438498, -0.330259, 310),
      createPlace("radnor-gardens", "Radnor Gardens", 51.440431, -0.330835, 295),
      createPlace("eel-pie-bridge", "Eel Pie Island footbridge", 51.445207, -0.327132, 40),
      createPlace("twickenham-embankment", "Twickenham Embankment", 51.445863, -0.325979, 60),
      createPlace("twickenham-rowing-club", "Twickenham Rowing Club", 51.445989, -0.325547, 154),
      createPlace("richmond-yacht-club", "Richmond Yacht Club", 51.44518, -0.322882, 325),
      createPlace("twickenham-yacht-club", "Twickenham Yacht Club", 51.446421, -0.322521, 17),
      createPlace("orleans-house", "Orleans House", 51.446142, -0.318703, 349),
      createPlace("ham-house-slipway", "Ham House slipway", 51.445863, -0.318386, 170),
      createPlace("ham-house", "Ham House, down its drive", 51.446187, -0.315418, 157),
      createPlace("hammertons-ferry", "Hammerton's Ferry", 51.446475, -0.315173, 65),
      createPlace("marble-hill", "Marble Hill", 51.447221, -0.311715, 336),
      createPlace("river-lane", "River Lane", 51.448786, -0.30611, 145),
      createPlace("buccleuch-gardens", "Buccleuch Gardens", 51.452842, -0.303431, 345),
      createPlace("richmond-boathouses", "Richmond boathouses", 51.454254, -0.303892, 105),
      createPlace("richmond-bridge", "Richmond Bridge", 51.456808, -0.306141, 317),
      createPlace("richmond-riverside", "Richmond Riverside", 51.458192, -0.308401, 48),
      createPlace("corporation-island", "Corporation Island", 51.45857, -0.309338, 301),
      createPlace("flowerpots", "Flowerpot Islands", 51.459523, -0.311557, 292),
      createPlace("richmond-railway", "Richmond Railway Bridge", 51.459901, -0.312897, 299),
      createPlace("twickenham-bridge", "Twickenham Bridge", 51.460791, -0.314957, 130),
      createPlace("richmond-lock", "Richmond Lock", 51.461727, -0.316384, 315),
    ].filter(({ x, z }) => world.isOnMap(x, z)),
  ];

  /** Find a named place by id. */
  const find = (id) => PLACES.find((place) => place.id === id);

  /** Read a number from the address options, or undefined if it is missing or not a number. */
  function readNumber(options, name) {
    const text = options.get(name)?.trim();
    const number = Number(text);
    return text && Number.isFinite(number) ? number : undefined;
  }

  /**
   * Read the place asked for in the page address. A known name wins over coordinates.
   * @param {URLSearchParams} options Address options: place, or lat and lon in degrees, and optionally
   *   heading, a compass bearing in degrees.
   * @returns {{x: number, z: number, heading: (number|undefined)}|undefined} Map position and heading, which is
   *   undefined for coordinates without one, or the launch. Nothing if there is no usable place.
   */
  function fromAddress(options) {
    const [lat, lon, bearing] = ["lat", "lon", "heading"].map((name) => readNumber(options, name));
    const hasCoordinates = lat !== undefined && lon !== undefined;
    const place =
      find(options.get("place")) ?? (hasCoordinates ? world.fromLatLon(lat, lon) : undefined);
    if (!place || bearing === undefined) return place;
    return { ...place, heading: headingFromBearing(bearing) };
  }

  /**
   * Describe a position as the page address does, for fromAddress to read.
   * @param {{x: number, z: number, heading: number}} pose Map position and heading.
   * @returns {{lat: number, lon: number, heading: number}} The address options.
   */
  const toAddress = ({ x, z, heading }) => ({
    ...world.toLatLon(x, z),
    heading: bearingFromHeading(heading),
  });

  return { PLACES, find, fromAddress, toAddress, readNumber };
};
