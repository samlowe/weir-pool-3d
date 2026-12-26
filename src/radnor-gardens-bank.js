/*
 * The Middlesex river bank along Radnor Gardens, from the shipyard wall down to Radnor House School's wall: a gentle uneven natural
 * bank with a pale gravel and shingle foreshore, a rough scrubby band of wild grass and low weeds, a small shingle access cut near
 * the middle, and a short dark sheet-piled retaining section beneath a clipped hedge right before the school.
 */
WeirPool.radnorGardensBank = (() => {
  const { util, world, shapedBanks } = WeirPool;
  const { lerp, seededRandom, smoothstep, boxAt, distanceToPolyline, mergeParts } = util;
  const { setOut, pointAt, layOver, patchiness, createMesh } = shapedBanks;
  const { ground: GROUND, tidal: TIDAL } = world.LEVELS;

  /** Radnor Gardens' shoreline running downstream from the shipyard to Radnor House School. */
  const EDGE_DOWNSTREAM = [
    [-804, -1055.5],
    [-793.8, -1061.5],
    [-784.7, -1072],
    [-778.1, -1081.2],
    [-777.1, -1092.6],
    [-786.1, -1149.6],
    [-791.9, -1185.7],
    [-801.7, -1236.6],
    [-808, -1255.6],
    [-789.9, -1289],
    [-786.5, -1294.7],
  ];
  /** Reversed so that Middlesex land lies on the right, as shapedBanks.setOut expects. */
  const EDGE = EDGE_DOWNSTREAM.toReversed();

  /** Metres inland where the gentle shaped bank meets the flat park lawn, and the height of the short piling by the school. */
  const SLOPE_BACK = 5.2;
  const PILING_START_Z = -1271;
  const PILING_TOP = 1.45;
  const CUT_MIDDLE_Z = -1186;

  /** Cross-sections as [metres inland of the water's edge, height]: natural foreshore bank and short piled edge by the school. */
  const NATURAL = [
    [-2.2, TIDAL - 1.1],
    [-0.85, TIDAL - 0.12],
    [0.05, TIDAL + 0.24],
    [0.95, TIDAL + 0.68],
    [1.95, TIDAL + 1.38],
    [3.15, TIDAL + 2.08],
    [4.25, GROUND - 0.08],
    [SLOPE_BACK, GROUND + 0.03],
    [SLOPE_BACK + 0.8, GROUND - 0.02],
  ];
  const PILED = [
    [-2.2, TIDAL - 1.1],
    [-0.08, TIDAL - 1.1],
    [-0.02, PILING_TOP],
    [0.4, PILING_TOP + 0.08],
    [1.6, TIDAL + 1.82],
    [3.0, TIDAL + 2.26],
    [4.25, GROUND - 0.06],
    [SLOPE_BACK, GROUND + 0.03],
    [SLOPE_BACK + 0.8, GROUND - 0.02],
  ];

  const TINT = {
    scrub: [0.21, 0.27, 0.31],
    dry: [0.17, 0.24, 0.32],
    sage: [0.24, 0.28, 0.28],
    bush: [0.22, 0.36, 0.31],
    hedge: [0.27, 0.4, 0.24],
    conifer: [0.28, 0.34, 0.19],
  };

  /** Share of the bank that is the short ribbed sheet-piling right before the school, from 0 to 1. */
  const pilingShare = ({ z }) => 1 - smoothstep(PILING_START_Z - 1.6, PILING_START_Z + 1.4, z);

  /** Share of the small pale shingle access cut near the middle of the gardens, from 0 to 1. */
  const cutShare = ({ z }) => 1 - smoothstep(1.4, 4.2, Math.abs(z - CUT_MIDDLE_Z));

  /** Tell whether a point on the river's edge belongs to Radnor Gardens' bank. */
  const isBankBuiltAt = (x, z) => distanceToPolyline(x, z, EDGE_DOWNSTREAM) < 0.05;

  /** Outline the strip of flat ground that the gentler shaped bank replaces. */
  const groundCuts = [
    (() => {
      const places = setOut(EDGE, 3);
      return [
        ...places.map(({ x, z }) => [x, z]),
        ...places
          .slice()
          .reverse()
          .map((place) => {
            const [x, , z] = pointAt(place, SLOPE_BACK, GROUND);
            return [x, z];
          }),
      ];
    })(),
  ];

  /** Shape one cross-section of the bank, uneven along the natural stretch and recessed at the middle shingle cut. */
  function profileAt(place) {
    const piled = pilingShare(place);
    const natural = 1 - piled;
    const cut = cutShare(place);
    const slump = (patchiness(place.x, place.z, 0.42) - 0.5) * natural;
    const bump = (patchiness(place.z, place.x, 0.85) - 0.5) * natural;
    return NATURAL.map(([out, y], i) => {
      const [baseOut, baseY] = [lerp(out, PILED[i][0], piled), lerp(y, PILED[i][1], piled)];
      const isSlope = i > 1 && i < 6;
      const cutDip = cut * (i === 3 ? 0.28 : i === 4 ? 0.52 : i === 5 ? 0.32 : 0);
      return [baseOut + (isSlope ? slump * 0.55 : 0), baseY + (isSlope ? bump * 0.22 - cutDip : 0)];
    });
  }

  /** Pick the vertex colour of a patch on the bank: wet silt, pale gravel foreshore, rough scrubby earth and park turf. */
  function colorAt(place, column, random) {
    const piled = pilingShare(place);
    const cut = cutShare(place);
    const mix = (low, high, t = random()) => new THREE.Color(low).lerp(new THREE.Color(high), t);
    if (column < 2) return mix(0x4a4335, 0x625946);
    if (piled > 0.5) {
      if (column === 2) return mix(0x524c41, 0x635c4f);
      if (column === 3) return mix(0x636c3c, 0x738443);
      return mix(0x6c833c, 0x75903f);
    }
    if (column === 2) {
      return cut > 0.35 ? mix(0xb9ad93, 0xa89c82) : mix(0x9a8f76, 0x80765e);
    }
    if (column === 3) {
      if (cut > 0.35) return mix(0xb3a78d, 0x9b9078);
      const isGravel = patchiness(place.x, place.z, 0.9) > 0.55;
      return isGravel ? mix(0x8c8168, 0x766c54) : mix(0x696443, 0x5c6438);
    }
    if (column === 4) {
      if (cut > 0.4) return mix(0xa49980, 0x877e65);
      const isEarthy = patchiness(place.x, place.z + 11, 0.75) > 0.48;
      return isEarthy ? mix(0x746b4d, 0x605e3c) : mix(0x5b6a35, 0x69783c);
    }
    if (column === 5) return mix(0x657939, 0x738b3e);
    return mix(0x708a3e, 0x75903f);
  }

  /** Build the shaped natural bank surface. */
  function createBankMesh() {
    const random = seededRandom(1760);
    const places = setOut(EDGE, 0.95);
    const rows = places.map((place) =>
      profileAt(place).map(([out, y], i) => {
        const isRough = i > 2 && i < 6 && pilingShare(place) < 0.3;
        return pointAt(place, out, y + (isRough ? (random() - 0.5) * 0.14 : 0));
      }),
    );
    return createMesh(layOver(rows, (row, column) => colorAt(places[row], column, random)));
  }

  /** Build the short dark ribbed sheet-piling right before Radnor House School and close both bank ends against neighbouring walls. */
  function createPilingAndCheeks() {
    const places = setOut(EDGE, 0.95);
    const parts = [];
    const piledPlaces = places.filter((place) => place.z <= PILING_START_Z);
    for (let i = 1; i < piledPlaces.length; i++) {
      const [a, b] = [piledPlaces[i - 1], piledPlaces[i]];
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      if (length < 0.05) continue;
      const angle = Math.atan2(b.x - a.x, b.z - a.z);
      const [midX, midZ] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
      const [riverX, riverZ] = [-a.outX, -a.outZ];
      const height = PILING_TOP - (TIDAL - 1.1);
      const midY = TIDAL - 1.1 + height / 2;
      parts.push(
        {
          geometry: boxAt(0.14, height, length + 0.04, midX, midY, midZ, angle),
          color: 0x4d483e,
        },
        {
          geometry: boxAt(
            0.2,
            0.1,
            length + 0.04,
            midX + riverX * 0.02,
            PILING_TOP + 0.03,
            midZ + riverZ * 0.02,
            angle,
          ),
          color: 0x676156,
        },
      );
      const ribs = Math.max(1, Math.round(length / 0.55));
      for (let r = 0; r < ribs; r++) {
        const share = (r + 0.5) / ribs;
        const rx = lerp(a.x, b.x, share) + riverX * 0.09;
        const rz = lerp(a.z, b.z, share) + riverZ * 0.09;
        parts.push({
          geometry: boxAt(0.08, height, 0.24, rx, midY, rz, angle),
          color: r % 2 ? 0x5c564b : 0x555046,
        });
      }
    }
    for (const [place, color] of [
      [places[0], 0x767264],
      [places[places.length - 1], 0x857f70],
    ]) {
      const profile = profileAt(place).slice(1, -1);
      const angle = Math.atan2(place.outX, place.outZ);
      const [topX, , topZ] = pointAt(place, SLOPE_BACK / 2, GROUND);
      const foot = Math.min(...profile.map(([, y]) => y));
      const height = GROUND - foot;
      parts.push({
        geometry: boxAt(0.28, height, SLOPE_BACK, topX, foot + height / 2, topZ, angle),
        color,
      });
    }
    const mesh = new THREE.Mesh(
      mergeParts(parts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 }),
    );
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * List the low scrubby bankside vegetation, the clipped hedge behind the short piling by the school, and the tall dark conifer
   * standing near the middle of Radnor Gardens.
   * @returns {object[]} Plants to add to Radnor reach's overgrowth layer.
   */
  function listPlants() {
    const random = seededRandom(1761);
    const places = setOut(EDGE, 0.9);
    const plants = [];
    for (const place of places) {
      if (place.z <= PILING_START_Z) {
        if (random() < 0.72) {
          const [hx, , hz] = pointAt(place, 3.6, GROUND);
          plants.push({
            species: "shrub",
            x: hx + (random() - 0.5) * 0.35,
            z: hz + (random() - 0.5) * 0.35,
            y: GROUND - 0.15,
            height: 1.55 + random() * 0.35,
            breadth: 1.6,
            tint: TINT.hedge,
            staysGreen: true,
          });
        }
        if (random() < 0.28) {
          const [bx, , bz] = pointAt(place, 1.6 + random() * 0.8, PILING_TOP);
          plants.push({
            species: "shrub",
            x: bx,
            z: bz,
            y: PILING_TOP + 0.1,
            height: 0.9 + random() * 0.8,
            breadth: 1.3 + random() * 0.5,
            tint: TINT.bush,
          });
        }
        continue;
      }
      if (cutShare(place) > 0.35) continue;
      if (random() < 0.9) {
        const out = lerp(1.15, 2.75, random());
        const y = lerp(0.65, 1.85, (out - 1.15) / 1.6) - 0.15;
        const [x, , z] = pointAt(place, out, y);
        const tints = [TINT.scrub, TINT.dry, TINT.sage];
        plants.push({
          species: "shrub",
          x: x + (random() - 0.5) * 0.5,
          z: z + (random() - 0.5) * 0.5,
          y,
          height: 0.55 + random() * 0.65,
          breadth: 1.2 + random() * 0.85,
          tint: tints[Math.floor(random() * tints.length)],
        });
      }
      if (random() < 0.12) {
        const [x, , z] = pointAt(place, 2.4 + random() * 1.3, 1.75);
        plants.push({
          species: "shrub",
          x,
          z,
          y: 1.5 + random() * 0.5,
          height: 1.0 + random() * 0.85,
          breadth: 1.4 + random() * 0.6,
          tint: TINT.bush,
        });
      }
    }
    plants.push(
      {
        species: "pine",
        x: -817,
        z: -1168,
        y: GROUND,
        height: 15.5,
        tint: TINT.conifer,
        staysGreen: true,
      },
      {
        species: "oak",
        x: -822,
        z: -1220,
        y: GROUND,
        height: 10.5,
        tint: TINT.hedge,
        staysGreen: true,
      },
    );
    return plants;
  }

  /**
   * Build the shaped Radnor Gardens bank and the short sheet-piled retaining edge by the school.
   * @returns {THREE.Group} The shaped bank and piling trim.
   */
  function build() {
    const group = new THREE.Group();
    group.name = "radnor-gardens-bank";
    group.add(createBankMesh(), createPilingAndCheeks());
    return group;
  }

  return { isBankBuiltAt, groundCuts, listPlants, build };
})();
