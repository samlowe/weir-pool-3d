/*
 * The back channel behind Corporation Island, after photographs from the water: the line of timber piles to slalom round, the
 * stone revetment and trees of the island, and on the Middlesex bank the pontoons, the landing platform, the railed retaining wall and
 * the dark brick houses set back behind it. Places along that bank are in metres downstream (u) and inland (v) of it,
 * negative v being out on the water. This is loaded before the world is built, so that the pontoons can stand in the way of boats.
 */
WeirPool.richmondBackChannel = (() => {
  const { util } = WeirPool;
  const { frameBetween, rodBetween, pointInPolygon, distanceToPolyline, seededRandom } = util;

  /** A point on the water's edge of the Middlesex bank and another further down it. */
  const BANK = [
    [765, -3066],
    [711, -3105],
  ];
  /** The island's edge along the back channel, going downstream. */
  const ISLAND_EDGE = [
    [809, -3094],
    [780, -3092],
    [740, -3119],
    [718, -3140],
    [700, -3173],
  ];
  const ISLAND = [...ISLAND_EDGE, [717, -3171], [772, -3140], [808, -3106]];
  /** The mapped houses that the hand-built ones replace, by their OpenStreetMap ids. */
  const REPLACED_BUILDINGS = new Set([336, 337, 338, 339, 340, 341].map((end) => `478058${end}`));

  /**
   * The piles to slalom round, evenly spaced, a third of the way across the channel from the Middlesex bank. Their spacing is tight for
   * the lifeboat, 4.9 m long and 2.06 m across, which only gets round them all at its slowest and with every turn well judged.
   */
  const SLALOM = { from: 2, spacing: 6.5, count: 9, out: 10, radius: 0.22, top: 4.4 };
  /** The floating pontoons along the bank, by where each starts and ends downstream. */
  const PONTOONS = [
    [10, 24],
    [41, 53],
  ];
  const PONTOON = { out: 2.6, halfWidth: 0.9 };
  /** The landing platform that reaches out from the bank, with steps down from it to the first pontoon. */
  const PLATFORM = { from: 6, to: 11, out: 3.3 };
  const GANGWAY_ALONG = 47;
  const WALL = { from: -4, to: 62, inland: 3, depth: 0.35, top: 0.75 };
  const STEPS_ALONG = 31;
  /** The houses, each unlike its neighbours, by where each starts downstream and how far inland, its width, floors and roof. */
  const HOUSES = [
    { from: 0, width: 15, front: 14, depth: 25, storeys: 3, brick: 0x6b463a, roof: "glazed" },
    { from: 18, width: 12, front: 18, depth: 28, storeys: 2, brick: 0x7a5646, roof: "gables" },
    { from: 33, width: 19, front: 15, depth: 26, storeys: 3, brick: 0x5f4238, roof: "dormers" },
    { from: 55, width: 10, front: 19, depth: 28, storeys: 2, brick: 0x74503f, roof: "gables" },
  ];
  const STOREY = 3.1;

  const COLOR = {
    pile: 0x5d5044,
    wetPile: 0x2b2d20,
    pileBand: 0x3b332a,
    pileTop: 0x35302b,
    pileGrain: 0x8a7a66,
    steel: 0x4a453f,
    chain: 0x2c2a27,
    deck: 0x5a5044,
    leg: 0x34302a,
    stones: [0x7a7364, 0x6d675a, 0x857d6b, 0x716353, 0x66604f],
    wetStone: 0x46473a,
    mud: 0x4f4738,
    concrete: 0x8f8a7b,
    moss: 0x5a5f41,
    bark: 0x51453a,
    stone: 0xbcb29e,
    slate: 0x454a52,
    glass: 0x7f97a6,
  };

  const line = frameBetween(...BANK);
  /** Find the world position so far downstream and inland along the bank, at a height above the tidal river. */
  const at = (u, v, y = 0) => line.at(-v, y, u);
  /** As at, but only the map position, as [x, z]. */
  const mapAt = (u, v) => {
    const [x, , z] = at(u, v);
    return [x, z];
  };

  const piles = Array.from({ length: SLALOM.count }, (_, i) => {
    const [x, z] = mapAt(SLALOM.from + i * SLALOM.spacing, -SLALOM.out);
    return { x, z, radius: SLALOM.radius };
  });

  /** The piles as craft that never move, for the lifeboat's contact with other craft to keep it out of. */
  const obstacles = piles.map(({ x, z, radius }) => {
    const hull = { halfLength: radius, halfWidth: radius };
    return { x, z, heading: 0, speed: 0, ...hull, isPresent: true, hulls: [hull] };
  });

  /** List the corners of a stretch of the bank between two distances downstream and two inland. */
  const outline = ([from, to], [near, far]) => [
    mapAt(from, near),
    mapAt(to, near),
    mapAt(to, far),
    mapAt(from, far),
  ];

  /** Draw the pontoons and the platform in black on a sheet from src/clearance-field.js, out to the bank behind them. */
  function draw({ context, trace }) {
    context.fillStyle = "#000";
    const out = -(PONTOON.out + PONTOON.halfWidth + 0.4);
    for (const span of [[PLATFORM.from, PLATFORM.to], ...PONTOONS]) {
      trace(outline(span, [out, 0.3]));
      context.fill();
    }
  }

  /** Tell whether a plant that chance has placed would hide what is built here or stand in the island's stonework. */
  function isInTheWay({ x, z }) {
    const deepest = Math.max(...HOUSES.map(({ depth }) => depth));
    const built = outline([WALL.from, WALL.to + 2], [-4, deepest + 1]);
    return pointInPolygon(x, z, built) || distanceToPolyline(x, z, ISLAND_EDGE) < 1.7;
  }

  /** A round bar between two world positions, as a part to merge. */
  const bar = (from, to, color, radius = 0.045) => ({
    geometry: rodBetween(from, to, radius),
    color,
  });

  /** Stand the slalom's piles: old weathered timbers, weedy below the tide line, each a little taller or shorter than the next. */
  function pileParts() {
    const random = seededRandom(417);
    return piles.flatMap(({ x, z, radius }) => {
      const top = SLALOM.top + random() * 0.5 - 0.25;
      const splits = Array.from({ length: 7 }, (_, i) => {
        const turn = (i / 7) * Math.PI * 2 + random() * 0.5;
        const [px, pz] = [
          x + Math.sin(turn) * (radius - 0.026),
          z + Math.cos(turn) * (radius - 0.026),
        ];
        const foot = 0.9 + random() * 1.6;
        const head = Math.min(top - 0.05, foot + 0.7 + random() * 2);
        return bar([px, foot, pz], [px, head, pz], i % 3 ? COLOR.pileBand : COLOR.pileGrain, 0.017);
      });
      return [
        ...splits,
        bar([x, top - 0.45, z], [x, top - 0.33, z], COLOR.pileTop, radius + 0.012),
        bar([x, -3, z], [x, 0.8, z], COLOR.wetPile, radius),
        bar([x, 0.8, z], [x, 1.35, z], COLOR.pileBand, radius - 0.008),
        bar([x, 1.35, z], [x, top, z], COLOR.pile, radius - 0.015),
        bar([x, top, z], [x, top + 0.14, z], COLOR.pileTop, radius + 0.005),
      ];
    });
  }

  /**
   * Rail a run of [u, v, height] points with tubular posts and a top rail, and either a middle rail or a sagging chain.
   */
  function railParts(points, { hasChain = false } = {}) {
    return points.slice(1).flatMap(([u1, v1, y1], i) => {
      const [u0, v0, y0] = points[i];
      const count = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) / 1.3));
      const place = (t, up) =>
        at(util.lerp(u0, u1, t), util.lerp(v0, v1, t), util.lerp(y0, y1, t) + up);
      return Array.from({ length: count }, (_, j) => {
        const [start, end] = [j / count, (j + 1) / count];
        const middle = (start + end) / 2;
        return [
          bar(place(start, 0), place(start, 1.1), COLOR.steel),
          bar(place(end, 0), place(end, 1.1), COLOR.steel),
          bar(place(start, 1.1), place(end, 1.1), COLOR.steel),
          ...(hasChain
            ? [
                bar(place(start, 0.75), place(middle, 0.52), COLOR.chain, 0.025),
                bar(place(middle, 0.52), place(end, 0.75), COLOR.chain, 0.025),
              ]
            : [bar(place(start, 0.55), place(end, 0.55), COLOR.steel, 0.03)]),
        ];
      }).flat();
    });
  }

  /** A slab of decking over a rectangle of the bank, its top at a height above the river. */
  function slab([u0, u1], [v0, v1], top, color = COLOR.deck) {
    const geometry = util.boxAt(
      u1 - u0,
      0.16,
      v1 - v0,
      ...at((u0 + u1) / 2, (v0 + v1) / 2, top - 0.08),
      line.angle + Math.PI / 2,
    );
    return { geometry, color };
  }

  /** The platform on its legs, railed with chains, and the steps from it down to the pontoon. */
  function platformParts() {
    const { ground } = WeirPool.world.LEVELS;
    const deck = WeirPool.pontoons.DECK_HEIGHT;
    const { from, to, out } = PLATFORM;
    const inland = WALL.inland + WALL.depth;
    const legs = [from + 0.2, to - 0.2].flatMap((u) =>
      [-out + 0.2, -0.8].map((v) => bar(at(u, v, -2.5), at(u, v, ground - 0.1), COLOR.leg, 0.14)),
    );
    const [steps, run] = [10, 3.8];
    const [near, far] = [-PONTOON.out - 0.6, -PONTOON.out + 0.6];
    const flight = Array.from({ length: steps }, (_, i) =>
      slab(
        [to + (i * run) / steps, to + ((i + 1.15) * run) / steps],
        [near, far],
        ground - ((i + 1) * (ground - deck)) / (steps + 1),
      ),
    );
    return [
      slab([from, to], [-out, inland], ground),
      ...legs,
      ...flight,
      ...[near, far].flatMap((v) =>
        railParts([
          [to, v, ground],
          [to + run, v, deck],
        ]),
      ),
      ...railParts(
        [
          [from, inland, ground],
          [from, -out, ground],
          [to, -out, ground],
          [to, near, ground],
        ],
        { hasChain: true },
      ),
      ...railParts(
        [
          [to, far, ground],
          [to, inland, ground],
        ],
        { hasChain: true },
      ),
    ];
  }

  /** The two floating pontoons with their tall piles and hooped rails, and the gated, rusty gangway up from the second. */
  function pontoonParts() {
    const { pontoons, world } = WeirPool;
    const { ground } = world.LEVELS;
    const deck = pontoons.DECK_HEIGHT;
    const floating = PONTOONS.flatMap(([from, to]) => {
      const run = [mapAt(from, -PONTOON.out), mapAt(to, -PONTOON.out)];
      const hoops = [from + 1.5, from + 5, from + 8.5].flatMap((u) => {
        const v = -PONTOON.out + PONTOON.halfWidth - 0.15;
        const [left, right] = [u, u + 1.8];
        return [
          bar(at(left, v, deck), at(left, v, deck + 0.7), COLOR.steel),
          bar(at(left, v, deck + 0.7), at(left + 0.3, v, deck + 0.95), COLOR.steel),
          bar(at(left + 0.3, v, deck + 0.95), at(right - 0.3, v, deck + 0.95), COLOR.steel),
          bar(at(right - 0.3, v, deck + 0.95), at(right, v, deck + 0.7), COLOR.steel),
          bar(at(right, v, deck + 0.7), at(right, v, deck), COLOR.steel),
        ];
      });
      const tall = [from, to].map((u) =>
        bar(
          at(u, -PONTOON.out - PONTOON.halfWidth - 0.1, -3),
          at(u, -PONTOON.out - PONTOON.halfWidth - 0.1, 4.6),
          COLOR.pileBand,
          0.17,
        ),
      );
      return [
        ...pontoons.pontoonParts({ line: run, halfWidth: PONTOON.halfWidth }),
        ...hoops,
        ...tall,
      ];
    });
    const [foot, head] = [-PONTOON.out + 0.4, WALL.inland];
    const slats = 16;
    const ramp = Array.from({ length: slats }, (_, i) =>
      slab(
        [GANGWAY_ALONG - 0.6, GANGWAY_ALONG + 0.6],
        [foot + ((head - foot) * i) / slats, foot + ((head - foot) * (i + 0.92)) / slats],
        util.lerp(deck + 0.1, ground + 0.1, (i + 0.5) / slats),
      ),
    );
    const sides = [-0.65, 0.65].flatMap((side) =>
      railParts([
        [GANGWAY_ALONG + side, foot, deck + 0.1],
        [GANGWAY_ALONG + side, head, ground + 0.1],
      ]),
    );
    const gate = [-0.75, 0.75].map((side) =>
      bar(
        at(GANGWAY_ALONG + side, head, ground - 0.1),
        at(GANGWAY_ALONG + side, head, ground + 2),
        COLOR.chain,
        0.09,
      ),
    );
    const leaf = [0.5, 1.1, 1.7].map((up) =>
      bar(
        at(GANGWAY_ALONG - 0.75, head, ground + up),
        at(GANGWAY_ALONG + 0.75, head, ground + up),
        COLOR.chain,
        0.03,
      ),
    );
    return [...floating, ...ramp, ...sides, ...gate, ...leaf];
  }

  /** Face the island's edge with low courses of weathered stone, leaning back up the bank over a ledge of mud, weedy at the foot. */
  function revetmentParts() {
    const random = seededRandom(1203);
    const parts = [];
    ISLAND_EDGE.slice(1).forEach((end, i) => {
      const run = frameBetween(ISLAND_EDGE[i], end);
      const [probeX, , probeZ] = run.at(1, 0, run.length / 2);
      const inward = pointInPolygon(probeX, probeZ, ISLAND) ? 1 : -1;
      const block = ([wide, high, long], [across, height, along], color, skew = 0) => {
        const geometry = new THREE.BoxGeometry(wide, high, long)
          .rotateY(run.angle + skew)
          .translate(...run.at(inward * across, height, along));
        parts.push({ geometry, color });
      };
      for (let course = 0; course < 9; course++) {
        const height = -0.1 + course * 0.19;
        for (let along = -random() * 0.5; along < run.length;) {
          const long = 0.35 + random() * 0.6;
          const stone = COLOR.stones[Math.floor(random() * COLOR.stones.length)];
          if (course < 8 || random() < 0.55)
            block(
              [0.4, 0.17 + random() * 0.02, long - 0.03],
              [height * 0.45 - 0.35 + random() * 0.07, height, along + long / 2],
              course < 2 ? COLOR.wetStone : stone,
              (random() - 0.5) * 0.08,
            );
          along += long;
        }
      }
      for (let along = 0.6; along < run.length; along += 1.3)
        block(
          [0.8 + random() * 0.5, 0.2, 1.5],
          [-0.75, -0.05 + random() * 0.08, along],
          COLOR.mud,
          (random() - 0.5) * 0.35,
        );
    });
    return parts;
  }

  /** Lay the island's leaning bare trunks out over the water, and the logs that have fallen at its foot. */
  function deadwoodParts() {
    const random = seededRandom(88);
    return ISLAND_EDGE.slice(1).flatMap((end, i) => {
      const run = frameBetween(ISLAND_EDGE[i], end);
      const [probeX, , probeZ] = run.at(1, 0, run.length / 2);
      const inward = pointInPolygon(probeX, probeZ, ISLAND) ? 1 : -1;
      const place = (across, y, along) => run.at(inward * across, y, along);
      const along = run.length * (0.25 + random() * 0.4);
      const foot = place(1.8, 0.9, along);
      const fork = place(0.3, 3.4, along + 1.4);
      const limbs = [
        place(-1.3, 5.6, along + 2),
        place(0.4, 6.8, along + 3.2),
        place(-0.6, 4.2, along + 4.4),
      ];
      return [
        bar(foot, fork, COLOR.bark, 0.28),
        ...limbs.map((tip) => bar(fork, tip, COLOR.bark, 0.11)),
        bar(place(-0.5, 0.15, along + 3), place(0.2, 0.5, along + 7), COLOR.bark, 0.16),
      ];
    });
  }

  /** Line the foot of the Middlesex bank with mud and stones, and run rough stone steps up it. */
  function foreshoreParts() {
    const random = seededRandom(309);
    const stones = Array.from({ length: 260 }, () => {
      const [u, v] = [WALL.from + random() * (WALL.to - WALL.from), -0.7 + random() * 1.1];
      const geometry = new THREE.DodecahedronGeometry(0.07 + random() * random() * 0.26, 0)
        .scale(1, 0.55, 1)
        .translate(...at(u, v, 0.02 + Math.max(0, v + 0.4) * 0.9));
      return { geometry, color: random() < 0.5 ? COLOR.mud : COLOR.wetStone };
    });
    const { ground } = WeirPool.world.LEVELS;
    const steps = Array.from({ length: 11 }, (_, i) =>
      slab(
        [STEPS_ALONG, STEPS_ALONG + 1.4],
        [-0.6 + i * 0.32, -0.2 + i * 0.32],
        util.lerp(0.35, ground + 0.05, i / 10),
        COLOR.concrete,
      ),
    );
    return [...stones, ...steps];
  }

  /** List the parts of the piles, the pontoons, the platform and the island's revetment, ready to merge. */
  function listParts() {
    return [
      ...pileParts(),
      ...terraceRailParts(),
      ...platformParts(),
      ...pontoonParts(),
      ...revetmentParts(),
      ...deadwoodParts(),
      ...foreshoreParts(),
    ];
  }

  /**
   * Raise the old retaining wall along the top of the bank, mossy at the foot, with openings for the platform and the gangway.
   * @param {object} kit The reach's building kit.
   * @param {{at: Function}} frame Its frame along the bank.
   */
  function addTerraceWall(kit, frame) {
    const { addMass, surfaces } = kit;
    const { inland, depth, top } = WALL;
    const openings = [
      [PLATFORM.from, PLATFORM.to],
      [GANGWAY_ALONG - 0.8, GANGWAY_ALONG + 0.8],
    ];
    const ends = [WALL.from, ...openings.flat(), WALL.to];
    for (let i = 0; i < ends.length; i += 2) {
      const span = [ends[i], ends[i + 1]];
      addMass(
        frame,
        [...span, inland, inland + depth],
        [-1.8, top],
        surfaces.render,
        COLOR.concrete,
      );
      addMass(
        frame,
        [...span, inland - 0.04, inland],
        [-1.8, top - 1.1],
        surfaces.render,
        COLOR.moss,
      );
      addMass(
        frame,
        [...span, inland - 0.08, inland + depth + 0.08],
        [top, top + 0.12],
        surfaces.render,
        COLOR.stone,
      );
    }
  }

  /** Rail the top of the retaining wall with grey tubes. */
  function terraceRailParts() {
    const { ground } = WeirPool.world.LEVELS;
    const y = ground + WALL.top + 0.12;
    const v = WALL.inland + WALL.depth / 2;
    const spans = [
      [WALL.from, PLATFORM.from],
      [PLATFORM.to, GANGWAY_ALONG - 0.8],
      [GANGWAY_ALONG + 0.8, WALL.to],
    ];
    return spans.flatMap(([from, to]) =>
      railParts([
        [from, v, y],
        [to, v, y],
      ]),
    );
  }

  /** Set a sash window under a pale stone head, with a sill. */
  function addWindow(kit, wall, middle, foot, [width, height], kind = "sash") {
    kit.addOpening(wall, kind, [middle - width / 2, foot, width, height]);
    const span = [middle - width / 2 - 0.14, middle + width / 2 + 0.14];
    kit.addBar(wall, span, [foot + height + 0.02, foot + height + 0.26], [0, 0.09], COLOR.stone);
    if (kind === "sash") kit.addBar(wall, span, [foot - 0.12, foot], [0, 0.11], COLOR.stone);
  }

  /** Fill the walls of a brick block with windows, floor by floor, leaving the front's chosen bay to what stands before it. */
  function addWindows(kit, rect, frame, { storeys, width }, taken = []) {
    const walls = kit.wallsOf(frame, rect);
    const bays = Math.max(3, Math.round(width / 3.2));
    for (const [wall, count] of [
      [walls.front, bays],
      [walls.left, 3],
      [walls.right, 3],
      [walls.back, bays],
    ])
      for (let floor = 0; floor < storeys; floor++)
        for (let bay = 0; bay < count; bay++) {
          if (wall === walls.front && taken.includes(bay)) continue;
          const middle = ((bay + 0.5) * wall.length) / count;
          const size = [1.25, 1.8 - floor * 0.15];
          addWindow(kit, wall, middle, floor * STOREY + 0.75, size);
        }
  }

  /** Stand a bay up the front of a house, glazed on its three sides, with a flat lead roof. */
  function addBay(kit, frame, [from, to], front, { storeys, brick }) {
    const rect = [from, to, front - 1.1, front];
    const height = storeys * STOREY - 0.4;
    kit.addMass(frame, rect, [-0.2, height], kit.surfaces.brick, brick);
    const walls = kit.wallsOf(frame, rect);
    for (let floor = 0; floor < storeys; floor++)
      for (const [wall, width] of [
        [walls.front, to - from - 0.6],
        [walls.left, 0.7],
        [walls.right, 0.7],
      ])
        addWindow(kit, wall, wall.length / 2, floor * STOREY + 0.6, [width, 2], "casement");
    kit.addMass(
      frame,
      [from - 0.15, to + 0.15, front - 1.25, front],
      [height, height + 0.18],
      kit.surfaces.render,
      COLOR.stone,
    );
  }

  /** Run a railed balcony along part of a house's front. */
  function addBalcony(kit, frame, [from, to], front, floor) {
    kit.addMass(
      frame,
      [from, to, front - 1.2, front],
      [floor - 0.14, floor + 0.04],
      kit.surfaces.render,
      COLOR.stone,
    );
    kit.addRailing(
      frame,
      [
        [from, front],
        [from, front - 1.15],
        [to, front - 1.15],
        [to, front],
      ],
      floor + 0.04,
      kit.COLOR.black,
    );
  }

  /** Lay a panel of glass in the front slope of a hipped roof, by the metres along that it spans and how far up the slope. */
  function addRoofGlass(kit, frame, [from, to], [low, high], front, { eaves, crown, inset }) {
    const slope = (u, t) =>
      frame.at(u, eaves + (crown - eaves) * t + 0.08, front - 0.25 + (inset + 0.25) * t);
    kit.addPanel(
      kit.surfaces.plain,
      [slope(from, low), slope(to, low), slope(to, high), slope(from, high)],
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      COLOR.glass,
    );
    for (let u = from; u <= to + 0.01; u += (to - from) / 6)
      kit.addPanel(
        kit.surfaces.plain,
        [
          slope(u - 0.04, low),
          slope(u + 0.04, low),
          slope(u + 0.04, high),
          slope(u - 0.04, high),
        ].map(([x, y, z]) => [x, y + 0.03, z]),
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
        COLOR.stone,
      );
  }

  /** Stand a small gabled dormer on the front slope of a hipped roof. */
  function addDormer(kit, frame, middle, front, eaves) {
    const rect = [middle - 0.8, middle + 0.8, front + 0.5, front + 3];
    kit.addMass(frame, rect, [eaves, eaves + 1.7], kit.surfaces.render, COLOR.stone, COLOR.slate);
    addWindow(kit, kit.wallsOf(frame, rect).front, 0.8, eaves + 0.35, [1, 1.15], "casement");
  }

  /** Put the roof that a house is described as having on it: two gables to the river, or a hipped roof with glass or dormers. */
  function addHouseRoof(kit, frame, house) {
    const { from, width, front, depth, storeys, brick, roof } = house;
    const eaves = STOREY * storeys;
    if (roof === "gables") {
      for (const side of [0, width / 2])
        kit.addGabledRange(frame, {
          from: from + side,
          width: width / 2,
          front,
          depth,
          eaves,
          ridge: eaves + 2.8,
          surface: kit.surfaces.brick,
          color: brick,
          roof: COLOR.slate,
          trim: COLOR.stone,
        });
      return;
    }
    const hipped = { eaves, crown: eaves + 2.8, inset: 3.4 };
    kit.addSlopedRoof(frame, [from, from + width, front, depth], { ...hipped, color: COLOR.slate });
    if (roof === "glazed")
      addRoofGlass(kit, frame, [from + 3.6, from + width - 3.6], [0.12, 0.92], front, hipped);
    else
      for (const share of [0.22, 0.5, 0.78])
        addDormer(kit, frame, from + width * share, front, eaves);
  }

  /**
   * Build one of the dark brick houses, with sashes under stone heads, its bay or balcony, its roof and its chimneys.
   * @param {object} kit The reach's building kit.
   * @param {{at: Function}} frame Its frame along the bank.
   * @param {object} house One of HOUSES.
   */
  function addHouse(kit, frame, house) {
    const { from, width, front, depth, storeys, brick, roof } = house;
    const eaves = STOREY * storeys;
    const rect = [from, from + width, front, depth];
    kit.addMass(frame, rect, [-0.2, eaves], kit.surfaces.brick, brick);
    const hasBay = roof !== "glazed";
    addWindows(kit, rect, frame, house, hasBay ? [1] : []);
    const bayAt = from + (width / Math.max(3, Math.round(width / 3.2))) * 1.5;
    if (hasBay) addBay(kit, frame, [bayAt - 1.4, bayAt + 1.4], front, house);
    else addBalcony(kit, frame, [from + 1.2, from + width - 1.2], front, STOREY * 2);
    if (roof === "dormers")
      addBalcony(kit, frame, [from + width * 0.45, from + width - 1], front, STOREY);
    kit.addBar(
      kit.wallsOf(frame, rect).front,
      [-0.15, width + 0.15],
      [eaves - 0.2, eaves],
      [0, 0.25],
      COLOR.stone,
    );
    addHouseRoof(kit, frame, house);
    for (const u of [from + 0.3, from + width - 1.5])
      kit.addChimney(frame, [u, u + 1.2, front + 5, front + 6.4], [eaves, eaves + 4.4], {
        pots: 3,
        color: brick,
        potColor: kit.COLOR.tile,
      });
  }

  /**
   * Build the terrace wall and the houses behind it.
   * @param {object} kit The reach's building kit.
   */
  function build(kit) {
    const [[x, z], [endX, endZ]] = BANK;
    const frame = kit.createFrame([x, z], [endX - x, endZ - z]);
    addTerraceWall(kit, frame);
    for (const house of HOUSES) addHouse(kit, frame, house);
  }

  /** Where the Middlesex bank and the island's edge grow rank: brambles and dead grass in a tangle, as [species, x, z, ...]. */
  function scrubPlants() {
    const random = seededRandom(2017);
    const { ground } = WeirPool.world.LEVELS;
    const [bramble, olive, straw] = [
      [0.235, 0.32, 0.2],
      [0.2, 0.3, 0.27],
      [0.13, 0.34, 0.4],
    ];
    const plant = (x, z, y, [species, tint, high, broad]) => [
      species,
      x,
      z,
      high * (0.7 + random() * 0.6),
      broad,
      y,
      tint,
    ];
    const kinds = [
      ["shrub", bramble, 1.3, 2.1],
      ["shrub", olive, 1, 1.7],
      ["reeds", straw, 0.9, 1.3],
    ];
    const pick = () => kinds[Math.floor(random() * kinds.length)];
    const scrub = [];
    for (let u = WALL.from - 4; u < WALL.to + 4; u += 0.75) {
      if (Math.abs(u - STEPS_ALONG - 0.7) < 1.4 || Math.abs(u - GANGWAY_ALONG) < 1.3) continue;
      const v = 0.2 + random() * 2.3;
      const height = v > 1.5 ? 2.2 : v > 0.5 ? 1.1 : 0.3;
      scrub.push(plant(...mapAt(u, v), height, pick()));
    }
    ISLAND_EDGE.slice(1).forEach((end, i) => {
      const run = frameBetween(ISLAND_EDGE[i], end);
      const [probeX, , probeZ] = run.at(1, 0, run.length / 2);
      const inward = pointInPolygon(probeX, probeZ, ISLAND) ? 1 : -1;
      for (let along = 0.5; along < run.length; along += 1.1) {
        const [x, , z] = run.at(inward * (0.5 + random() * 1.4), 0, along);
        scrub.push(plant(x, z, ground - 1.6 + random() * 0.4, pick()));
      }
    });
    return scrub;
  }

  /** Grow the willows, poplars and scrub of the island, and the garden shrubs, conifer and big trees of the Middlesex bank. */
  function listPlants() {
    const { eelPieGreenery, world } = WeirPool;
    const { ground } = world.LEVELS;
    const onIsland = [
      ["willow", 789, -3096, 9, 10],
      ["ash", 766, -3108, 14, 9],
      ["shrub", 762, -3105, 4.5, 6],
      ["willow", 744, -3121, 7.5, 8],
      ["oak", 741, -3128, 13, 10],
      ["ash", 783, -3101, 12, 8],
      ["oak", 725, -3141, 12, 9],
      ["shrub", 729, -3133, 4, 5.5],
      ["ash", 710, -3161, 11, 7],
      ["poplar", 777, -3101, 19, 6],
      ["poplar", 757, -3116, 21, 6],
      ["poplar", 752, -3119, 17, 5],
      ["poplar", 731, -3140, 20, 6],
      ["poplar", 718, -3155, 16, 5],
      ["shrub", 797, -3096, 3, 5],
      ["shrub", 776, -3097, 2.6, 4.5],
      ["shrub", 755, -3112, 3.2, 5],
      ["shrub", 735, -3126, 2.4, 4],
      ["shrub", 720, -3142, 3, 5],
      ["shrub", 706, -3167, 2.6, 4],
    ].map(([species, x, z, height, breadth]) => [species, x, z, height, breadth, ground - 0.9]);
    const onBank = [
      ["oak", -9, 12, 17, 14],
      ["ash", 20, 27, 18, 11],
      ["ash", 41, 28, 19, 11],
      ["cedar", 53, 6, 16, 8],
      ["oak", 31, 7.5, 15, 13],
      ["willow", 61, 1.5, 8, 7],
      ...[3, 13, 19, 27, 33, 40, 52, 57].map((u, i) => ["shrub", u, 5 + (i % 3) * 2.4, 1.5, 2.2]),
    ].map(([species, u, v, height, breadth]) => [
      species,
      ...mapAt(u, v),
      height,
      breadth,
      ground - 0.1,
    ]);
    return [...onIsland, ...onBank, ...scrubPlants()].map((plant) => eelPieGreenery.grow(plant));
  }

  return {
    SLALOM,
    piles,
    obstacles,
    replacedBuildings: REPLACED_BUILDINGS,
    draw,
    isInTheWay,
    build,
    listParts,
    listPlants,
  };
})();
