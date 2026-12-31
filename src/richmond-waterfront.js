/*
 * The buildings upstream of Richmond Canoe Club, as they show from across the river: the Lansdowne Boat House with its stepped white
 * gables over brick boat stores, a tall Victorian house of three gables with bay windows and a conservatory, a dark glazed block and
 * the low white building before it, and a flight of steps with dinghies drawn up beside it. Also the mud, towpath, growth and leaning trees of the Middlesex bank opposite. It is after
 * photographs, in textured parts from src/building-kit.js.
 */
WeirPool.richmondWaterfront = (() => {
  const { world, util } = WeirPool;
  const { ground: GROUND, tidal: TIDAL } = world.LEVELS;

  const PAINT = {
    white: 0xf1f1ec,
    paleBlue: 0xdbe3ea,
    topiary: 0x25331f,
    mud: 0x7d6a4c,
    clod: 0x5a4a34,
    tarmac: 0x948d88,
    dock: 0x4f7a38,
    sedge: 0x8b9354,
    hullWhite: 0xe8e8e2,
    brick: 0x8f5a44,
    brickDark: 0x5f3c2f,
    slate: 0x50535b,
    iron: 0x222426,
    door: 0x3c4544,
    doorLine: 0x272e2d,
    glassSky: 0x6b8794,
    lead: 0x8d9294,
    paving: 0xaaa396,
    dark: 0x45484d,
    darker: 0x303236,
    concrete: 0xaaa598,
    pot: 0xb8704c,
    bark: 0x5b4c3c,
  };

  /** The slipway: where it crosses the water's edge as [x, z], the way inland from there as a unit [x, z], and half its width. */
  const SLIPWAY = { edge: [1173.9, -2648], inland: [0.943, -0.334], halfWidth: 1.5 };

  /** Find the place on the bank so many metres inland of the slipway's foot and upstream of its middle, at a height. */
  function byTheSlipway(out, on, y) {
    const [[x, z], [nx, nz]] = [SLIPWAY.edge, SLIPWAY.inland];
    return [x + nx * out - nz * on, y, z + nz * out + nx * on];
  }

  /** The water's edge of the Middlesex bank across from the boathouses, going downstream. */
  const FAR_EDGE = [
    [1102, -2643.8],
    [1090.2, -2675.3],
    [1082.7, -2695.4],
  ];

  /** The leaning trees there, each by its foot, the top of its longest stem and how broad its head is. */
  const LEANERS = [
    { foot: [1098, -2647], top: [1104, 7.4, -2650], breadth: 6 },
    { foot: [1085.6, -2680], top: [1091.5, 6.2, -2678], breadth: 5 },
  ];

  /** The slipway and the verge with the dinghies on it, which no plant of chance should grow on. */
  const plots = [
    [
      [-1.5, -2.2],
      [3.8, -2.2],
      [3.8, 9.5],
      [1.9, 9.5],
      [1.9, 2.2],
      [-1.5, 2.2],
    ].map(([out, on]) => {
      const [x, , z] = byTheSlipway(out, on, 0);
      return [x, z];
    }),
  ];

  /** Tell whether a place is on the slipway or among the dinghies. */
  const isInTheWay = ({ x, z }) => plots.some((outline) => util.pointInPolygon(x, z, outline));

  /** Fix a window with a sill under it and a head over it to a wall. */
  function addSash(kit, wall, [s, foot, width, height], panes = [2, 2]) {
    kit.addBarredWindow(wall, [s - width / 2, foot, width, height], panes);
    kit.addBar(
      wall,
      [s - width / 2 - 0.18, s + width / 2 + 0.18],
      [foot - 0.2, foot - 0.08],
      [0, 0.22],
      PAINT.lead,
    );
    kit.addBar(
      wall,
      [s - width / 2 - 0.14, s + width / 2 + 0.14],
      [foot + height + 0.1, foot + height + 0.26],
      [0, 0.18],
      PAINT.white,
    );
  }

  /** Hang a balcony with a black rail out from a front, between two places along it, from v inland to as far out as edge. */
  function addBalcony(kit, frame, [u0, u1], y, [edge, v]) {
    kit.addMass(
      frame,
      [u0, u1, edge, v],
      [y - 0.16, y],
      kit.surfaces.plain,
      PAINT.iron,
      PAINT.lead,
    );
    kit.addRailing(
      frame,
      [
        [u0, v],
        [u0, edge],
        [u1, edge],
        [u1, v],
      ],
      y,
      PAINT.iron,
      1.05,
    );
  }

  /** Put a boat store's doors in a brick wall, under a soldier-course head, with a row of lights. */
  function addStoreDoors(kit, wall, middle, width, height) {
    const [from, to] = [middle - width / 2, middle + width / 2];
    const { plain } = kit.surfaces;
    kit.addPatch(wall, [from - 0.18, 0, width + 0.36, height + 0.3], plain, PAINT.brickDark, 0.02);
    kit.addPatch(wall, [from, 0, width, height], plain, PAINT.door, 0.04);
    for (let s = from + width / 4; s < to - 0.1; s += width / 4)
      kit.addBar(wall, [s - 0.035, s + 0.035], [0, height - 0.55], [0.02, 0.08], PAINT.doorLine);
    kit.addBarredWindow(wall, [from + 0.1, height - 0.45, width - 0.2, 0.35], [6, 1], {
      edge: 0.06,
    });
    for (const s of [from - 0.45, to + 0.45])
      kit.addBar(
        wall,
        [s - 0.16, s + 0.16],
        [0, height + 0.3],
        [0, 0.22],
        PAINT.brick,
        kit.surfaces.brick,
      );
  }

  /** Fill the head of a gable with glass between white mullions. */
  function addGableGlazing(kit, wall, [from, to], [foot, apex]) {
    const middle = (from + to) / 2;
    const half = (to - from) / 2;
    kit.clad(
      wall,
      [
        [from, foot],
        [to, foot],
        [middle, apex],
      ],
      kit.surfaces.plain,
      PAINT.glassSky,
      0.05,
    );
    for (const share of [-0.5, 0, 0.5]) {
      const s = middle + share * half;
      const top = foot + (apex - foot) * (1 - Math.abs(share));
      kit.addBar(wall, [s - 0.05, s + 0.05], [foot, top], [0.04, 0.1], PAINT.white);
    }
    kit.addBar(wall, [from, to], [foot - 0.08, foot + 0.04], [0.04, 0.12], PAINT.white);
  }

  /**
   * Build one of the Lansdowne house's three white gabled bays: a floor of brick above the boat stores, two white floors of tall
   * glazing, and a black-railed balcony at each of the three.
   * @param {object} kit From createBuildingKit.
   * @param {object} frame The boathouse row's frame.
   * @param {{from: number, width: number, set: number}} bay Where it starts along the row, how wide it is and how far it is set back.
   */
  function addGlazedBay(kit, frame, { from, width, set }) {
    const [eaves, ridge] = [11.2, 14.4];
    kit.addGabledRange(frame, {
      from,
      width,
      front: set,
      depth: 16,
      eaves,
      ridge,
      base: 3.9,
      color: PAINT.white,
      roof: PAINT.slate,
      trim: PAINT.white,
    });
    const wall = kit.createWall(frame, [from, set], [from + width, set]);
    const middle = width / 2;
    kit.cladStrip(wall, [3.9, 6], kit.surfaces.brick, PAINT.brick, 0.02);
    for (const foot of [3.95, 6.45, 8.95]) {
      kit.addTallPanes(wall, [0.6, foot + 0.05, width - 1.2, 1.95], 4);
      addBalcony(kit, frame, [from + 0.3, from + width - 0.3], foot, [set - 1.1, set]);
    }
    addGableGlazing(kit, wall, [middle - 1.7, middle + 1.7], [eaves + 0.1, ridge - 0.8]);
    kit.addBar(
      wall,
      [middle - 0.06, middle + 0.06],
      [ridge, ridge + 0.8],
      [0.4, 0.52],
      PAINT.white,
    );
  }

  /** Build the Lansdowne Boat House along its share of the boathouse row. */
  function addLansdowne(kit, rowLine) {
    const [[x, z], [endX, endZ]] = rowLine;
    const frame = kit.createFrame([x, z], [endX - x, endZ - z]);
    const [from, to] = [41, Math.hypot(endX - x, endZ - z)];
    const width = to - from;
    kit.addMass(frame, [from, to, 0, 4], [0, 3.9], kit.surfaces.brick, PAINT.brick, PAINT.paving);
    kit.addMass(frame, [from, to, 4, 16], [0, 3.9], kit.surfaces.brick, PAINT.brick);
    const ground = kit.createWall(frame, [from, 0], [to, 0]);
    const bay = width / 3;
    for (let i = 0; i < 3; i++) {
      addStoreDoors(kit, ground, (i + 0.5) * bay, bay - 1.5, 2.85);
      addGlazedBay(kit, frame, { from: from + i * bay, width: bay, set: i === 1 ? 1.5 : 1.9 });
    }
    kit.addBar(ground, [0, width], [3.55, 3.95], [0, 0.18], PAINT.white);
    kit.addChimney(frame, [from + bay - 0.35, from + bay + 0.35, 9, 10.2], [10, 14.6], {
      pots: 2,
      color: PAINT.brick,
      potColor: PAINT.pot,
    });
  }

  /** Throw out a canted bay window of so many storeys from a front, its windows on all three faces. */
  function addCantedBay(kit, frame, [u0, u1], storeys, reach = 1.1) {
    const corners = [
      [u0, 0],
      [u0 + 0.8, -reach],
      [u1 - 0.8, -reach],
      [u1, 0],
    ];
    const top = storeys * 2.85 + 0.35;
    for (let i = 1; i < corners.length; i++) {
      const wall = kit.createWall(frame, corners[i - 1], corners[i]);
      kit.cladStrip(wall, [0, top], kit.surfaces.render, PAINT.paleBlue);
      const glazed = wall.length - (i === 2 ? 0.5 : 0.4);
      for (let storey = 0; storey < storeys; storey++)
        addSash(
          kit,
          wall,
          [wall.length / 2, storey * 2.85 + 0.85, glazed, 1.65],
          [i === 2 ? 3 : 1, 2],
        );
      kit.addBar(wall, [0, wall.length], [top - 0.14, top + 0.14], [-0.1, 0.16], PAINT.lead);
    }
    kit.addDeck(frame, corners, top + 0.14, PAINT.slate);
  }

  /** Build the conservatory standing out from the house's downstream end: white framed glass under a glazed gable. */
  function addConservatory(kit, frame, [u0, u1]) {
    const [front, eaves, ridge] = [-2, 3.4, 5.2];
    kit.addGabledRange(frame, {
      from: u0,
      width: u1 - u0,
      front,
      depth: 0,
      eaves,
      ridge,
      color: PAINT.white,
      roof: PAINT.glassSky,
      trim: PAINT.white,
    });
    const face = kit.createWall(frame, [u0, front], [u1, front]);
    kit.addBarredWindow(face, [0.2, 0.5, u1 - u0 - 0.4, 2.05], [5, 2], { glass: PAINT.glassSky });
    addGableGlazing(kit, face, [0.3, u1 - u0 - 0.3], [eaves + 0.05, ridge - 0.2]);
    for (const [start, end] of [
      [
        [u0, 0],
        [u0, front],
      ],
      [
        [u1, front],
        [u1, 0],
      ],
    ])
      kit.addBarredWindow(kit.createWall(frame, start, end), [0.2, 0.5, 1.6, 2.05], [2, 2], {
        glass: PAINT.glassSky,
      });
  }

  /** Build the tall white Victorian house: three pointed gables with bargeboards, bay windows, a porch and chimneys. */
  function addVictorianHouse(kit) {
    const [start, end] = [
      [1184.6, -2659],
      [1188, -2644],
    ];
    const frame = kit.createFrame(start, [end[0] - start[0], end[1] - start[1]]);
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const width = length / 3;
    const gables = [
      { front: -0.55, eaves: 9.8, ridge: 14.2 },
      { front: 0, eaves: 8.6, ridge: 12.2 },
      { front: -0.3, eaves: 8.8, ridge: 12.8 },
    ];
    gables.forEach(({ front, eaves, ridge }, i) => {
      const from = i * width;
      kit.addGabledRange(frame, {
        from,
        width,
        front,
        depth: 11,
        eaves,
        ridge,
        color: PAINT.paleBlue,
        roof: PAINT.slate,
        trim: PAINT.white,
      });
      const wall = kit.createWall(frame, [from, front], [from + width, front]);
      const middle = width / 2;
      for (const side of [-0.55, 0.55]) addSash(kit, wall, [middle + side, 6.45, 0.85, 1.75]);
      addSash(kit, wall, [middle, eaves + 0.35, 0.9, 1.15]);
      for (const y of [5.95, eaves])
        kit.addBar(wall, [0.1, width - 0.1], [y, y + 0.16], [0, 0.14], PAINT.lead);
      kit.addBar(
        wall,
        [middle - 0.05, middle + 0.05],
        [ridge - 0.5, ridge + 1],
        [0.44, 0.54],
        PAINT.white,
      );
    });
    addConservatory(kit, frame, [0.4, width - 0.4]);
    const first = kit.createWall(frame, [0, 0], [width, 0]);
    for (const side of [-1.1, 1.1]) addSash(kit, first, [width / 2 + side, 4.3, 0.95, 1.4]);
    const [rightX, , rightZ] = frame.at(0, 0, -0.3);
    const rightFrame = kit.createFrame([rightX, rightZ], [end[0] - start[0], end[1] - start[1]]);
    addCantedBay(kit, rightFrame, [2 * width + 0.45, length - 0.45], 3);
    for (const u of [width, 2 * width])
      kit.addChimney(frame, [u - 0.4, u + 0.4, 3.6, 5.2], [8, 13], {
        pots: 3,
        color: PAINT.brick,
        potColor: PAINT.pot,
      });
  }

  /**
   * Build a flat-roofed dark block: brick stores below, floors of wide glazing with balconies, and a top floor set back under a
   * thin roof.
   * @param {object} kit From createBuildingKit.
   * @param {number[][]} line Its front's ends as [x, z], left first as seen from the river.
   * @param {{depth: number, floors: number, bays: number}} shape How deep, how many floors of glass and how many bays.
   */
  function addDarkBlock(kit, [start, end], { depth, floors, bays }) {
    const right = [end[0] - start[0], end[1] - start[1]];
    const frame = kit.createFrame(start, right);
    const length = Math.hypot(...right);
    const top = 3 + floors * 2.8;
    const { render, brick, plain } = kit.surfaces;
    kit.addMass(frame, [0, length, 0, depth], [0, 3], brick, PAINT.brickDark, PAINT.paving);
    kit.addMass(frame, [0, length, 0.6, depth], [3, top], render, PAINT.dark, PAINT.lead);
    const ground = kit.createWall(frame, [0, 0], [length, 0]);
    const bay = length / bays;
    for (let i = 0; i < bays; i++) addStoreDoors(kit, ground, (i + 0.5) * bay, bay - 1.3, 2.4);
    const wall = kit.createWall(frame, [0, 0.6], [length, 0.6]);
    for (let floor = 0; floor < floors; floor++) {
      const y = 3 + floor * 2.8;
      for (let i = 0; i < bays; i++) {
        kit.addTallPanes(wall, [i * bay + 0.45, y + 0.1, bay - 0.9, 2.3], 3, PAINT.lead);
        if ((i + floor) % 2 === 0 || floor === 0)
          addBalcony(kit, frame, [i * bay + 0.2, (i + 1) * bay - 0.2], y + 0.06, [-0.55, 0.6]);
      }
      kit.addBar(wall, [0, length], [y + 2.55, y + 2.72], [0, 0.1], PAINT.white);
    }
    for (let i = 0; i <= bays; i++)
      kit.addBar(wall, [i * bay - 0.18, i * bay + 0.18], [3, top + 0.2], [0, 0.45], PAINT.darker);
    kit.addMass(frame, [1.2, length - 1.2, 2.2, depth], [top, top + 2.4], render, PAINT.darker);
    const attic = kit.createWall(frame, [1.2, 2.2], [length - 1.2, 2.2]);
    kit.addTallPanes(attic, [0.4, top + 0.1, attic.length - 0.8, 2], bays * 3, PAINT.lead);
    kit.addRailing(
      frame,
      [
        [0.15, 0.75],
        [length - 0.15, 0.75],
      ],
      top,
      PAINT.lead,
    );
    kit.addMass(
      frame,
      [0.8, length - 0.8, 1.4, depth + 0.2],
      [top + 2.4, top + 2.6],
      plain,
      PAINT.white,
      PAINT.lead,
    );
  }

  /** Add a flat four-cornered face, seen from either side. */
  function addFlat(kit, corners, color) {
    kit.addPanel(
      kit.surfaces.plain,
      corners,
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      color,
    );
  }

  /** The flight of steps there: how far inland it starts and at what height, and the rise, going and number of its steps. */
  const FLIGHT = { head: 1.75, top: GROUND + 0.08, rise: 0.2, going: 0.225, count: 17 };
  /** Which way the flight runs, as an angle that turns +X inland and +Z upstream. */
  const flightAngle = Math.atan2(-SLIPWAY.inland[1], SLIPWAY.inland[0]);

  /** Put a geometry laid out as metres inland, height and metres upstream of the middle of the steps in its place. */
  const setBySteps = (geometry) =>
    geometry.rotateY(flightAngle).translate(SLIPWAY.edge[0], 0, SLIPWAY.edge[1]);

  /** Lay the solid stone steps, each with a worn tread that overhangs its darker riser, weedy where the water reaches. */
  function treadParts() {
    const { head, top, rise, going, count } = FLIGHT;
    const { halfWidth } = SLIPWAY;
    const random = util.seededRandom(2648);
    const foot = TIDAL - 0.9;
    return Array.from({ length: count }, (_, i) => {
      const y = top - i * rise;
      const [inner, outer] = [i ? head - (i - 1) * going : 3.6, head - i * going];
      const isWet = y < TIDAL + 0.65;
      const [tread, riser] = isWet ? [0x6b6b50, 0x43452f] : [0xb1aa99, 0x716a5b];
      const shade = new THREE.Color(tread).multiplyScalar(0.92 + random() * 0.14).getHex();
      const long = inner - outer;
      const deep = Math.max(0.1, y - 0.05 - foot);
      return [
        {
          geometry: new THREE.BoxGeometry(long, deep, halfWidth * 2).translate(
            (inner + outer) / 2,
            y - 0.05 - deep / 2,
            0,
          ),
          color: riser,
        },
        {
          geometry: new THREE.BoxGeometry(long + 0.03, 0.05, halfWidth * 2).translate(
            (inner + outer) / 2 - 0.015,
            y - 0.025,
            0,
          ),
          color: shade,
        },
      ];
    }).flat();
  }

  /** Wall each side of the steps with a sloping coping, and run a handrail down one of them. */
  function cheekParts() {
    const { head, top, rise, going, count } = FLIGHT;
    const [wide, outer] = [0.3, head - count * going];
    const pitch = rise / going;
    const heightAt = (out) => top + 0.16 - Math.max(0, head - out) * pitch;
    const slab = (low, high, width, on) => {
      const outline = new THREE.Shape([
        new THREE.Vector2(3.6, low(3.6)),
        new THREE.Vector2(3.6, high(3.6)),
        new THREE.Vector2(head, high(head)),
        new THREE.Vector2(outer, high(outer)),
        new THREE.Vector2(outer, low(outer)),
        new THREE.Vector2(head, low(head)),
      ]);
      return new THREE.ExtrudeGeometry(outline, { depth: width, bevelEnabled: false }).translate(
        0,
        0,
        on - width / 2,
      );
    };
    const rail = (out, up) => [out, heightAt(out) + up, SLIPWAY.halfWidth + wide / 2];
    const posts = [3.3, head, 0.75, -0.25, -1.1];
    const { rod } = WeirPool.boatFittings;
    return [
      ...[-1, 1].flatMap((side) => {
        const on = side * (SLIPWAY.halfWidth + wide / 2);
        return [
          { geometry: slab(() => TIDAL - 1.4, heightAt, wide, on), color: 0x827a69 },
          {
            geometry: slab(heightAt, (out) => heightAt(out) + 0.07, wide + 0.08, on),
            color: 0xb5ae9e,
          },
        ];
      }),
      ...posts.map((out) => rod(rail(out, 0), rail(out, 0.95), 0.022, PAINT.iron, 6)),
      ...[0.5, 0.95].flatMap((up) => [
        rod(rail(3.3, up), rail(head, up), 0.024, PAINT.iron, 6),
        rod(rail(head, up), rail(-1.1, up), 0.024, PAINT.iron, 6),
      ]),
    ];
  }

  /**
   * Build the flight of stone steps from the towpath down into the river.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  const stepParts = () =>
    [...treadParts(), ...cheekParts()].map(({ geometry, color }) => ({
      geometry: setBySteps(geometry),
      color,
    }));

  /** The pair of dinghies drawn up on the verge beside the steps, as src/houseboats.js builds them. */
  const laidUpDinghies = [
    [2.9, 4.2, 0x2f6ea8],
    [2.6, 7.6, 0xe6e3da],
  ].map(([out, on, color]) => {
    const [x, , z] = byTheSlipway(out, on, 0);
    return {
      x,
      z,
      angle: flightAngle,
      length: 2.8,
      beam: 1.32,
      kind: "dinghy",
      color,
      roof: 0x8a6d4a,
      lift: GROUND - TIDAL + 0.22,
    };
  });

  /** Find the height of the tidal bank's face so many metres inland of the water's edge. */
  function heightInland(inland) {
    const rows = world.BANK_PROFILES.tidal;
    const next = rows.findIndex(([out]) => out <= inland);
    if (next <= 0) return rows.at(next)[1];
    const [[out0, y0], [out1, y1]] = [rows[next - 1], rows[next]];
    return util.lerp(y0, y1, (out0 - inland) / (out0 - out1));
  }

  /**
   * Grow a clump of leaves fanning out from a root on the mud.
   * @param {object} kit From createBuildingKit.
   * @param {number[]} root Where it grows as [x, y, z].
   * @param {{blades: number, reach: number, rise: number, wide: number, color: number}} leaf How many leaves and how each lies.
   * @param {function(): number} random Numbers from 0 to 1.
   */
  function addClump(kit, [x, y, z], { blades, reach, rise, wide, color }, random) {
    for (let i = 0; i < blades; i++) {
      const turn = ((i + random()) / blades) * Math.PI * 2;
      const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
      const long = reach * (0.7 + random() * 0.6);
      const at = (share, aside, lift) => [
        x + dx * long * share - dz * aside,
        y + rise * lift,
        z + dz * long * share + dx * aside,
      ];
      addFlat(kit, [at(0, 0, 0), at(0.6, wide, 1), at(1, 0, 0.6), at(0.6, -wide, 1)], color);
    }
  }

  /** Scatter the broad-leaved plants, tussocks and clods of the foreshore over the face of the Middlesex bank. */
  function addForeshorePlants(kit) {
    const random = util.seededRandom(1761);
    const kinds = [
      { blades: 7, reach: 0.45, rise: 0.32, wide: 0.13, color: PAINT.dock },
      { blades: 16, reach: 0.7, rise: 0.4, wide: 0.02, color: PAINT.sedge },
      { blades: 5, reach: 0.3, rise: 0.07, wide: 0.2, color: PAINT.clod },
    ];
    FAR_EDGE.slice(1).forEach(([toX, toZ], i) => {
      const [x, z] = FAR_EDGE[i];
      const length = Math.hypot(toX - x, toZ - z);
      const [westX, westZ] = [(toZ - z) / length, (x - toX) / length];
      for (let along = 0; along < length; along += 0.35) {
        const inland = -0.3 + random() * 1.1;
        const share = along / length;
        const root = [
          util.lerp(x, toX, share) + westX * inland,
          heightInland(inland) + 0.06,
          util.lerp(z, toZ, share) + westZ * inland,
        ];
        const pick = random();
        addClump(kit, root, kinds[pick < 0.35 ? 0 : pick < 0.5 ? 1 : 2], random);
      }
    });
  }

  /** Coat the foot of the Middlesex bank in mud, and lay the tarmac towpath with its concrete edge along the top. */
  function addFarBank(kit) {
    const [bankTop, ...face] = world.BANK_PROFILES.tidal;
    const muddy = face.filter(([, y]) => y < 1.3);
    const rows = (line, steps) =>
      line.slice(1).forEach(([toX, toZ], i) => {
        const [x, z] = line[i];
        const length = Math.hypot(toX - x, toZ - z);
        const [westX, westZ] = [(toZ - z) / length, (x - toX) / length];
        const at = ([px, pz], inland, y) => [px + westX * inland, y, pz + westZ * inland];
        for (const [[near, high], [far, low], color] of steps)
          addFlat(
            kit,
            [
              at([x, z], near, high),
              at([toX, toZ], near, high),
              at([toX, toZ], far, low),
              at([x, z], far, low),
            ],
            color,
          );
      });
    const lift = ([out, y]) => [out, y + 0.05];
    const path = GROUND + 0.09;
    rows(FAR_EDGE, [
      ...muddy.slice(1).map((end, i) => [lift(muddy[i]), lift(end), PAINT.mud]),
      [[bankTop[0] + 0.7, path + 0.08], [bankTop[0] + 0.95, path + 0.08], PAINT.concrete],
      [[bankTop[0] + 0.95, path], [bankTop[0] + 3.4, path], PAINT.tarmac],
    ]);
  }

  /** Add a tapering five-sided stem from one point to another. */
  function addStem(kit, from, to, radius) {
    const ringAt = ([x, y, z], r) =>
      Array.from({ length: 5 }, (_, i) => {
        const angle = (i / 5) * Math.PI * 2;
        return [x + Math.cos(angle) * r, y, z + Math.sin(angle) * r];
      });
    const [low, high] = [ringAt(from, radius), ringAt(to, radius * 0.5)];
    for (let i = 0; i < 5; i++)
      kit.addPanel(
        kit.surfaces.plain,
        [low[(i + 1) % 5], low[i], high[i], high[(i + 1) % 5]],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
        PAINT.bark,
      );
  }

  /** List the three stem tops of a leaning tree, the longest first. */
  function stemTops({ foot: [x, z], top: [tx, ty, tz] }) {
    return [
      [1, 0, 0],
      [0.55, -1.4, 0.9],
      [0.7, 0.9, -1.6],
    ].map(([share, aside, on]) => [
      x + (tx - x) * share + aside,
      ty - (1 - share) * 2,
      z + (tz - z) * share + on,
    ]);
  }

  /**
   * List the growth of the Middlesex bank across the water: broad-leaved plants and tussocks on the mud, and the heads of the leaning
   * trees.
   * @returns {object[]} Plants as src/planting.js describes them.
   */
  function listPlants() {
    const random = util.seededRandom(2203);
    const rows = [
      { species: "reeds", every: 1.9, aside: [0.3, 1], foot: [0.2, 0.7], height: [0.5, 1] },
      { species: "shrub", every: 1.7, aside: [0.8, 2.6], foot: [0.8, 2.2], height: [0.6, 1.4] },
    ];
    const fringe = rows
      .flatMap((row) => WeirPool.planting.plantRow(FAR_EDGE.toReversed(), random, row))
      .map((plant) => ({
        ...plant,
        breadth: plant.height * 1.5,
        tint: plant.species === "shrub" ? [0.24 + random() * 0.05, 0.42, 0.3] : undefined,
        staysGreen: true,
      }));
    const heads = LEANERS.flatMap((tree) =>
      stemTops(tree).map(([x, y, z], i) => ({
        species: "shrub",
        x,
        z,
        y: y - 1.2,
        height: tree.breadth * (i ? 0.4 : 0.55),
        breadth: tree.breadth * (i ? 0.65 : 0.9),
        tint: [0.23, 0.36, 0.29],
        staysGreen: true,
      })),
    );
    return [...fringe, ...heads];
  }

  /**
   * Build the low white building before the dark block, with its row of clipped round shrubs along the front.
   * @param {object} kit From createBuildingKit.
   * @param {number[][]} line Its front's ends as [x, z], left first as seen from the river.
   */
  function addWhiteLodge(kit, [start, end]) {
    const right = [end[0] - start[0], end[1] - start[1]];
    const frame = kit.createFrame(start, right);
    const length = Math.hypot(...right);
    kit.addMass(frame, [0, length, 0, 5], [0, 3.4], kit.surfaces.render, PAINT.white, PAINT.lead);
    const wall = kit.createWall(frame, [0, 0], [length, 0]);
    for (let i = 0; i < 5; i++) {
      const s = ((i + 0.5) * length) / 5;
      const ring = Array.from({ length: 10 }, (_, k) => {
        const turn = (k / 10) * Math.PI * 2;
        return [s + Math.cos(turn) * 0.45, 2.1 + Math.sin(turn) * 0.6];
      });
      kit.clad(wall, ring, kit.surfaces.plain, PAINT.topiary, 0.12);
      kit.addBar(wall, [s - 0.05, s + 0.05], [0, 1.6], [0.04, 0.12], PAINT.bark);
    }
  }

  /** Park the white van before the boat house's middle doors. */
  function vanMesh(rowLine) {
    const [[x, z], [endX, endZ]] = rowLine;
    const length = Math.hypot(endX - x, endZ - z);
    const [rightX, rightZ] = [(endX - x) / length, (endZ - z) / length];
    const along = 41 + (length - 41) / 2;
    const position = [x + rightX * along - rightZ * 1.3, GROUND, z + rightZ * along + rightX * 1.3];
    const parts = WeirPool.carModels.parts({
      position,
      angle: Math.atan2(rightX, rightZ),
      paint: 0xf2f3f1,
      kind: "van",
    });
    const mesh = new THREE.Mesh(
      util.mergeParts(parts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }),
    );
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Build everything here.
   * @param {number[][]} rowLine The two ends of the line of the boathouses' fronts, as src/richmond-boathouses.js lays it.
   * @returns {THREE.Group} A mesh for each of the kit's materials.
   */
  function build(rowLine) {
    const kit = WeirPool.createBuildingKit({ name: "richmond-waterfront", seed: 2659 });
    addLansdowne(kit, rowLine);
    addVictorianHouse(kit);
    addDarkBlock(
      kit,
      [
        [1188.6, -2641.6],
        [1193.4, -2634],
      ],
      { depth: 9, floors: 2, bays: 3 },
    );
    addWhiteLodge(kit, [
      [1185.4, -2640.6],
      [1190.6, -2632.2],
    ]);
    addFarBank(kit);
    addForeshorePlants(kit);
    for (const tree of LEANERS) {
      const [x, z] = tree.foot;
      for (const top of stemTops(tree)) addStem(kit, [x, 0.2, z], top, 0.28);
    }
    kit.addMeshes();
    kit.group.add(vanMesh(rowLine));
    return kit.group;
  }

  return { isInTheWay, listPlants, laidUpDinghies, stepParts, build };
})();
