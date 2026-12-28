/*
 * Richmond Bridge (James Paine and Kenton Couse, 1774 to 1777, widened upstream in 1937). It is built along
 * its own axes: s metres from the Middlesex end towards Surrey, y up, and o metres upstream of the middle of the road.
 */
WeirPool.richmondBridge = (() => {
  const { clamp, lerp, smoothstep, mergeParts, boxAt, rodBetween, seededRandom, canvasTexture } =
    WeirPool.util;

  const HALF_WIDTH = 5.3;
  const FOOT = -3.5;
  const APPROACH = { from: -52, to: 202 };
  /** Where the arches' wall ends at each abutment, and how far the upstream balusters run on over the banks. */
  const BALUSTRADE = { from: 31.3, to: 122.7 };
  const BALUSTERS = { from: 18, to: 133.5 };
  /** Road height as [s, y] points, which are rounded off into the hump. */
  const ROAD_PROFILE = [
    [-48, 2.7],
    [-10, 5.2],
    [10, 6.5],
    [31, 7.5],
    [45, 8.15],
    [60, 8.7],
    [77, 9],
    [94, 8.7],
    [108, 8.2],
    [123, 7.7],
    [140, 7.2],
    [170, 6.8],
    [202, 6.7],
  ];
  const ROUNDING = 6;
  /** River arches from Middlesex to Surrey, with the height of the underside of each crown. */
  const RIVER_ARCHES = [
    { span: 13.7, crown: 5.5, springing: 1.9 },
    { span: 15.2, crown: 6.5, springing: 2.2 },
    { span: 18.3, crown: 7.3, springing: 2.6 },
    { span: 15.2, crown: 6.5, springing: 2.2 },
    { span: 13.7, crown: 5.5, springing: 1.9 },
  ];
  const PIER_CENTRES = [46.95, 65.95, 88.05, 107.05];
  const PIER_HALF = 1.9;
  /** Small, tall, round-headed arches on the banks. The Surrey one spans the towpath. */
  const LAND_ARCHES = [
    { centre: 24.5, half: 1.25, springing: 3.9, floor: 2.6 },
    { centre: 126.8, half: 1.3, springing: 4.6, floor: 2.6 },
  ];
  const WING_WALLS = [
    { s: 17, towards: -1 },
    { s: 133.5, towards: 1 },
  ];
  const FIRST_RIVER_EDGE = 31.35;
  /** Weathered Portland stone, the paler stone of the 1930s widening, the dressings and the brown undersides of the arches. */
  const STONE = {
    old: 0xb6ad99,
    widened: 0xc1b8a4,
    dressed: 0xd0c9b7,
    shade: 0x8f8776,
    streaked: 0x8d8575,
    soffit: 0x655848,
    widenedSoffit: 0x796a59,
    soffitFoot: 0x4a4236,
  };
  const WIDENED_FROM = 1.9;
  const WATER_STAIN = { weed: 0x2f321c, damp: 0x5f5a41 };
  const BANDS = [0.4, 1.1, 2];
  /** The plain moulded ring round each arch: its depth, and that of the lip round its outside. */
  const RING = { depth: 0.5, lip: 0.12 };
  /** Radius of the half-round column over each pier, and of the drum that caps it. */
  const COLUMN = { radius: 1.45, drum: 1.55 };
  const PAINT = {
    asphalt: 0x55565a,
    paving: 0x9d978a,
    iron: 0x1c2022,
    glass: 0xd9d6bd,
    busRed: 0xb3151b,
    window: 0x27333d,
    tyre: 0x151515,
    cars: [0x2d4f7c, 0xc9c9c4],
    coats: [0x33415c, 0x7a3b34, 0x4c5b44, 0x2b2b30, 0xb08a4a],
    skin: 0xc49076,
  };

  /** Straight-line height of the road before it is rounded off. */
  function profileAt(s) {
    const next = ROAD_PROFILE.findIndex(([at]) => at >= s);
    if (next === 0) return ROAD_PROFILE[0][1];
    if (next < 0) return ROAD_PROFILE[ROAD_PROFILE.length - 1][1];
    const [s0, y0] = ROAD_PROFILE[next - 1];
    const [s1, y1] = ROAD_PROFILE[next];
    return lerp(y0, y1, (s - s0) / (s1 - s0));
  }

  const roadHeights = new Map();

  /** Height of the road surface at a point along the bridge, worked out once for each. */
  function roadAt(s) {
    let height = roadHeights.get(s);
    if (height !== undefined) return height;
    let sum = 0;
    for (let k = -ROUNDING; k <= ROUNDING; k++) sum += profileAt(s + k);
    height = sum / (ROUNDING * 2 + 1);
    roadHeights.set(s, height);
    return height;
  }

  /** Describe an arch as part of a circle, with points along its underside from one springing to the other. */
  function archCurve({ centre, half, springing, floor = FOOT }) {
    return (rise) => {
      const radius = (half * half + rise * rise) / (2 * rise);
      const middle = springing + rise - radius;
      const sweep = Math.atan2(half, radius - rise);
      const steps = Math.ceil((radius * sweep * 2) / 1.1);
      const points = Array.from({ length: steps + 1 }, (_, i) => {
        const angle = lerp(-sweep, sweep, i / steps);
        return [centre + radius * Math.sin(angle), middle + radius * Math.cos(angle)];
      });
      points[0] = [centre - half, springing];
      points[steps] = [centre + half, springing];
      return { centre, half, springing, floor, radius, middle, sweep, points };
    };
  }

  /** List every opening through the bridge, from Middlesex to Surrey. */
  function listArches() {
    let edge = FIRST_RIVER_EDGE;
    const river = RIVER_ARCHES.map(({ span, crown, springing }) => {
      const half = span / 2;
      const arch = archCurve({ centre: edge + half, half, springing })(crown - springing);
      edge += span + PIER_HALF * 2;
      return arch;
    });
    const [middlesex, surrey] = LAND_ARCHES.map((land) => archCurve(land)(land.half));
    return [middlesex, ...river, surrey];
  }

  const WEED = new THREE.Color(WATER_STAIN.weed);
  const DAMP = new THREE.Color(WATER_STAIN.damp);
  const shades = new Map();

  /** A colour as Three.js keeps it, converted once. */
  function shadeOf(color) {
    if (!shades.has(color)) shades.set(color, new THREE.Color(color));
    return shades.get(color);
  }

  /** Stone colour at a height, darkened and greened towards the water. */
  function weathered(base, y, tone) {
    if (y >= BANDS[2]) return tone.copy(shadeOf(base));
    tone.copy(WEED).lerp(DAMP, smoothstep(BANDS[0] - 0.2, BANDS[1], y));
    return tone.lerp(shadeOf(base), smoothstep(BANDS[1] - 0.2, BANDS[2], y));
  }

  /** Start a collection of flat faces that becomes one geometry, turning each to face the way it is told. */
  function createFaces(isStained) {
    const positions = [];
    const normals = [];
    const uvs = [];
    const colors = [];
    const tone = new THREE.Color();
    const edgeA = new THREE.Vector3();
    const edgeB = new THREE.Vector3();
    const normal = new THREE.Vector3();

    /** Add a triangle seen from the side that the outward direction points to. */
    function triangle(corners, outward, color) {
      const [a, b, c] = corners;
      edgeA.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      edgeB.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
      normal.crossVectors(edgeA, edgeB);
      if (normal.lengthSq() < 1e-10) return;
      normal.normalize();
      const isReversed = normal.x * outward[0] + normal.y * outward[1] + normal.z * outward[2] < 0;
      if (isReversed) normal.negate();
      const [nx, ny, nz] = [Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z)];
      for (const point of isReversed ? [a, c, b] : corners) {
        const [s, y, o] = point;
        positions.push(s, y, o);
        normals.push(normal.x, normal.y, normal.z);
        if (nz >= nx && nz >= ny) uvs.push(s / 3.2, y / 3.2);
        else if (ny >= nx) uvs.push(s / 3.2, o / 3.2);
        else uvs.push(o / 3.2, y / 3.2);
        const base = typeof color === "function" ? color(s, y) : color;
        if (isStained) weathered(base, y, tone);
        else tone.copy(shadeOf(base));
        colors.push(tone.r, tone.g, tone.b);
      }
    }

    /** Add a four-cornered face, given round its edge. */
    function quad([a, b, c, d], outward, color) {
      triangle([a, b, c], outward, color);
      triangle([a, c, d], outward, color);
    }

    /**
     * Add an upright or sloping face between two vertical edges, split at the water stain's heights so that it shades evenly.
     * @param {number[][]} left [s, o, bottom, top] of one edge.
     * @param {number[][]} right The same of the other.
     */
    function wall([s0, o0, low0, high0], [s1, o1, low1, high1], outward, color) {
      const cuts = [-Infinity, ...(isStained ? BANDS : []), Infinity];
      for (let i = 1; i < cuts.length; i++) {
        const bottom0 = clamp(cuts[i - 1], low0, high0);
        const bottom1 = clamp(cuts[i - 1], low1, high1);
        const top0 = clamp(cuts[i], low0, high0);
        const top1 = clamp(cuts[i], low1, high1);
        if (top0 - bottom0 < 1e-4 && top1 - bottom1 < 1e-4) continue;
        quad(
          [
            [s0, bottom0, o0],
            [s1, bottom1, o1],
            [s1, top1, o1],
            [s0, top0, o0],
          ],
          outward,
          color,
        );
      }
    }

    /**
     * Add the four sides of a block whose ends are two quadrilaterals, and the front end.
     * @param {number[][]} back Corners against the structure.
     * @param {number[][]} front The matching corners standing proud of it.
     */
    function block(back, front, color) {
      const middle = [0, 1, 2].map(
        (axis) => [...back, ...front].reduce((sum, point) => sum + point[axis], 0) / 8,
      );
      const away = (points) =>
        [0, 1, 2].map((axis) => points.reduce((sum, p) => sum + p[axis], 0) / 4 - middle[axis]);
      quad(front, away(front), color);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        const side = [back[i], back[j], front[j], front[i]];
        quad(side, away(side), color);
      }
    }

    /** Add a band that follows points along the bridge, between two heights above them and two distances across. */
    function band(stations, heightAt, [low, high], [inner, outer], color) {
      const facing = Math.sign(outer - inner);
      for (let i = 1; i < stations.length; i++) {
        const [s0, s1] = [stations[i - 1], stations[i]];
        const [y0, y1] = [heightAt(s0), heightAt(s1)];
        wall(
          [s0, outer, y0 + low, y0 + high],
          [s1, outer, y1 + low, y1 + high],
          [0, 0, facing],
          color,
        );
        wall(
          [s0, inner, y0 + low, y0 + high],
          [s1, inner, y1 + low, y1 + high],
          [0, 0, -facing],
          color,
        );
        for (const [rise, up] of [
          [high, 1],
          [low, -1],
        ])
          quad(
            [
              [s0, y0 + rise, inner],
              [s1, y1 + rise, inner],
              [s1, y1 + rise, outer],
              [s0, y0 + rise, outer],
            ],
            [0, up, 0],
            color,
          );
      }
    }

    /** Make the collected faces into a geometry. */
    function toGeometry() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      return geometry;
    }

    return { triangle, quad, wall, block, band, toGeometry };
  }

  /** Places along the bridge to divide it at: regularly on solid stretches, and at the points of each arch. */
  function listStations(arches) {
    const inside = (s) => arches.some(({ centre, half }) => Math.abs(s - centre) < half + 0.3);
    const stations = [];
    for (let s = APPROACH.from; s < APPROACH.to;) {
      if (!inside(s)) stations.push(s);
      s += s > 10 && s < 145 ? 2.2 : 4.5;
    }
    for (const { points } of arches) stations.push(...points.map(([s]) => s));
    stations.push(APPROACH.to, BALUSTERS.from, BALUSTERS.to);
    return [...new Set(stations)].sort((a, b) => a - b);
  }

  /** Height of an arch's underside, along the straight pieces that its soffit is made of. */
  function undersideAt({ points }, s) {
    const next = Math.max(
      1,
      points.findIndex(([at]) => at >= s),
    );
    const [s0, y0] = points[next - 1];
    const [s1, y1] = points[next];
    return lerp(y0, y1, (s - s0) / (s1 - s0));
  }

  /** Build both faces of the bridge and the outer ends, leaving the arches open. */
  function addFaces(faces, arches, stations) {
    for (let i = 1; i < stations.length; i++) {
      const [s0, s1] = [stations[i - 1], stations[i]];
      const middle = (s0 + s1) / 2;
      const arch = arches.find(({ centre, half }) => Math.abs(middle - centre) < half);
      for (const side of [1, -1]) {
        const o = side * HALF_WIDTH;
        const color = side > 0 ? STONE.widened : STONE.old;
        const low0 = arch ? undersideAt(arch, s0) : FOOT;
        const low1 = arch ? undersideAt(arch, s1) : FOOT;
        const [top0, top1] = [roadAt(s0), roadAt(s1)];
        const under0 = Math.max(low0, top0 - 1.3);
        const under1 = Math.max(low1, top1 - 1.3);
        faces.wall([s0, o, low0, under0], [s1, o, low1, under1], [0, 0, side], color);
        faces.wall([s0, o, under0, top0], [s1, o, under1, top1], [0, 0, side], (s, y) =>
          y > roadAt(s) - 0.4 ? STONE.streaked : color,
        );
        if (arch && arch.floor > FOOT)
          faces.wall([s0, o, FOOT, arch.floor], [s1, o, FOOT, arch.floor], [0, 0, side], color);
      }
    }
    for (const [s, outward] of [
      [APPROACH.from, -1],
      [APPROACH.to, 1],
    ])
      faces.wall(
        [s, -HALF_WIDTH, FOOT, roadAt(s)],
        [s, HALF_WIDTH, FOOT, roadAt(s)],
        [outward, 0, 0],
        STONE.old,
      );
  }

  /** Build the underside of each arch and the walls below its springings, showing where the 1930s widening joins. */
  function addSoffits(faces, arches) {
    const widths = [
      [-HALF_WIDTH, WIDENED_FROM, STONE.soffit],
      [WIDENED_FROM, HALF_WIDTH, STONE.widenedSoffit],
    ];
    for (const { centre, half, springing, floor, middle, points } of arches) {
      for (const [near, far, color] of widths) {
        for (let i = 1; i < points.length; i++) {
          const [[s0, y0], [s1, y1]] = [points[i - 1], points[i]];
          faces.quad(
            [
              [s0, y0, near],
              [s1, y1, near],
              [s1, y1, far],
              [s0, y0, far],
            ],
            [centre - (s0 + s1) / 2, middle - (y0 + y1) / 2, 0],
            (s, y) => (y < springing + 0.6 ? STONE.soffitFoot : color),
          );
        }
        for (const side of [-1, 1]) {
          const s = centre + side * half;
          faces.wall(
            [s, near, floor, springing],
            [s, far, floor, springing],
            [-side, 0, 0],
            STONE.soffitFoot,
          );
        }
        if (floor > FOOT)
          faces.quad(
            [
              [centre - half, floor, near],
              [centre + half, floor, near],
              [centre + half, floor, far],
              [centre - half, floor, far],
            ],
            [0, 1, 0],
            STONE.shade,
          );
      }
    }
  }

  /** Set a plain moulded ring round each opening on the specified bridge face. */
  function addArchRings(faces, arches, side) {
    for (const { centre, half, radius, middle, sweep } of arches) {
      const depth = RING.depth * (half < 3 ? 0.65 : 1);
      const wedge = ([from, to], [inner, outer], proud) =>
        [side * HALF_WIDTH, side * (HALF_WIDTH + proud)].map((o) =>
          [
            [from, inner],
            [to, inner],
            [to, outer],
            [from, outer],
          ].map(([angle, r]) => [centre + r * Math.sin(angle), middle + r * Math.cos(angle), o]),
        );
      const pieces = Math.ceil((radius * sweep * 2) / 1.1);
      for (let i = 0; i < pieces; i++) {
        const angles = [i, i + 1].map((k) => -sweep + ((sweep * 2) / pieces) * k);
        const split = radius + depth;
        faces.block(...wedge(angles, [radius - 0.02, split], 0.14), STONE.dressed);
        faces.block(...wedge(angles, [split, split + RING.lip], 0.24), STONE.widened);
      }
    }
  }

  /**
   * Add a band of a blunt cutwater, or a slope of its cap or a ledge, between two half ovals. A band or slope is closed at the back,
   * as a cutwater can be broader than its pier, and would else be seen into from under an arch.
   * @param {number[]} low [half length along the bridge, distance out from the face, height] of the lower edge.
   * @param {number[]} high The same of the upper edge.
   * @param {number} [squareness] Below 1 for a blunter plan than an oval.
   */
  function addRound(faces, s, side, low, high, color, squareness = 1) {
    const sides = 8;
    const at = (i, [along, out, y]) => {
      const angle = (i / sides) * Math.PI;
      const [across, away] = [-Math.cos(angle), Math.sin(angle)];
      const blunt = (value) => Math.sign(value) * Math.abs(value) ** squareness;
      return [s + along * blunt(across), y, side * (HALF_WIDTH + out * blunt(away))];
    };
    const isLedge = high[2] - low[2] < 1e-6;
    const cuts = [0, ...BANDS.map((y) => (y - low[2]) / (high[2] - low[2])), 1].filter(
      (share) => share >= 0 && share <= 1,
    );
    const between = (share) => low.map((value, k) => lerp(value, high[k], share));
    for (let i = 0; i < sides; i++) {
      const angle = ((i + 0.5) / sides) * Math.PI;
      const outward = isLedge
        ? [0, high[1] < low[1] ? 1 : -1, 0]
        : [-Math.cos(angle), 0.3, side * Math.sin(angle)];
      for (let k = 1; k < (isLedge ? 2 : cuts.length); k++) {
        const [a, b] = isLedge ? [low, high] : [between(cuts[k - 1]), between(cuts[k])];
        faces.quad([at(i, a), at(i + 1, a), at(i + 1, b), at(i, b)], outward, color);
      }
    }
    if (isLedge) return;
    for (let k = 1; k < cuts.length; k++) {
      const [a, b] = [between(cuts[k - 1]), between(cuts[k])];
      faces.quad([at(0, a), at(sides, a), at(sides, b), at(0, b)], [0, 0, -side], color);
    }
  }

  /** Where the parapet is solid, over each pier and abutment, as the middle and half width of each block. */
  const PIER_DIES = [
    ...PIER_CENTRES.map((s) => ({ s, half: COLUMN.radius })),
    { s: BALUSTRADE.from - COLUMN.radius, half: COLUMN.radius },
    { s: BALUSTRADE.to + COLUMN.radius, half: COLUMN.radius },
  ];
  /** Small square dies that part the balustrade into bays. */
  const BAY_DIES = Array.from(
    { length: Math.floor((BALUSTERS.to - BALUSTERS.from) / 5.3) },
    (_, i) => ({ s: BALUSTERS.from + 5.3 * (i + 0.6), half: 0.24 }),
  ).filter(({ s }) => !PIER_DIES.some((die) => Math.abs(s - die.s) < die.half + 1));
  /** Every solid block of the parapet, with those where the balusters end. */
  const DIES = [
    ...PIER_DIES,
    ...BAY_DIES,
    { s: BALUSTERS.from - 0.5, half: 0.6 },
    { s: BALUSTERS.to + 0.5, half: 0.6 },
  ];

  /**
   * Build each pier's broad, blunt base and the courses that step in from it, the half-round column that rises from them, and the
   * drum that caps it at the parapet.
   */
  function addCutwaters(faces, side) {
    const { radius, drum } = COLUMN;
    const color = side > 0 ? STONE.widened : STONE.old;
    for (const { s } of PIER_DIES) {
      const pier = PIER_CENTRES.indexOf(s);
      const size = pier < 0 ? 0.8 : 1;
      const springing = RIVER_ARCHES[pier < 0 ? 0 : pier].springing;
      const road = roadAt(s);
      const rise = springing - 0.3 - 1.1;
      /** A step of the stonework: its lower and upper [half length, distance out, height]. */
      const course = ([along, out], [low, high], tint, squareness, spread = [along, out]) => {
        addRound(faces, s, side, [along, out, low], [...spread, high], tint, squareness);
      };
      const ledge = (from, to, y, tint, squareness) =>
        addRound(faces, s, side, [...from, y], [...to, y], tint, squareness);
      const base = [2.4 * size, 1.98 * size];
      const steps = [base, [2.05, 1.78], [1.82, 1.66], [1.64, 1.55]];
      course(base, [FOOT, 1.1], color, 0.75);
      for (let i = 1; i < steps.length; i++) {
        const [low, high] = [i - 1, i].map((k) => 1.1 + (rise * k) / (steps.length - 1));
        ledge(steps[i - 1], steps[i], low, STONE.shade, 0.8);
        course(steps[i], [low, high], color, 0.8);
      }
      const band = [1.76, 1.68];
      ledge(steps.at(-1), band, springing - 0.3, STONE.shade);
      course(band, [springing - 0.3, springing], STONE.dressed);
      ledge(band, [radius, radius], springing, STONE.dressed);
      course([radius, radius], [springing, road - 0.3], color);
      course([radius, radius], [road - 0.3, road - 0.12], STONE.shade, 1, [1.75, 1.75]);
      course([1.85, 1.85], [road - 0.12, road + 0.08], STONE.dressed);
      ledge([1.85, 1.85], [drum, drum], road + 0.08, STONE.dressed);
      course([drum, drum], [road + 0.08, road + 1.02], color);
      course([drum + 0.14, drum + 0.14], [road + 1.02, road + 1.2], STONE.dressed);
      ledge([drum, drum], [drum + 0.14, drum + 0.14], road + 1.02, STONE.shade);
      course([drum + 0.14, drum + 0.14], [road + 1.2, road + 1.34], STONE.dressed, 1, [0.1, 0.1]);
    }
  }

  /** Run the string course and bracketed cornice along both faces, breaking forward over the pilasters. */
  function addCornice(faces, stations) {
    for (const side of [-1, 1]) {
      const at = side * HALF_WIDTH;
      faces.band(stations, roadAt, [-0.12, 0.08], [at, at + side * 0.42], STONE.dressed);
      faces.band(stations, roadAt, [-0.3, -0.12], [at, at + side * 0.24], STONE.shade);
      for (let s = 4; s < 150; s += 0.72) {
        if (PIER_DIES.some((die) => Math.abs(s - die.s) < die.half + 0.1)) continue;
        const [o0, o1] = [at, at + side * 0.34];
        const y = roadAt(s) - 0.12;
        const corners = (o, drop) => [
          [s - 0.11, y - drop, o],
          [s + 0.11, y - drop, o],
          [s + 0.11, y, o],
          [s - 0.11, y, o],
        ];
        faces.block(corners(o0, 0.3), corners(o1, 0.14), STONE.dressed);
      }
    }
  }

  /** Build the parapets: balusters between a plinth and coping upstream over the river, and solid elsewhere. */
  function addParapets(faces, stations) {
    for (const side of [-1, 1]) {
      const at = side * HALF_WIDTH;
      const across = [at - side * 0.34, at + side * 0.08];
      faces.band(stations, roadAt, [0.08, 0.28], across, STONE.widened);
      faces.band(stations, roadAt, [0.96, 1.16], across, STONE.dressed);
      const solid =
        side > 0
          ? [stations.filter((s) => s <= BALUSTERS.from), stations.filter((s) => s >= BALUSTERS.to)]
          : [stations];
      for (const stretch of solid)
        faces.band(stretch, roadAt, [0.28, 0.96], [at - side * 0.26, at], STONE.widened);
      for (const { s, half } of DIES)
        faces.band(
          [s - half, s, s + half],
          roadAt,
          [0.08, 1.24],
          [at - side * 0.38, at + side * (half > 1 ? 0.05 : 0.14)],
          STONE.widened,
        );
    }
  }

  /** Stand the upstream balusters in a single instanced mesh. */
  function createBalusters(material) {
    const profile = [
      [0.075, 0],
      [0.09, 0.1],
      [0.145, 0.25],
      [0.055, 0.54],
      [0.09, 0.68],
    ].map(([radius, y]) => new THREE.Vector2(radius, y));
    const geometry = new THREE.LatheGeometry(profile, 4);
    const colors = new THREE.Color(STONE.widened).toArray();
    const count = geometry.attributes.position.count;
    geometry.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(Array(count).fill(colors).flat(), 3),
    );
    const places = [];
    for (let s = BALUSTERS.from + 0.3; s < BALUSTERS.to - 0.2; s += 0.42)
      if (!DIES.some((die) => Math.abs(s - die.s) < die.half + 0.14)) places.push(s);
    const mesh = new THREE.InstancedMesh(geometry, material, places.length);
    const matrix = new THREE.Matrix4();
    places.forEach((s, i) =>
      mesh.setMatrixAt(i, matrix.makeTranslation(s, roadAt(s) + 0.28, HALF_WIDTH - 0.13)),
    );
    mesh.userData.staysApart = true;
    return mesh;
  }

  /** Build the curved wing walls that sweep out from the approaches and step down towards the banks. */
  function addWingWalls(faces) {
    const pieces = 8;
    for (const side of [-1, 1]) {
      for (const { s, towards } of WING_WALLS) {
        const points = Array.from({ length: pieces + 1 }, (_, i) => {
          const turn = ((i / pieces) * Math.PI) / 2;
          return {
            s: s + towards * 6.5 * Math.sin(turn),
            o: side * (HALF_WIDTH + 5.2 * (1 - Math.cos(turn))),
            top: lerp(roadAt(s) + 0.7, 3.6, smoothstep(0, 1, i / pieces)),
          };
        });
        for (let i = 1; i < points.length; i++) {
          const [a, b] = [points[i - 1], points[i]];
          const length = Math.hypot(b.s - a.s, b.o - a.o);
          const nudge = [(-(b.o - a.o) / length) * 0.3, ((b.s - a.s) / length) * 0.3];
          const corners = (point, lift = 0, spread = 1) => [
            [point.s + nudge[0] * spread, point.top + lift, point.o + nudge[1] * spread],
            [point.s - nudge[0] * spread, point.top + lift, point.o - nudge[1] * spread],
          ];
          for (const [k, sign] of [
            [0, 1],
            [1, -1],
          ]) {
            const [start, end] = [corners(a)[k], corners(b)[k]];
            faces.wall(
              [start[0], start[2], FOOT, a.top],
              [end[0], end[2], FOOT, b.top],
              [nudge[0] * sign, 0, nudge[1] * sign],
              STONE.old,
            );
          }
          const coping = (lift) => [...corners(a, lift, 1.35), ...corners(b, lift, 1.35).reverse()];
          faces.block(coping(0), coping(0.18), STONE.dressed);
        }
        const end = points[pieces];
        faces.band(
          [end.s - 0.55, end.s + 0.55],
          () => 0,
          [FOOT, end.top + 0.55],
          [end.o - 0.55, end.o + 0.55],
          STONE.widened,
        );
        for (const at of [-0.55, 0.55])
          faces.wall(
            [end.s + at, end.o - 0.55, FOOT, end.top + 0.55],
            [end.s + at, end.o + 0.55, FOOT, end.top + 0.55],
            [at, 0, 0],
            STONE.widened,
          );
      }
    }
  }

  /** Lay the carriageway and the raised pavements over the hump. */
  function addRoad(paint, stations) {
    const strips = [
      [-HALF_WIDTH, -3.3, 0.14, PAINT.paving],
      [-3.3, 3.3, 0.02, PAINT.asphalt],
      [3.3, HALF_WIDTH, 0.14, PAINT.paving],
    ];
    for (let i = 1; i < stations.length; i++) {
      const [s0, s1] = [stations[i - 1], stations[i]];
      for (const [near, far, lift, color] of strips)
        paint.quad(
          [
            [s0, roadAt(s0) + lift, near],
            [s1, roadAt(s1) + lift, near],
            [s1, roadAt(s1) + lift, far],
            [s0, roadAt(s0) + lift, far],
          ],
          [0, 1, 0],
          color,
        );
    }
  }

  /** Forge an iron lamp standard with its glazed lantern, standing on the parapet. */
  function lampParts(s, o) {
    const base = roadAt(s) + 1.3;
    const turned = (top, bottom, height, y, sides, color) => ({
      geometry: new THREE.CylinderGeometry(top, bottom, height, sides).translate(s, base + y, o),
      color,
    });
    return [
      turned(0.11, 0.16, 0.3, 0.15, 8, PAINT.iron),
      turned(0.045, 0.08, 2, 1.3, 6, PAINT.iron),
      turned(0.09, 0.05, 0.12, 2.34, 6, PAINT.iron),
      turned(0.23, 0.13, 0.44, 2.62, 4, PAINT.glass),
      turned(0.04, 0.3, 0.2, 2.94, 4, PAINT.iron),
      turned(0.02, 0.05, 0.16, 3.12, 4, PAINT.iron),
      {
        geometry: rodBetween([s - 0.34, base + 2.1, o], [s + 0.34, base + 2.1, o], 0.025, 4),
        color: PAINT.iron,
      },
    ];
  }

  /** A box standing on the road, tilted to its slope, with its parts given from the middle of its wheelbase. */
  function onRoad(s, o, boxes) {
    const tilt = Math.atan((roadAt(s + 2) - roadAt(s - 2)) / 4);
    return boxes.map(([width, height, depth, x, y, z, color]) => ({
      geometry: boxAt(width, height, depth, x, y, z).rotateZ(tilt).translate(s, roadAt(s), o),
      color,
    }));
  }

  /** A red double-decker, side on to the river. */
  function busParts(s, o) {
    const panes = [];
    for (const y of [1.85, 3.35])
      for (let x = -4; x <= 4; x += 1.33) panes.push([1.1, 0.75, 2.58, x, y, 0, PAINT.window]);
    const wheels = [-3.3, 3.2].map((x) => [1, 0.9, 2.56, x, 0.47, 0, PAINT.tyre]);
    return onRoad(s, o, [
      [10.6, 3.95, 2.5, 0, 2.4, 0, PAINT.busRed],
      [10.3, 0.14, 2.3, 0, 4.44, 0, PAINT.busRed],
      ...panes,
      ...wheels,
    ]);
  }

  /** A small saloon car. */
  function carParts(s, o, color) {
    return onRoad(s, o, [
      [4.2, 0.65, 1.8, 0, 0.7, 0, color],
      [2.3, 0.6, 1.7, -0.2, 1.3, 0, color],
      [2.1, 0.4, 1.74, -0.2, 1.3, 0, PAINT.window],
      [0.65, 0.65, 1.84, -1.3, 0.34, 0, PAINT.tyre],
      [0.65, 0.65, 1.84, 1.3, 0.34, 0, PAINT.tyre],
    ]);
  }

  /** A few people on the pavements, seen over the parapets. */
  function walkerParts(random) {
    const walkers = [36, 52, 54, 71, 79, 80.5, 99, 117];
    return walkers.flatMap((s, i) => {
      const o = i % 3 ? 4.2 : -4;
      const y = roadAt(s) + 0.14;
      return [
        {
          geometry: new THREE.CylinderGeometry(0.23, 0.14, 1.5, 6).translate(s, y + 0.75, o),
          color: PAINT.coats[Math.floor(random() * PAINT.coats.length)],
        },
        {
          geometry: new THREE.SphereGeometry(0.13, 6, 5).translate(s, y + 1.66, o),
          color: PAINT.skin,
        },
      ];
    });
  }

  /** Paint coursed ashlar, pale enough to take its colour from the stone it covers. */
  function createAshlarTexture(random) {
    return canvasTexture(
      256,
      256,
      (context, width, height) => {
        const courses = 8;
        const course = height / courses;
        context.fillStyle = "#f3f0e8";
        context.fillRect(0, 0, width, height);
        const stains = ["255,250,234", "222,214,194", "208,206,198", "214,198,166"];
        for (let row = 0; row < courses; row++) {
          const block = width / (row % 2 ? 3 : 4);
          for (let x = 0; x < width; x += block) {
            context.fillStyle = `rgba(${stains[Math.floor(random() * stains.length)]},0.4)`;
            context.fillRect(x, row * course, block, course);
            context.fillStyle = "rgba(95,88,70,0.4)";
            context.fillRect(x, row * course, 1.5, course);
          }
          context.fillStyle = "rgba(95,88,70,0.45)";
          context.fillRect(0, row * course, width, 1.5);
        }
        for (let i = 0; i < 500; i++) {
          context.fillStyle = `rgba(95,90,70,${random() * 0.16})`;
          context.fillRect(random() * width, random() * height, 1 + random() * 3, 2 + random() * 9);
        }
      },
      { repeat: true },
    );
  }

  /** Build the Surrey walkway once, independently of the repeated river and land arches. */
  function addSurreyWalkway({ halfWidth, path }, paint, furnishings) {
    const positions = [];
    const uvs = [];
    const rail = halfWidth - 0.09;
    const bar = (a, b, radius) =>
      furnishings.push({ geometry: rodBetween(a, b, radius, 8), color: PAINT.iron });

    /** Sweep the slab and both upstands between consecutive deck sections. */
    function slab(a, b, left, right, low, high, color) {
      const section = ([s, o, y]) => [
        [s + left, y + low, o],
        [s + right, y + low, o],
        [s + right, y + high, o],
        [s + left, y + high, o],
      ];
      paint.block(section(a), section(b), color);
    }

    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const panels = Math.ceil(length / 1.85);
      slab(a, b, -halfWidth, halfWidth, -0.32, 0, PAINT.paving);
      for (const side of [-1, 1]) {
        const edge = side * rail;
        const at = (u, h) => [
          lerp(a[0], b[0], u) + edge,
          lerp(a[2], b[2], u) + h,
          lerp(a[1], b[1], u),
        ];
        slab(a, b, edge - 0.09, edge + 0.09, 0, 0.18, STONE.shade);
        for (const h of [0.21, 1.12]) bar(at(0, h), at(1, h), 0.039);
        for (let j = i === 1 ? 0 : 1; j <= panels; j++)
          bar(at(j / panels, 0.16), at(j / panels, 1.12), 0.037);
        for (const [u, v] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
          [1, 1],
          [0, 1],
        ]) {
          positions.push(...at(u, 0.21 + v * 0.91));
          uvs.push((u * length) / 0.09, v * 10);
        }
      }
    }
    for (const [s, o, y] of path.slice(1, -1)) {
      for (const dx of [-0.75, 0.75]) bar([s + dx, -1, o], [s + dx, y - 0.28, o], 0.15);
    }

    // One repeating wire cell keeps the handrails transparent without hundreds of individual bars.
    const map = canvasTexture(
      32,
      32,
      (ctx) => {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, 32, 2);
        ctx.fillRect(0, 0, 2, 32);
      },
      { repeat: true },
    );
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.computeVertexNormals();
    const fence = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        map,
        color: PAINT.iron,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
      }),
    );
    fence.name = "richmond-bridge-surrey-mesh";
    return fence;
  }

  /** Move something built along the bridge's own axes to where the bridge stands. */
  function placementOf({ start, along, upstream }) {
    return new THREE.Matrix4()
      .makeBasis(
        new THREE.Vector3(along[0], 0, along[1]),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(upstream[0], 0, upstream[1]),
      )
      .setPosition(start[0], 0, start[1]);
  }

  /**
   * Build the bridge.
   * @returns {THREE.Object3D[]} The stonework, the road with its lamps and traffic, balusters and walkway mesh; nothing if the
   *   reach has not said where the bridge stands.
   */
  function build() {
    const site = WeirPool.RICHMOND_BRIDGE;
    if (!site) return [];
    const random = seededRandom(1777);
    const arches = listArches();
    const stations = listStations(arches);
    const stone = createFaces(true);
    const paint = createFaces(false);
    addFaces(stone, arches, stations);
    addSoffits(stone, arches);
    for (const side of [-1, 1]) {
      addArchRings(stone, arches, side);
      addCutwaters(stone, side);
    }
    addCornice(stone, stations);
    addParapets(stone, stations);
    addWingWalls(stone);
    addRoad(paint, stations);

    const rails = [];
    const fence = addSurreyWalkway(site.walkway, paint, rails);
    const painted = paint.toGeometry();
    const furnishings = [
      { geometry: painted },
      ...rails,
      ...PIER_DIES.flatMap(({ s }) =>
        [-1, 1].flatMap((side) => lampParts(s, side > 0 ? HALF_WIDTH + 0.35 : 0.15 - HALF_WIDTH)),
      ),
      ...busParts(69, -1.6),
      ...carParts(45, 1.6, PAINT.cars[0]),
      ...carParts(103, 1.6, PAINT.cars[1]),
      ...walkerParts(random),
    ];
    const merged = mergeParts(furnishings);
    merged.attributes.color.array.set(painted.attributes.color.array);

    const stoneMaterial = new THREE.MeshStandardMaterial({
      map: createAshlarTexture(random),
      vertexColors: true,
      roughness: 0.9,
    });
    const masonry = new THREE.Mesh(stone.toGeometry(), stoneMaterial);
    const fittings = new THREE.Mesh(
      merged,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
    );
    const balusters = createBalusters(stoneMaterial);
    const placement = placementOf(site);
    masonry.name = "richmond-bridge-stone";
    fittings.name = "richmond-bridge-fittings";
    balusters.name = "richmond-bridge-balusters";
    return [masonry, fittings, balusters, fence].map((mesh) => {
      mesh.applyMatrix4(placement);
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
  }

  return { build };
})();
