/*
 * The yard on Swan Island: the broad concrete slip that is its upstream end, boats ashore, a travelling gantry, trestles, vehicles and
 * what lies about. The slip, the pale blue trestles, the rusty sheet piling and the frame before the big shed are after photographs
 * from the air and from the slip, and the orange gantry and a fire boat ashore after the shipyard's own. Just where each of the
 * smaller things stands is made up.
 */
WeirPool.swanIslandYard = (() => {
  const { world, util, houseboats } = WeirPool;
  const { boxAt, rodBetween, mergeParts, seededRandom, lerp } = util;
  const GROUND = world.LEVELS.ground;
  const COLOR = {
    gantry: 0xc9744a,
    timber: 0x6f5b43,
    pile: 0x5d4d3a,
    steel: 0x8d9292,
    rust: 0x7a4a33,
    blue: 0x2f5fae,
    green: 0x3f6b4a,
    white: 0xe9e7df,
    dark: 0x2c2e30,
    concrete: 0xb3aa95,
    paleConcrete: 0xbcb4a0,
    weed: 0x7c7a5e,
    darkRust: 0x54382c,
    paleBlue: 0x7fb6d2,
  };
  const { SLIP } = WeirPool.radnorMoorings;
  /** Height in metres of the slip where the island ends. */
  const SLIP_FOOT = -0.3;
  /** Metres that the retaining wall beside the slip goes on down it at the height of the yard. */
  const WALL_LENGTH = 9;

  /** Boats that are propped up about the yard, drawn with the moored cruisers of the reach. */
  const cruisers = [
    { x: -757.3, z: -1020.6, angle: 0.4, length: 8.6, style: 1, prop: 0.75 },
    { x: -761.6, z: -1031.2, angle: Math.PI + 0.4, length: 9.4, style: 4, prop: 0.8 },
    { x: -765.4, z: -996.9, angle: 0.69, length: 6.4, style: 1, prop: 0.6 },
    { x: -781.2, z: -1036.4, angle: 1.1, length: 7, style: 3, prop: 0.65 },
  ].map((boat) => ({ ...boat, level: GROUND + boat.prop + boat.length * 0.05 }));

  /** Bigger boats ashore: one beside the big shed, and one under the gantry before its open end. */
  const FIRE_BOAT = { x: -753.6, z: -1006.9, angle: 0.5, length: 10.4, kind: "workboat" };
  const GANTRY_BOAT = { x: -759.7, z: -999.2, angle: 0.594, length: 7.4, kind: "workboat" };

  /** Put parts built about an origin at a map position, turned and raised. */
  const placed = (parts, { x, z, angle }, height) =>
    parts.map(({ geometry, color }) => ({
      geometry: geometry.rotateY(angle).translate(x, height, z),
      color,
    }));

  /** Find a map position across and along from a thing that faces an angle. */
  const beside = ({ x, z, angle }, across, along) => [
    x + Math.cos(angle) * across + Math.sin(angle) * along,
    z - Math.sin(angle) * across + Math.cos(angle) * along,
  ];

  /** Prop a boat up on blocks under its keel, with a stay against each side. */
  function propParts(boat, half, prop) {
    const parts = [];
    for (const share of [-0.32, 0, 0.24]) {
      const [x, z] = beside(boat, 0, boat.length * share);
      parts.push({
        geometry: boxAt(1.1, prop, 0.4, x, GROUND + prop / 2, z, boat.angle),
        color: COLOR.timber,
      });
    }
    for (const side of [-1, 1])
      for (const share of [-0.3, 0.12]) {
        const [footX, footZ] = beside(boat, side * (half + 0.35), boat.length * share);
        const [x, z] = beside(boat, side * half * 0.8, boat.length * share);
        parts.push({
          geometry: rodBetween([footX, GROUND, footZ], [x, GROUND + prop + 0.75, z], 0.06, 5),
          color: COLOR.rust,
        });
      }
    return parts;
  }

  /** Lay up the two bigger boats on heavy timbers. */
  function bigBoatParts() {
    const fire = { ...FIRE_BOAT, color: 0xa9aeb2, roof: 0xc4452c };
    const blue = { ...GANTRY_BOAT, color: 0x24489a, roof: 0xe9e9e4 };
    return [fire, blue].flatMap((boat) => [
      ...placed(houseboats.partsOf(boat), boat, GROUND + 1.75),
      ...[-0.28, 0.02, 0.26].map((share) => {
        const [x, z] = beside(boat, 0, boat.length * share);
        return {
          geometry: boxAt(3.2, 0.65, 0.4, x, GROUND + 0.33, z, boat.angle),
          color: COLOR.timber,
        };
      }),
    ]);
  }

  /** Build a travelling gantry of rusty orange steel over the boat under repair: two legged frames on wheels, joined at the top. */
  function gantryParts() {
    const [half, reach, height] = [2.9, 2.6, 7];
    const parts = [];
    const steel = (from, to, radius) =>
      parts.push({ geometry: rodBetween(from, to, radius, 4), color: COLOR.gantry });
    for (const across of [-half, half]) {
      for (const along of [-reach, reach]) {
        steel([across, 0.4, along], [across, height, along], 0.17);
        steel([across, height - 1.3, along], [across, height, along * 0.45], 0.09);
        steel([across, height - 1.3, along], [across * 0.6, height, along], 0.09);
        parts.push({ geometry: boxAt(0.35, 0.6, 0.6, across, 0.3, along), color: COLOR.dark });
      }
      steel([across, height, -reach], [across, height, reach], 0.15);
      steel([across, 0.65, -reach], [across, 0.65, reach], 0.15);
    }
    for (const along of [-reach, reach]) steel([-half, height, along], [half, height, along], 0.17);
    steel([-half, height + 0.05, 0], [half, height + 0.05, 0], 0.14);
    parts.push(
      { geometry: boxAt(1, 0.1, 1.6, half + 0.5, height - 1.7, reach - 0.8), color: COLOR.gantry },
      { geometry: rodBetween([0.8, height, 0], [0.8, 4.9, 0], 0.03, 4), color: COLOR.steel },
      { geometry: boxAt(0.5, 0.5, 0.5, 0.8, height - 0.3, 0), color: COLOR.dark },
    );
    return placed(parts, GANTRY_BOAT, GROUND);
  }

  /** Metres down the slip from its head, less than zero in the yard. */
  const downSlip = ([x, z]) =>
    (x - SLIP.head[0][0]) * SLIP.down[0] + (z - SLIP.head[0][1]) * SLIP.down[1];
  const slope = (GROUND - SLIP_FOOT) / downSlip(SLIP.foot[0]);
  /** Find the height of the concrete at a map position on the slip. */
  const slipHeight = (point) => GROUND - slope * Math.max(0, downSlip(point));
  /** The part of the island that the slip takes up. */
  const slip = [SLIP.head[0], ...SLIP.foot, SLIP.head[1]];

  /** Add the two ends of the slip's head to the outline of the island, so that its wall can stop there. */
  function fitIsland(outline) {
    return outline.flatMap((point, i) => {
      const next = outline[(i + 1) % outline.length];
      const corner = SLIP.head.find(
        (end) => util.closestOnPolyline(...end, [point, next]).distance < 0.25,
      );
      return corner ? [point, corner] : [point];
    });
  }

  /** Tell whether a point on the island's edge is beside the slip. */
  const isSlipEdge = (x, z) => downSlip([x, z]) > 0;

  /** Pour the slip in concrete bays, going on under the water, with sheet piling at its sides and a wall beside its upper half. */
  function slipParts() {
    const parts = [];
    const { down, submerged } = SLIP;
    const flat = (corners, color, lift = 0) => {
      const points = corners.map((corner) => [corner[0], slipHeight(corner) + lift, corner[1]]);
      const geometry = new THREE.BufferGeometry();
      const triangles = [points[0], points[1], points[2], points[0], points[2], points[3]];
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(triangles.flat(), 3));
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(12), 2));
      geometry.computeVertexNormals();
      parts.push({ geometry, color });
    };
    const ends = SLIP.foot.map(([x, z]) => [x + down[0] * submerged, z + down[1] * submerged]);
    const sides = [0, 1].map((side) => [SLIP.head[side], SLIP.foot[side], ends[side]]);
    const placeOn = (side, share) => {
      const [from, middle, to] = sides[side];
      const [a, b, part] =
        share < 0.8 ? [from, middle, share / 0.8] : [middle, to, share / 0.2 - 4];
      return [lerp(a[0], b[0], part), lerp(a[1], b[1], part)];
    };
    const bays = 10;
    for (let i = 0; i < bays; i++) {
      const [near, far] = [i / bays, (i + 1) / bays];
      const corners = [placeOn(0, near), placeOn(0, far), placeOn(1, far), placeOn(1, near)];
      flat(corners, i > 6 ? COLOR.weed : i % 2 ? COLOR.concrete : COLOR.paleConcrete);
      const joint = [corners[1], placeOn(0, far + 0.004), placeOn(1, far + 0.004), corners[2]];
      flat(joint, COLOR.timber, 0.012);
    }
    const piling = (from, to, topOf) => {
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const angle = Math.atan2(to[0] - from[0], to[1] - from[1]);
      const count = Math.round(length / 0.45);
      for (let i = 0; i < count; i++) {
        const share = (i + 0.5) / count;
        const point = [lerp(from[0], to[0], share), lerp(from[1], to[1], share)];
        const [top, foot] = [topOf(point), -1.6];
        parts.push({
          geometry: boxAt(
            i % 2 ? 0.22 : 0.4,
            top - foot,
            0.46,
            point[0],
            (top + foot) / 2,
            point[1],
            angle,
          ),
          color: i % 2 ? COLOR.rust : COLOR.darkRust,
        });
      }
    };
    piling(SLIP.head[0], SLIP.foot[0], (point) => slipHeight(point) + 0.06);
    piling(SLIP.head[1], SLIP.foot[1], (point) =>
      downSlip(point) < WALL_LENGTH ? GROUND + 0.08 : slipHeight(point) + 0.06,
    );
    for (const share of [0.02, 0.3, 0.58]) {
      const [x, z] = [
        lerp(SLIP.head[1][0], SLIP.foot[1][0], share),
        lerp(SLIP.head[1][1], SLIP.foot[1][1], share),
      ];
      parts.push({
        geometry: boxAt(0.26, 4.6, 0.26, x - 0.35, 1.6, z + 0.1, 0.4),
        color: COLOR.pile,
      });
    }
    return parts;
  }

  /** Stand two pale blue steel trestles for boats at the head of the slip. */
  function trestleParts() {
    const parts = [];
    for (const [x, z] of [
      [-754.2, -996.4],
      [-751.6, -992.6],
    ]) {
      const spot = { x, z, angle: 0.594 };
      const height = slipHeight([x, z]);
      const beams = [
        ...[-1.5, 1.5].map((along) => boxAt(5, 0.22, 0.22, 0, 0.75, along)),
        ...[-2.1, 0, 2.1].map((across) => boxAt(0.2, 0.2, 3.2, across, 0.55, 0)),
        ...[-2.1, 2.1].flatMap((across) =>
          [-1.5, 1.5].map((along) => boxAt(0.2, 0.7, 0.2, across, 0.3, along)),
        ),
      ].map((geometry) => ({ geometry, color: COLOR.paleBlue }));
      parts.push(...placed(beams, spot, height));
    }
    return parts;
  }

  /** Park a car, a van or a pickup, by its size, the share of its length that the cab takes up, and where that is. */
  function vehicleParts(spot, { length, height, cab, back }, color) {
    const wheel = (x, z) => ({
      geometry: new THREE.CylinderGeometry(0.33, 0.33, 0.2, 10)
        .rotateZ(Math.PI / 2)
        .translate(x, 0.33, z),
      color: COLOR.dark,
    });
    const [body, long, middle] = [0.95, length * cab, length * back];
    return placed(
      [
        { geometry: boxAt(1.78, body - 0.3, length, 0, 0.3 + (body - 0.3) / 2, 0), color },
        {
          geometry: boxAt(1.62, height - body, long, 0, (height + body) / 2, middle),
          color: 0x2b343a,
        },
        { geometry: boxAt(1.64, 0.08, long * 0.94, 0, height, middle), color },
        ...[-0.32, 0.32].flatMap((share) => [-0.82, 0.82].map((x) => wheel(x, length * share))),
      ],
      spot,
      GROUND,
    );
  }

  /** Park what is usually about the yard. */
  function parkedParts() {
    const car = { length: 4.3, height: 1.45, cab: 0.52, back: -0.06 };
    const van = { length: 5.4, height: 2.3, cab: 0.8, back: -0.08 };
    const pickup = { length: 5.2, height: 1.75, cab: 0.34, back: 0.04 };
    return [
      ...vehicleParts({ x: -763.4, z: -1022.9, angle: 0.5 }, van, 0x8f9699),
      ...vehicleParts({ x: -768.9, z: -1034.7, angle: 0.45 }, car, 0xb9bfc1),
      ...vehicleParts({ x: -767.6, z: -1041.8, angle: 1.95 }, pickup, 0x27459c),
      ...vehicleParts({ x: -789, z: -1036.4, angle: 0.95 }, car, 0x3b4146),
    ];
  }

  /** Stand mooring piles in the water along the river side of the island. */
  function pileParts() {
    return WeirPool.radnorMoorings.PILES.map(([x, z]) => ({
      geometry: new THREE.CylinderGeometry(0.16, 0.2, 7, 7).translate(x, 1.9, z),
      color: COLOR.pile,
    }));
  }

  /** Stack planks by the edge of the yard. */
  function plankParts(spot, count, random) {
    return Array.from({ length: count }, (_, i) => ({
      geometry: boxAt(
        0.95 + random() * 0.3,
        0.13,
        3 + random() * 1.4,
        spot.x,
        GROUND + 0.2 + i * 0.15,
        spot.z,
        spot.angle + (random() - 0.5) * 0.08,
      ),
      color: i % 3 ? COLOR.timber : 0x9a835f,
    }));
  }

  /** Turn a rowing boat upside down on two trestles. */
  function upturnedParts(spot, color) {
    const hull = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)
      .scale(0.62, 0.5, 1.7)
      .translate(0, 0.45, 0);
    const parts = [
      { geometry: hull, color },
      { geometry: boxAt(1.4, 0.45, 0.1, 0, 0.23, -0.9), color: COLOR.timber },
      { geometry: boxAt(1.4, 0.45, 0.1, 0, 0.23, 0.9), color: COLOR.timber },
    ];
    return placed(parts, spot, GROUND);
  }

  /** Scatter the rest of a boatyard's things: drums, a skip, a container, spars on trestles, ladders, a trailer and engine crates. */
  function clutterParts() {
    const random = seededRandom(1962);
    const parts = [
      ...plankParts({ x: -761.6, z: -1033.8, angle: 0.4 }, 6, random),
      ...plankParts({ x: -770.2, z: -1003.4, angle: 0.6 }, 4, random),
      ...plankParts({ x: -756.4, z: -1013.9, angle: 0.42 }, 7, random),
      ...upturnedParts({ x: -757.8, z: -1024, angle: 0.5 }, 0x7d5532),
      ...upturnedParts({ x: -751.6, z: -1000.6, angle: 0.6 }, COLOR.white),
      ...upturnedParts({ x: -785.6, z: -1039.5, angle: 0.7 }, 0x3f6b8c),
    ];
    const box = (size, [x, z], angle, color, foot = 0) =>
      parts.push({
        geometry: boxAt(...size, x, GROUND + foot + size[1] / 2, z, angle),
        color,
      });
    box([1.8, 1.25, 3.2], [-766.6, -1026.8], 0.4, COLOR.green);
    box([1.1, 1.2, 0.8], [-762.9, -1009.4], 0.45, COLOR.green);
    box([1.1, 1.2, 0.8], [-763.6, -1010.6], 0.5, COLOR.green);
    for (const [x, z] of [
      [-757.8, -1010.6],
      [-766.1, -996.6],
      [-770.4, -1038.4],
    ]) {
      box([1.2, 0.14, 1], [x, z], random() * 3, 0x9a835f);
      box(
        [0.9, 0.7 + random() * 0.4, 0.8],
        [x, z],
        random() * 3,
        random() < 0.5 ? 0x7f8b92 : COLOR.white,
        0.14,
      );
    }
    for (const [x, z] of [
      [-758.6, -1011.4],
      [-763.9, -999],
      [-771.3, -1040.6],
      [-764.6, -1000.6],
    ])
      for (let i = 0; i < 4; i++) {
        const [dx, dz] = [
          (i % 2) * 0.66 + random() * 0.1,
          Math.floor(i / 2) * 0.68 + random() * 0.1,
        ];
        parts.push({
          geometry: new THREE.CylinderGeometry(0.29, 0.29, 0.88, 9).translate(
            x + dx,
            GROUND + 0.44,
            z + dz,
          ),
          color: [COLOR.blue, COLOR.rust, 0x2f7a5a, COLOR.dark][Math.floor(random() * 4)],
        });
      }
    for (const [x, z] of [
      [-762.2, -1021],
      [-765.8, -1030.1],
    ]) {
      for (const share of [-2.6, 2.6])
        box([0.9, 0.8, 0.1], [x - share * 0.42, z - share * 0.9], 0.43, COLOR.timber);
      for (const offset of [-0.25, 0.05, 0.3])
        parts.push({
          geometry: rodBetween(
            [x + offset - 1.9, GROUND + 0.88, z - 4.1],
            [x + offset + 1.9, GROUND + 0.88, z + 4.1],
            0.07,
            6,
          ),
          color: offset > 0 ? COLOR.steel : 0xa67c4a,
        });
    }
    return parts;
  }

  /** Lean a ladder against a boat ashore. */
  function ladderParts(boat, half) {
    const parts = [];
    for (const step of [-0.22, 0.22]) {
      const [footX, footZ] = beside(boat, half + 0.9, step - 1.4);
      const [x, z] = beside(boat, half, step - 1.4);
      parts.push({
        geometry: rodBetween([footX, GROUND, footZ], [x, GROUND + 3.2, z], 0.03, 4),
        color: COLOR.steel,
      });
    }
    for (let i = 1; i < 10; i++) {
      const across = half + 0.9 * (1 - i / 10);
      const [from, to] = [-0.22, 0.22].map((step) => {
        const [x, z] = beside(boat, across, step - 1.4);
        return [x, GROUND + i * 0.32, z];
      });
      parts.push({ geometry: rodBetween(from, to, 0.02, 4), color: COLOR.steel });
    }
    return parts;
  }

  /**
   * Build the yard, besides the propped cruisers.
   * @returns {THREE.Mesh} Everything in one mesh.
   */
  function build() {
    const mesh = new THREE.Mesh(
      mergeParts([
        ...cruisers.flatMap((boat) => propParts(boat, boat.length * 0.17, boat.prop)),
        ...bigBoatParts(),
        ...gantryParts(),
        ...slipParts(),
        ...trestleParts(),
        ...parkedParts(),
        ...pileParts(),
        ...clutterParts(),
        ...ladderParts(FIRE_BOAT, houseboats.BEAMS.workboat / 2),
        ...ladderParts(cruisers[1], cruisers[1].length * 0.16),
      ]),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.8,
        side: THREE.DoubleSide,
      }),
    );
    mesh.name = "swan-island-yard";
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  return { cruisers, slip, fitIsland, isSlipEdge, vehicleParts, build };
})();
