/* Set conditions of light and weather, for the Conditions menu and the page address. */

/**
 * Create the list of conditions.
 * @returns {{CONDITIONS: object[], find: Function, fromAddress: Function}} The conditions, as described within, and
 *   functions to find one by id or from the page address, either of which falls back on the default.
 */
WeirPool.createConditions = () => {
  /** Find the direction towards the sun from its compass bearing and its height above the horizon, in degrees. */
  function sunAt(bearing, elevation) {
    const [turn, climb] = [bearing, elevation].map(THREE.MathUtils.degToRad);
    const flat = Math.cos(climb);
    return [Math.sin(turn) * flat, Math.sin(climb), -Math.cos(turn) * flat];
  }

  /*
   * The first condition is the default. Colours written as hex are as seen on screen; those written as lists are
   * amounts of light, which may exceed 1.
   *
   * isFairWeather: whether it is daylight and good weather, when rowers and pleasure craft go out.
   * isSunny: whether the sun is out, when paddleboarders go out too.
   * exposure: overall brightness of the picture.
   * sun: direction towards it, its colour and strength, and how far shadows are held off surfaces, in metres.
   * skylight: soft light from the sky above and bounced off the ground below.
   * sky: colours at the horizon and overhead, the glow round the sun, how tightly that glow is gathered, and the disc, and
   *   the ground as mirrored by shiny things.
   * clouds: noise levels at which they begin and are solid, their colour, and the depth of their shading.
   * haze: colour looking away from the sun and towards it, and the distances at which it begins and hides everything.
   * water: light falling on the water and its foam, and sparkle of the sun.
   */
  const CONDITIONS = [
    {
      id: "afternoon",
      name: "Sunny afternoon",
      isFairWeather: true,
      isSunny: true,
      exposure: 0.92,
      sun: { direction: [-0.62, 0.56, 0.52], color: 0xfff0d6, intensity: 3.4, shadowGap: 0.05 },
      skylight: { above: 0xcfe2f2, below: 0x5b6142, intensity: 0.5 },
      sky: {
        horizon: [0.46, 0.65, 0.84],
        zenith: [0.045, 0.16, 0.46],
        glow: [0.17, 0.136, 0.085],
        glowFocus: 9,
        disc: [9, 7.2, 4.5],
        ground: [0.26, 0.28, 0.22],
      },
      clouds: { edges: [0.49, 0.75], color: [1.02, 1, 0.97], relief: 3.2 },
      haze: { color: 0xb0c4d4, sunward: 0xb4c6d4, near: 150, far: 1050 },
      water: { light: [1, 1, 1], glint: [1, 0.9, 0.72] },
    },
    {
      id: "golden-hour",
      name: "Golden hour",
      isFairWeather: true,
      isSunny: true,
      exposure: 0.95,
      sun: { direction: sunAt(278, 11), color: 0xff9f50, intensity: 4.8, shadowGap: 0.12 },
      skylight: { above: 0xc3bdd4, below: 0x7a5a38, intensity: 0.95 },
      sky: {
        horizon: [0.62, 0.4, 0.27],
        zenith: [0.1, 0.19, 0.42],
        glow: [0.7, 0.24, 0.02],
        glowFocus: 5,
        disc: [14, 7, 1.6],
        ground: [0.32, 0.24, 0.16],
      },
      clouds: { edges: [0.47, 0.74], color: [1.2, 0.66, 0.4], relief: 3.2 },
      haze: { color: 0xceb59e, sunward: 0xeacca4, near: 120, far: 900 },
      water: { light: [1.1, 0.88, 0.68], glint: [3.4, 1.6, 0.55] },
    },
    {
      id: "overcast",
      name: "Overcast",
      isFairWeather: true,
      isSunny: false,
      exposure: 1,
      sun: { direction: sunAt(200, 55), color: 0xe8eef2, intensity: 0.45, shadowGap: 0.05 },
      skylight: { above: 0xe3e9ec, below: 0x62645a, intensity: 1.3 },
      sky: {
        horizon: [0.62, 0.66, 0.69],
        zenith: [0.5, 0.55, 0.6],
        glow: [0.06, 0.06, 0.055],
        glowFocus: 3,
        disc: [0, 0, 0],
        ground: [0.3, 0.31, 0.28],
      },
      clouds: { edges: [0.15, 0.7], color: [0.78, 0.82, 0.86], relief: 1.3 },
      haze: { color: 0xcdd1d3, sunward: 0xcdd1d3, near: 110, far: 850 },
      water: { light: [0.82, 0.86, 0.9], glint: [0, 0, 0] },
    },
  ];

  /** Find a condition by id, or the default if there is none of that name. */
  const find = (id) => CONDITIONS.find((condition) => condition.id === id) ?? CONDITIONS[0];

  /**
   * Read the condition asked for in the page address.
   * @param {URLSearchParams} options Address options, of which sky is the id of a condition.
   * @returns {object} The condition, which is the default if none or an unknown one is given.
   */
  const fromAddress = (options) => find(options.get("sky"));

  return { CONDITIONS, find, fromAddress };
};
