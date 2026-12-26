/*
 * What stands along the river in front of the houses downstream of Radnor House School: white walls that step down between the lawns,
 * and the gangway, kayaks and small boats by the garden wall next door to the school. After the slideshow photograph on
 * radnor-twickenham.org, taken from the air.
 */
WeirPool.radnorCrossDeepWaterside = (() => {
  const { world, util, pontoons, radnorMoorings, sailingDinghies } = WeirPool;
  const { NEXT_DOOR, CROSS_DEEP_STAGES } = radnorMoorings;
  const { boxAt, rodBetween, gangwayParts } = util;
  const { besideLine } = WeirPool.moorings;
  const { ground: GROUND } = world.LEVELS;

  /** The white garden walls, each from the river up to the houses, as [x, z]. */
  const GARDEN_WALLS = [
    [
      [-734, -1397.2],
      [-750.6, -1400.9],
    ],
    [
      [-729.6, -1408.4],
      [-746.6, -1418.4],
    ],
  ];
  /** Metres that the gardens rise between the river and the houses, as in src/radnor-cross-deep.js. */
  const GARDEN_RISE = 1.6;

  const COLOR = {
    wall: 0xf0eee6,
    coping: 0xffffff,
    timber: 0x6a5c48,
    post: 0xe9e8e1,
    rail: 0xe2ddcf,
    turquoise: 0x25a9bf,
    blue: 0x3a86b4,
    red: 0xd42a44,
    yellow: 0xe8b52a,
    cockpit: 0x2b2f33,
  };
  /** Height above the river that a kayak lies at on a float, and in the water. */
  const [ON_FLOAT, IN_WATER] = [0.72, 0.1];

  /** Step the white walls up the gardens into a kit that is shared with others. */
  function addTo(kit) {
    const steps = 6;
    for (const [[ax, az], [bx, bz]] of GARDEN_WALLS) {
      const frame = kit.createFrame([ax, az], [bx - ax, bz - az]);
      const length = Math.hypot(bx - ax, bz - az);
      const wall = kit.createWall(frame, [0, 0], [length, 0]);
      for (let i = 0; i < steps; i++) {
        const span = [(i * length) / steps, ((i + 1) * length) / steps];
        const top = ((i + 1) * GARDEN_RISE) / steps + 0.75;
        kit.addBar(wall, span, [-0.3, top], [-0.14, 0.14], COLOR.wall, kit.surfaces.render);
        kit.addBar(wall, span, [top, top + 0.09], [-0.19, 0.19], COLOR.coping);
      }
    }
  }

  /** Shape a kayak about its place: a hull that narrows to both ends, and the opening that its paddler sits in. */
  function kayakParts({ x, z, angle }, y, color, length = 3.2) {
    const place = (geometry) => geometry.rotateY(angle).translate(x, y, z);
    const hull = new THREE.SphereGeometry(0.5, 12, 8).scale(0.72, 0.36, length);
    const cockpit = new THREE.SphereGeometry(0.5, 10, 6).scale(0.42, 0.12, 0.95);
    return [
      { geometry: place(hull), color },
      { geometry: place(cockpit.translate(0, 0.15, -0.1)), color: COLOR.cockpit },
    ];
  }

  /** Lay kayaks side by side next to a line, each by metres along it, metres out from it, height and colour. */
  const kayaksBeside = (line, kayaks) =>
    kayaks.flatMap(([along, out, y, color]) =>
      kayakParts(besideLine(line, along, out, 3.2), y, color),
    );

  /** Build the gangway down the garden wall to its float, the boats about it, and the timber posts along the wall. */
  function nextDoorParts() {
    const { wall, float, yacht, dinghy } = NEXT_DOOR;
    const at = (along, out) => {
      const { x, z } = besideLine(wall, along - 0.5, out, 1);
      return [x, z];
    };
    const [head, foot] = [at(2.2, 0.5), at(7.8, 1.3)];
    const line = [at(7, 1.7), at(11.6, 1.7)];
    const [postX, postZ] = at(1.4, 0.1);
    const posts = [5, 9.5, 14, 18.6, 21.8, 28.4].map((along) => {
      const [x, z] = at(along, 0.22);
      return {
        geometry: rodBetween([x, -1.2, z], [x, GROUND + 0.5, z], 0.13, 7),
        color: COLOR.timber,
      };
    });
    const boats = [yacht, dinghy].flatMap(({ x, z, angle, ...boat }) =>
      sailingDinghies.partsOf(boat).map((part) => ({
        ...part,
        geometry: part.geometry.rotateY(angle).translate(x, 0, z),
      })),
    );
    return [
      ...gangwayParts([head[0], GROUND + 0.1, head[1]], [foot[0], 0.62, foot[1]], {
        width: 1.1,
        railColor: COLOR.rail,
        deckColor: COLOR.timber,
        isLatticed: false,
      }),
      {
        geometry: rodBetween([postX, 0, postZ], [postX, GROUND + 3.4, postZ], 0.09, 8),
        color: COLOR.post,
      },
      ...pontoons.pontoonAlong(line, float.half),
      ...posts,
      ...boats,
      ...kayaksBeside(wall, [
        [8.2, 1.35, ON_FLOAT, COLOR.turquoise],
        [8.3, 2.1, ON_FLOAT, COLOR.blue],
        [7.4, 3.1, IN_WATER, COLOR.red],
      ]),
    ];
  }

  /** Lay the bright kayaks on the landing stages further down. */
  const stageKayaks = () => [
    ...kayaksBeside(CROSS_DEEP_STAGES.upper, [
      [1, -0.55, ON_FLOAT, COLOR.red],
      [5, -0.5, ON_FLOAT, COLOR.yellow],
    ]),
    ...kayaksBeside(CROSS_DEEP_STAGES.lower, [[1, -0.5, ON_FLOAT, COLOR.turquoise]]),
  ];

  /** Build the rough logs stacked on the bank by the upper landing stage. */
  const logParts = () =>
    [0, 1, 2].map((i) => ({
      geometry: boxAt(
        2.4,
        0.35,
        0.4,
        -718.5 + i * 0.12,
        GROUND + 0.25 + i * 0.33,
        -1428,
        1.1 + i * 0.09,
      ),
      color: COLOR.timber,
    }));

  /** List the parts of all this that are merged with others of the reach. */
  const listParts = () => [...nextDoorParts(), ...stageKayaks(), ...logParts()];

  return { addTo, listParts };
})();
