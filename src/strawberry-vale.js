/*
 * The gardens and houses along Strawberry Vale that neighbour Mallard Place. OpenStreetMap has few of them, so most are
 * plausible stand-ins: suburban houses at the heads of long gardens that run down to the river wall.
 */

/**
 * Houses, by the front corner on their left as seen from the river or road, and the direction their front runs. Those marked
 * isMapped follow OpenStreetMap; the rest are invented.
 */
WeirPool.STRAWBERRY_VALE_HOUSES = [
  { corner: [-699, -801.5], along: [-0.3, -8.4], width: 8.5, depth: 11, isMapped: true },
  { corner: [-744, -809], along: [-2.9, -11.2], width: 13, depth: 11.4, isMapped: true },
  { corner: [-692, -783.5], along: [-3.5, -10], width: 10.5, depth: 9 },
  { corner: [-716, -820.5], along: [-4, -9], width: 9.5, depth: 9.5 },
  { corner: [-724, -838], along: [-4, -9], width: 10.5, depth: 9 },
  { corner: [-736, -873], along: [-5, -9], width: 9.5, depth: 9.5 },
  { corner: [-748, -893], along: [-5, -9], width: 11, depth: 9 },
  { corner: [-729, -631], along: [-5, -10], width: 13, depth: 9 },
  { corner: [-738, -650], along: [-5, -10], width: 12, depth: 9 },
  { corner: [-748, -670], along: [-5, -11], width: 13, depth: 9 },
  { corner: [-758, -692], along: [-4, -11], width: 13, depth: 9 },
  { corner: [-767, -716], along: [-3, -11], width: 13, depth: 9 },
];

/** Room for each house and its paths, as [x, z] outlines; the landscape keeps its own trees off them. */
WeirPool.STRAWBERRY_VALE_GROUNDS = WeirPool.STRAWBERRY_VALE_HOUSES.map(
  ({ corner: [x, z], along: [dx, dz], width, depth }) => {
    const length = Math.hypot(dx, dz);
    const [rx, rz] = [dx / length, dz / length];
    const margin = 4;
    return [
      [-margin, -margin],
      [width + margin, -margin],
      [width + margin, depth + margin],
      [-margin, depth + margin],
    ].map(([u, v]) => [x + rx * u + rz * v, z + rz * u - rx * v]);
  },
);

/**
 * List the shrubs that divide the gardens and the trees in them, for the landscape to plant with its own foliage.
 * @returns {Array<{species: string, x: number, z: number, y: number, height: number}>} Plants with fixed heights in metres.
 */
WeirPool.strawberryValePlants = () => {
  const { ground } = WeirPool.world.LEVELS;
  const { seededRandom, lerp } = WeirPool.util;
  const random = seededRandom(97);
  const trees = [
    ["willow", -659, -798, 9],
    ["oak", -668, -797, 13],
    ["ash", -676, -808, 8],
    ["pine", -683, -804, 14],
    ["oak", -684, -822, 9],
    ["oak", -696, -828, 12],
    ["willow", -689, -842, 9],
    ["ash", -703, -846, 10],
    ["pine", -707, -849, 15],
    ["oak", -714, -856, 14],
    ["pine", -728, -856, 16],
    ["oak", -707, -790, 11],
    ["oak", -728, -796, 14],
    ["ash", -738, -824, 14],
    ["oak", -748, -847, 15],
  ].map(([species, x, z, height]) => ({ species, x, z, y: ground, height }));
  const hedges = [
    [[-651, -783.5], [-688, -774], 22, 2.2],
    [[-663.5, -804], [-694, -797.5], 18, 1.9],
    [[-675, -824], [-708, -815.5], 18, 2],
    [[-687, -845], [-717, -835], 17, 2.3],
  ].flatMap(([[ax, az], [bx, bz], count, size]) =>
    Array.from({ length: count }, (_, i) => ({
      species: "shrub",
      x: lerp(ax, bx, i / (count - 1)) + random() * 0.6,
      z: lerp(az, bz, i / (count - 1)) + random() * 0.6,
      y: ground - 0.2,
      height: size * (0.7 + random() * 0.5),
    })),
  );
  return [...trees, ...hedges];
};

/**
 * Build the houses into a kit that is being filled, so that they share its materials.
 * @param {object} kit From createBuildingKit.
 */
WeirPool.addStrawberryVale = (kit) => {
  const { COLOR, surfaces, pick, createFrame, wallsOf, addMass, addOpening, addSlopedRoof } = kit;
  const WALLS = [
    [surfaces.brick, COLOR.redBrick],
    [surfaces.brick, COLOR.brownBrick],
    [surfaces.render, COLOR.offWhite],
  ];

  /** Build one two-storey house under a hipped tile roof, with a chimney, and windows all round. */
  function addHouse({ corner, along, width, depth }) {
    const frame = createFrame(corner, along);
    const rect = [0, width, 0, depth];
    const [eaves, crown] = [5.4, 8.6];
    const [surface, color] = pick(WALLS);
    addMass(frame, rect, [-0.3, eaves], surface, color);
    addSlopedRoof(frame, rect, {
      eaves: eaves - 0.05,
      crown,
      inset: Math.min(width, depth) / 2 - 0.4,
      color: pick([COLOR.tile, COLOR.redBrick, COLOR.slate]),
    });
    addMass(
      frame,
      [width * 0.7, width * 0.7 + 0.9, depth / 2 - 0.5, depth / 2 + 0.5],
      [eaves, crown + 1.1],
      surfaces.brick,
      COLOR.redBrick,
    );
    for (const [side, wall] of Object.entries(wallsOf(frame, rect))) {
      const bays = Math.max(2, Math.round(wall.length / 3.4));
      for (let bay = 0; bay < bays; bay++) {
        const from = ((bay + 0.5) * wall.length) / bays - 1;
        const isDoorway = side === "front" && bay === 1;
        addOpening(
          wall,
          isDoorway ? "doors" : "casement",
          isDoorway ? [from, 0.1, 2, 2.1] : [from, 0.9, 2, 1.3],
        );
        addOpening(wall, pick(["casement", "casementCurtained"]), [from, 3.5, 2, 1.2]);
      }
    }
  }

  WeirPool.STRAWBERRY_VALE_HOUSES.forEach(addHouse);
};

/*
 * The Middlesex river bank along Strawberry Vale, from Mallard Place down to Swan Island: private garden lawns sloping down behind
 * low weathered timber and piling retaining edges, alternating with overgrown natural earth banks and narrow timbered boat berths.
 */
WeirPool.strawberryValeBank = (() => {
  const { world, util } = WeirPool;
  const { boxAt, canvasTexture, clamp, distanceToPolyline, lerp, mergeParts, seededRandom } = util;
  const { ground: GROUND } = world.LEVELS;
  const WALL_FOOT = -1.1;
  /** Height in metres of the low retaining edge along the open garden lawns, and how far back the lawn slopes up to ground level. */
  const LOW_WALL_TOP = 1.45;
  const SLOPE_WIDTH = 3.2;
  const TIMBER_COLOR = { cap: 0x7a725d, waling: 0x6b6350, post: 0x665f4d };

  /** Open garden frontages with low weathered piling and sloping green lawns in the weir reach, downstream of Mallard Place. */
  const UPSTREAM_LAWNS = [
    [
      [-647.4, -780.5],
      [-652.3, -790],
      [-657.7, -802],
    ],
    [
      [-670.5, -820.5],
      [-684.2, -845],
      [-688.4, -853.2],
    ],
  ];

  /** Open garden frontages with low weathered piling and sloping green lawns in the Radnor reach. */
  const RADNOR_LAWNS = [
    [
      [-689.7, -868.3],
      [-704.7, -897.3],
    ],
    [
      [-713.9, -910.1],
      [-719.1, -917.9],
      [-723.2, -924.2],
      [-726.5, -930],
    ],
  ];

  /** Narrow residential boat berths upstream of Swan Island, held at full height by weathered timber piling. */
  const RADNOR_BERTHS = [
    [
      [-748.3, -958.9],
      [-756.7, -958],
      [-757.5, -960.3],
      [-752.2, -961.3],
      [-756.8, -966.9],
      [-765, -966.7],
      [-766, -969.6],
      [-760.3, -971.5],
      [-764.2, -974.4],
      [-774.4, -972.6],
      [-776.4, -976],
      [-768.5, -978.4],
    ],
  ];

  const RADNOR_PILING = [...RADNOR_LAWNS, ...RADNOR_BERTHS];
  const ALL_LAWNS = [...UPSTREAM_LAWNS, ...RADNOR_LAWNS];

  /** Recessed and leafy stretches between the piled garden lawns in the Radnor reach, left as natural earth slopes. */
  const RADNOR_EARTH = [
    [
      [-693.3, -860],
      [-694.8, -863.9],
      [-689.7, -868.3],
    ],
    [
      [-704.7, -897.3],
      [-709.9, -897.9],
      [-711, -899.4],
      [-713.5, -899.3],
      [-717.1, -909.9],
      [-713.9, -910.1],
    ],
    [
      [-726.5, -930],
      [-729.5, -933],
      [-731.2, -937.9],
      [-735.3, -943.2],
      [-738.3, -946.6],
      [-748.3, -958.9],
    ],
    [
      [-768.5, -978.4],
      [-772.7, -982.9],
      [-774.3, -983.3],
      [-775.7, -985.8],
      [-791.7, -1001.1],
    ],
  ];

  /** Private gangway landing points on the Strawberry Vale bank, kept clear of riverside shrubs. */
  const LANDINGS = [
    [-652.3, -790],
    [-684.2, -845],
    [-719.1, -917.9],
  ];

  /** Follow a line offset inland (left of downstream) by a given number of metres. */
  const crestOf = (line, back = SLOPE_WIDTH) =>
    line.map(([x, z], i) => {
      const [ax, az] = line[Math.max(0, i - 1)];
      const [bx, bz] = line[Math.min(line.length - 1, i + 1)];
      const length = Math.hypot(bx - ax, bz - az);
      return [x + ((bz - az) / length) * back, z - ((bx - ax) / length) * back];
    });

  /** Build ground-cut polygons behind a list of low-walled garden lawns so the sloping turf replaces flat ground. */
  const cutsFor = (lines) => lines.map((line) => [...line, ...crestOf(line).reverse()]);
  const upstreamGroundCuts = cutsFor(UPSTREAM_LAWNS);
  const radnorGroundCuts = cutsFor(RADNOR_LAWNS);

  /** Tell whether a point lies on any of a list of bank polylines. */
  const isOnAny = (lines, x, z) => lines.some((line) => distanceToPolyline(x, z, line) < 0.05);

  /** Tell whether a point lies on a timber-piled garden edge in the weir reach. */
  const isUpstreamPiling = (x, z) => isOnAny(UPSTREAM_LAWNS, x, z);

  /** Tell whether a point lies on a timber-piled garden edge or berth in the Radnor reach. */
  const isRadnorPiling = (x, z) => isOnAny(RADNOR_PILING, x, z);

  /** Tell whether a point lies on a natural earth garden bank in the Radnor reach. */
  const isRadnorEarth = (x, z) => isOnAny(RADNOR_EARTH, x, z);

  /**
   * Find the bank height where a gangway lands, interpolating up the lawn slope behind the low retaining edges.
   * @param {number} x Map x in metres.
   * @param {number} z Map z in metres.
   * @returns {number} Height in metres above tidal water.
   */
  function bankHeightAt(x, z) {
    const distance = Math.min(...ALL_LAWNS.map((line) => distanceToPolyline(x, z, line)));
    if (distance >= SLOPE_WIDTH) return GROUND;
    return lerp(LOW_WALL_TOP, GROUND, clamp(distance / SLOPE_WIDTH, 0, 1));
  }

  /** Paint weathered warm grey-brown timber and piling, mossy at the lawn edge and olive-dark with weed at the waterline. */
  function createTimberBankTexture(chance) {
    return canvasTexture(
      512,
      256,
      (context, width, height) => {
        const planks = 16;
        const plankWidth = width / planks;
        for (let i = 0; i < planks; i++) {
          const x = i * plankWidth;
          const tone = 104 + chance() * 28;
          const shade = context.createLinearGradient(x, 0, x + plankWidth, 0);
          shade.addColorStop(0, `rgb(${tone * 0.86},${tone * 0.81},${tone * 0.67})`);
          shade.addColorStop(0.28, `rgb(${tone * 1.08},${tone * 1.02},${tone * 0.85})`);
          shade.addColorStop(0.82, `rgb(${tone * 0.96},${tone * 0.9},${tone * 0.75})`);
          shade.addColorStop(1, `rgb(${tone * 0.76},${tone * 0.71},${tone * 0.59})`);
          context.fillStyle = shade;
          context.fillRect(x, 0, plankWidth, height);
          context.fillStyle = "rgba(48,44,34,0.42)";
          context.fillRect(x, 0, 2, height);
        }
        const weathering = context.createLinearGradient(0, 0, 0, height);
        weathering.addColorStop(0, "rgba(88,104,48,0.44)");
        weathering.addColorStop(0.16, "rgba(96,90,72,0)");
        weathering.addColorStop(0.52, "rgba(82,78,58,0.14)");
        weathering.addColorStop(0.7, "rgba(56,64,38,0.58)");
        weathering.addColorStop(1, "rgba(38,36,26,0.78)");
        context.fillStyle = weathering;
        context.fillRect(0, 0, width, height);
        for (let i = 0; i < 2000; i++) {
          const dark = chance() < 0.6;
          context.fillStyle = `rgba(${dark ? "46,42,32" : "172,164,140"},${chance() * 0.16})`;
          context.fillRect(
            chance() * width,
            chance() * height,
            1 + chance() * 2,
            3 + chance() * 14,
          );
        }
      },
      { repeat: true },
    );
  }

  /** Paint a mottled grassy lawn slope that matches the flat painted ground at its crest and darkens slightly at the water's edge. */
  function createLawnSlopeTexture(chance) {
    return canvasTexture(
      256,
      256,
      (context, width, height) => {
        const gradient = context.createLinearGradient(0, 0, 0, height);
        gradient.addColorStop(0, "#6d8442");
        gradient.addColorStop(0.62, "#677c3e");
        gradient.addColorStop(0.9, "#5e7238");
        gradient.addColorStop(1, "#556434");
        context.fillStyle = gradient;
        context.fillRect(0, 0, width, height);
        const tones = ["123,144,73", "94,119,56", "139,150,84", "101,124,61", "92,86,58"];
        for (let i = 0; i < 650; i++) {
          const tone = tones[Math.floor(chance() * tones.length)];
          context.fillStyle = `rgba(${tone},${0.1 + chance() * 0.18})`;
          context.fillRect(
            chance() * width,
            chance() * height,
            3 + chance() * 10,
            3 + chance() * 8,
          );
        }
      },
      { repeat: true },
    );
  }

  let pilingTexture;
  let lawnTexture;

  /** Build the weathered timber piling face along polylines, each with its own top height. */
  function createPilingFace(stretches) {
    pilingTexture ??= util.keepImage(createTimberBankTexture(seededRandom(6104)));
    const [positions, uvs, indices] = [[], [], []];
    let along = 0;
    for (const { line, top } of stretches) {
      for (let i = 1; i < line.length; i++) {
        const [[ax, az], [bx, bz]] = [line[i - 1], line[i]];
        const next = along + Math.hypot(bx - ax, bz - az) / 4;
        const base = positions.length / 3;
        positions.push(ax, WALL_FOOT, az, bx, WALL_FOOT, bz, bx, top, bz, ax, top, az);
        uvs.push(along, 0, next, 0, next, 1, along, 1);
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
        along = next;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        map: pilingTexture,
        ...WeirPool.surfaceEffects.settingsFor("piling"),
        roughness: 0.95,
        side: THREE.DoubleSide,
        envMapIntensity: 0.5,
      }),
    );
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Build the grassy lawn slopes rising behind low-walled garden frontages, with end cheeks and a skirt tucked under the flat ground. */
  function createLawnSlopes(lines) {
    lawnTexture ??= util.keepImage(createLawnSlopeTexture(seededRandom(6105)));
    const [positions, uvs, indices] = [[], [], []];
    const pushQuad = (corners, quadUvs) => {
      const base = positions.length / 3;
      for (const point of corners) positions.push(...point);
      uvs.push(...quadUvs);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    const pushTri = (corners, triUvs) => {
      const base = positions.length / 3;
      for (const point of corners) positions.push(...point);
      uvs.push(...triUvs);
      indices.push(base, base + 1, base + 2);
    };
    const topY = GROUND + 0.03;
    const skirtY = GROUND - 0.02;
    let along = 0;
    for (const line of lines) {
      const crest = crestOf(line);
      const skirt = crestOf(line, SLOPE_WIDTH + 0.9);
      for (let i = 1; i < line.length; i++) {
        const next =
          along + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]) / 4;
        pushQuad(
          [
            [line[i - 1][0], LOW_WALL_TOP, line[i - 1][1]],
            [line[i][0], LOW_WALL_TOP, line[i][1]],
            [crest[i][0], topY, crest[i][1]],
            [crest[i - 1][0], topY, crest[i - 1][1]],
          ],
          [along, 0, next, 0, next, 1, along, 1],
        );
        pushQuad(
          [
            [crest[i - 1][0], skirtY, crest[i - 1][1]],
            [crest[i][0], skirtY, crest[i][1]],
            [skirt[i][0], skirtY, skirt[i][1]],
            [skirt[i - 1][0], skirtY, skirt[i - 1][1]],
          ],
          [along, 0.85, next, 0.85, next, 1, along, 1],
        );
        along = next;
      }
      for (const end of [0, line.length - 1])
        pushTri(
          [
            [line[end][0], LOW_WALL_TOP, line[end][1]],
            [line[end][0], topY, line[end][1]],
            [crest[end][0], topY, crest[end][1]],
          ],
          [0, 0, 0, 1, 0.8, 1],
        );
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        map: lawnTexture,
        roughness: 0.95,
        side: THREE.DoubleSide,
        envMapIntensity: 0.5,
      }),
    );
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Build the slim weathered timber capping rail, horizontal waling and flush posts along piling stretches. */
  function createTimberTrim(stretches) {
    const parts = [];
    for (const { line, top } of stretches) {
      for (let i = 1; i < line.length; i++) {
        const [[ax, az], [bx, bz]] = [line[i - 1], line[i]];
        const length = Math.hypot(bx - ax, bz - az);
        const [midX, midZ] = [(ax + bx) / 2, (az + bz) / 2];
        const [outX, outZ] = [-(bz - az) / length, (bx - ax) / length];
        const angle = Math.atan2(bx - ax, bz - az);
        parts.push(
          {
            geometry: boxAt(0.16, 0.07, length + 0.04, midX, top + 0.015, midZ, angle),
            color: TIMBER_COLOR.cap,
          },
          {
            geometry: boxAt(
              0.08,
              0.1,
              length,
              midX + outX * 0.025,
              top - 0.31,
              midZ + outZ * 0.025,
              angle,
            ),
            color: TIMBER_COLOR.waling,
          },
        );
        if (length <= 4) continue;
        const inset = 1.5;
        const span = length - inset * 2;
        const count = Math.max(1, Math.round(span / 4.2));
        for (let p = 0; p <= count; p++) {
          const share = (inset + (count ? (p / count) * span : span / 2)) / length;
          const [px, pz] = [lerp(ax, bx, share) + outX * 0.04, lerp(az, bz, share) + outZ * 0.04];
          const height = top - WALL_FOOT;
          parts.push({
            geometry: boxAt(0.12, height, 0.12, px, WALL_FOOT + height / 2, pz, angle),
            color: TIMBER_COLOR.post,
          });
        }
      }
    }
    const mesh = new THREE.Mesh(
      mergeParts(parts),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        ...WeirPool.surfaceEffects.settingsFor("plain"),
      }),
    );
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * List the garden trees and riverside shrubs along the Radnor Strawberry Vale gardens, keeping landings clear.
   * @returns {Array<{species: string, x: number, z: number, y: number, height: number}>} Trees and shrubs for the reach's planting.
   */
  function listRadnorPlants() {
    const random = seededRandom(6107);
    const isNearLanding = (x, z) => LANDINGS.some(([lx, lz]) => Math.hypot(x - lx, z - lz) < 4.5);
    const trees = [
      ["pine", -712, -864, 14],
      ["oak", -723, -866, 13],
      ["ash", -756, -868, 15],
      ["oak", -715, -880, 11],
      ["ash", -734, -887, 14],
      ["oak", -760, -885, 16],
      ["oak", -723, -895, 12],
      ["ash", -772, -898, 15],
      ["oak", -738, -907, 17],
      ["ash", -753, -906, 14],
      ["pine", -776, -911, 15],
      ["oak", -748, -922, 13],
      ["oak", -768, -927, 15],
      ["ash", -786, -928, 15],
      ["oak", -760, -942, 14],
      ["oak", -782, -946, 15],
    ].map(([species, x, z, height]) => ({ species, x, z, y: GROUND, height }));
    const hedges = [
      [[-698, -877], [-726, -869], 14, 2.2],
      [[-708, -893], [-736, -885], 14, 2.1],
    ].flatMap(([[ax, az], [bx, bz], count, size]) =>
      Array.from({ length: count }, (_, i) => ({
        species: "shrub",
        x: lerp(ax, bx, i / (count - 1)) + random() * 0.6,
        z: lerp(az, bz, i / (count - 1)) + random() * 0.6,
        y: GROUND - 0.2,
        height: size * (0.7 + random() * 0.5),
      })),
    );
    const riversideShrubs = RADNOR_LAWNS.flatMap((line) => {
      const crest = crestOf(line, SLOPE_WIDTH + 0.8);
      return line.slice(1).flatMap((point, i) => {
        const length = Math.hypot(point[0] - line[i][0], point[1] - line[i][1]);
        const count = Math.max(2, Math.round(length / 2.2));
        const shrubs = [];
        for (let k = 0; k < count; k++) {
          const share = (k + 0.2 + random() * 0.6) / count;
          const isEdge = k === 0 || k === count - 1;
          if (!isEdge && random() < 0.35) continue;
          const [x, z] = [
            lerp(crest[i][0], crest[i + 1][0], share),
            lerp(crest[i][1], crest[i + 1][1], share),
          ];
          if (isNearLanding(x, z)) continue;
          shrubs.push({
            species: "shrub",
            x: x + (random() - 0.5) * 0.8,
            z: z + (random() - 0.5) * 0.8,
            y: GROUND - 0.2,
            height: (isEdge ? 1.5 : 0.9) + random() * 1.1,
          });
        }
        return shrubs;
      });
    });
    return [...trees, ...hedges, ...riversideShrubs];
  }

  /**
   * Build weathered timber piling, slim trim and sloping green garden lawns along the given stretches.
   * @param {Array<number[][]>} lawns Low-walled garden frontages with sloping lawns behind them.
   * @param {Array<number[][]>} berths Full-height timbered boat berths.
   * @param {string} name Group name for the scene graph.
   * @returns {THREE.Group} The piling face, timber trim and sloping lawns.
   */
  function build(lawns, berths, name) {
    const stretches = [
      ...lawns.map((line) => ({ line, top: LOW_WALL_TOP })),
      ...berths.map((line) => ({ line, top: GROUND })),
    ];
    const group = new THREE.Group();
    group.name = name;
    group.add(createPilingFace(stretches), createTimberTrim(stretches), createLawnSlopes(lawns));
    return group;
  }

  return {
    upstreamGroundCuts,
    radnorGroundCuts,
    isUpstreamPiling,
    isRadnorPiling,
    isRadnorEarth,
    bankHeightAt,
    listRadnorPlants,
    /** Build the low-walled garden frontages and sloping lawns in the weir reach downstream of Mallard Place. */
    buildUpstream: () => build(UPSTREAM_LAWNS, [], "strawberry-vale-bank-upstream"),
    /** Build the low-walled garden frontages, sloping lawns and timbered berths in the Radnor reach. */
    buildRadnor: () => build(RADNOR_LAWNS, RADNOR_BERTHS, "strawberry-vale-bank-radnor"),
  };
})();
