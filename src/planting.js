/*
 * Trees, shrubs and reeds: what they look like, where they grow, and planting them. A plant is an object with its species, x, y
 * and z. If it is planted by hand it may also have a height and breadth in metres, staysGreen to keep it from turning yellow, and a
 * tint: the hue, saturation and lightness of its leaves.
 *
 * Everything here that is left to chance takes its random numbers from the caller, and which ones it takes depends on the order of
 * the calls. Give each reach a stream of its own, so that changing one never reshuffles another.
 */
WeirPool.planting = (() => {
  const { world, util } = WeirPool;
  const { LEVELS } = world;
  const { canvasTexture, mergeParts, rodBetween, lerp, clamp, distanceToPolyline } = util;
  const TILE = { leaves: 0, strands: 1, reeds: 2, twigs: 3 };
  /** Metres between the squares that may each hold a tree. */
  const TREE_SPACING = 7;
  /** Metres that a willow must be from a footbridge or lock gate. */
  const CROSSING_ROOM = 9;

  /** Draw one tile of the foliage atlas: a spray of small leaves, hanging willow strands, or reeds. */
  const FOLIAGE_PAINTERS = [
    /** Paint a broad-leaved spray. */
    (context, size, chance) => {
      for (let i = 0; i < 620; i++) {
        const angle = chance() * Math.PI * 2;
        const radius = Math.pow(chance(), 0.6) * size * (0.36 + 0.1 * Math.sin(angle * 5));
        paintLeaf(
          context,
          chance,
          size / 2 + Math.cos(angle) * radius,
          size / 2 + Math.sin(angle) * radius,
          5 + chance() * 8,
          3 + chance() * 3.5,
          chance() * 6.28,
        );
      }
    },
    /** Paint hanging willow strands. */
    (context, size, chance) => {
      for (let strand = 0; strand < 26; strand++) {
        const x = size * (0.08 + 0.84 * chance());
        const length = size * (0.55 + chance() * 0.42);
        const sway = (chance() - 0.5) * 40;
        for (let y = 8; y < length; y += 6)
          paintLeaf(
            context,
            chance,
            x + sway * (y / size) ** 2 + (chance() - 0.5) * 12,
            y,
            9 + chance() * 5,
            2.4,
            1.57 + (chance() - 0.5) * 0.9,
          );
      }
    },
    /** Paint reed blades with a few seed heads. */
    (context, size, chance) => {
      for (let blade = 0; blade < 60; blade++) {
        const x = size * (0.1 + 0.8 * chance());
        const height = size * (0.45 + chance() * 0.5);
        const shade = 0.6 + chance() * 0.4;
        context.strokeStyle = `rgb(${245 * shade},${240 * shade},${190 * shade})`;
        context.lineWidth = 5 + chance() * 4;
        context.beginPath();
        context.moveTo(x, size);
        context.quadraticCurveTo(x, size - height * 0.6, x + (chance() - 0.5) * 90, size - height);
        context.stroke();
      }
    },
    /** Paint a loose, twiggy spray for shrubs and birches. */
    (context, size, chance) => {
      for (let twig = 0; twig < 34; twig++) {
        const angle = chance() * Math.PI * 2;
        const reach = size * (0.25 + chance() * 0.22);
        for (let step = 0.1; step < 1; step += 0.06)
          paintLeaf(
            context,
            chance,
            size / 2 + Math.cos(angle) * reach * step + (chance() - 0.5) * 22,
            size / 2 + Math.sin(angle) * reach * step + (chance() - 0.5) * 22,
            6 + chance() * 6,
            3.6,
            angle + chance() - 0.5,
          );
      }
    },
  ];

  /** Paint one pale leaf, to be tinted by the plant it belongs to. */
  function paintLeaf(context, chance, x, y, length, breadth, angle) {
    const shade = 0.68 + chance() * 0.42;
    context.fillStyle = `rgb(${232 * shade},${238 * shade},${206 * shade})`;
    context.beginPath();
    context.ellipse(x, y, length, breadth, angle, 0, 7);
    context.fill();
  }

  /** Paint the two-by-two foliage atlas, clipping each tile so its neighbours stay clear. */
  function createFoliageAtlas(chance) {
    const tile = 384;
    return canvasTexture(tile * 2, tile * 2, (context) => {
      FOLIAGE_PAINTERS.forEach((paint, i) => {
        context.save();
        context.translate((i % 2) * tile, Math.floor(i / 2) * tile);
        context.beginPath();
        context.rect(3, 3, tile - 6, tile - 6);
        context.clip();
        paint(context, tile, chance);
        context.restore();
      });
    });
  }

  /** Build a textured foliage card, with one soft normal over the whole card and brightness fading towards its foot. */
  function foliageCard({
    position,
    width: cardWidth,
    height,
    tilt = 0,
    roll = 0,
    spin,
    tile,
    normal,
    light,
    warmth = 0,
  }) {
    const geometry = new THREE.PlaneGeometry(cardWidth, height);
    const { uv } = geometry.attributes;
    for (let k = 0; k < 4; k++)
      uv.setXY(k, (uv.getX(k) + (tile % 2)) / 2, (uv.getY(k) + 1 - Math.floor(tile / 2)) / 2);
    geometry
      .rotateZ(roll)
      .rotateX(tilt)
      .rotateY(spin)
      .translate(position.x, position.y, position.z);
    for (let k = 0; k < 4; k++) geometry.attributes.normal.setXYZ(k, normal.x, normal.y, normal.z);
    return {
      geometry,
      color: new THREE.Color(light * (1 + warmth), light, light * (1 - warmth * 0.6)),
    };
  }

  /**
   * Scatter leaf cards through a crown one unit tall.
   * @param {() => number} chance Random numbers from 0 to 1.
   * @param {object} shape Card count and size, crown centre height, horizontal and vertical radius, lumpiness of the outline, and
   *   how much narrower it is at the top than at the foot (taper, from 0 to 1).
   */
  function crownParts(
    chance,
    { cards, size, centre, radius, tall, lumps = 0.25, tile = TILE.leaves, seed = 0, taper = 0 },
  ) {
    const parts = [];
    for (let i = 0; i < cards; i++) {
      const up = 1 - ((i + 0.5) / cards) * 1.86;
      const ring = Math.sqrt(1 - up * up);
      const angle = i * 2.39996;
      const bump = Math.sin(angle * 2 + seed + up * 3) * Math.cos(up * 5 + angle * 3 + seed * 2);
      const reach = (0.62 + chance() * 0.38) * (1 + bump * lumps);
      const breadth = radius * (1 - (taper * (up + 1)) / 2);
      const position = new THREE.Vector3(
        Math.cos(angle) * ring * breadth * reach,
        centre + up * tall * reach,
        Math.sin(angle) * ring * breadth * reach,
      );
      const normal = new THREE.Vector3(
        Math.cos(angle) * ring,
        up * 0.7 + 0.45,
        Math.sin(angle) * ring,
      ).normalize();
      const light =
        lerp(0.5, 1.05, clamp((up + 0.8) / 1.5, 0, 1)) *
        lerp(0.72, 1.08, clamp((reach - 0.6) / 0.5, 0, 1)) *
        (0.9 + chance() * 0.2);
      const scale = size * (0.75 + chance() * 0.5);
      parts.push(
        foliageCard({
          position,
          width: scale,
          height: scale,
          tilt: (chance() - 0.5) * 2.2,
          roll: chance() * 6,
          spin: chance() * 6.28,
          tile,
          normal,
          light,
          warmth: (chance() - 0.5) * 0.22,
        }),
      );
    }
    return parts;
  }

  /** Build the trailing curtains of a weeping willow. */
  function willowParts(chance) {
    const parts = crownParts(chance, {
      cards: 34,
      size: 0.34,
      centre: 0.72,
      radius: 0.36,
      tall: 0.24,
      lumps: 0.15,
    });
    for (let i = 0; i < 46; i++) {
      const angle = i * 2.39996;
      const reach = 0.24 + 0.26 * Math.sqrt((i + 0.5) / 46);
      const height = 0.26 + chance() * 0.46;
      const top = 0.86 - reach * 0.55;
      const position = new THREE.Vector3(
        Math.cos(angle) * reach,
        top - height / 2,
        Math.sin(angle) * reach,
      );
      const normal = new THREE.Vector3(Math.cos(angle), 0.7, Math.sin(angle)).normalize();
      parts.push(
        foliageCard({
          position,
          width: 0.26,
          height,
          spin: Math.PI / 2 - angle + (chance() - 0.5) * 0.9,
          tile: TILE.strands,
          normal,
          light: 0.72 + chance() * 0.35,
          warmth: chance() * 0.12,
        }),
      );
    }
    return parts;
  }

  /** Build a clump of reeds from crossed cards standing on the ground. */
  function reedParts(chance) {
    return Array.from({ length: 5 }, (_, i) => {
      const angle = (i / 5) * Math.PI;
      const position = new THREE.Vector3(
        Math.cos(angle * 2) * 0.35,
        0.5,
        Math.sin(angle * 2) * 0.35,
      );
      return foliageCard({
        position,
        width: 1.2,
        height: 0.85 + chance() * 0.3,
        spin: angle,
        tile: TILE.reeds,
        normal: new THREE.Vector3(0, 1, 0),
        light: 0.9 + chance() * 0.2,
      });
    });
  }

  /** Build a trunk and boughs that sample a solid patch of the foliage atlas, so a tree is a single mesh. */
  function trunkParts(rods, bark = [0.5, 0.29, 0.42], { sides = 5, openEnded = false } = {}) {
    return rods.map(([start, end, radius, endRadius]) => {
      const geometry = rodBetween(start, end, radius, sides, endRadius, openEnded);
      const { uv } = geometry.attributes;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.25, 0.75);
      return { geometry, color: new THREE.Color(...bark) };
    });
  }

  /** Build an open-ended simplified trunk rod for mid- and far-range tree LODs. */
  const lodTrunkParts = (rods, sides, bark) => trunkParts(rods, bark, { sides, openEnded: true });

  /** Build crossed vertical cards (plus an optional top cap) for a far-range LOD 2 crown impostor. */
  function crossedCards({
    centre,
    radius,
    tall,
    tile = TILE.leaves,
    count = 3,
    hasCap = true,
    capTile = tile,
    taper = 0,
  }) {
    const parts = [];
    const width = radius * 2.15 * (1 - taper * 0.2);
    const height = tall * 2.1;
    for (let i = 0; i < count; i++) {
      const spin = (i / count) * Math.PI;
      parts.push(
        foliageCard({
          position: new THREE.Vector3(0, centre, 0),
          width,
          height,
          spin,
          tile,
          normal: new THREE.Vector3(Math.cos(spin) * 0.4, 0.9, Math.sin(spin) * 0.4).normalize(),
          light: 0.86,
        }),
      );
    }
    if (hasCap) {
      parts.push(
        foliageCard({
          position: new THREE.Vector3(0, centre + tall * 0.42, 0),
          width: radius * 1.75,
          height: radius * 1.75,
          tilt: Math.PI / 2,
          spin: 0.4,
          tile: capTile,
          normal: new THREE.Vector3(0, 1, 0),
          light: 0.98,
        }),
      );
    }
    return parts;
  }

  /** Attach mid-range (LOD 1) and far-range (LOD 2) geometries to each species using an isolated PRNG. */
  function attachSpeciesLods(species) {
    const lodChance = util.seededRandom(773);
    const model = (...parts) => mergeParts(parts.flat());
    const mainTrunk = [[[0, -0.03, 0], [0.01, 0.5, 0], 0.026, 0.015]];
    const pineTrunk = [[[0, -0.03, 0], [-0.03, 0.8, 0], 0.024, 0.012]];
    const pineBark = [0.62, 0.42, 0.4];

    /** Build mid-range LOD 1 weeping willow crown and hanging strand cards. */
    const lodWillow1 = () => {
      const parts = crownParts(lodChance, {
        cards: 8,
        size: 0.52,
        centre: 0.72,
        radius: 0.36,
        tall: 0.24,
        lumps: 0.15,
      });
      for (let i = 0; i < 10; i++) {
        const angle = i * 2.39996;
        const reach = 0.26 + 0.22 * Math.sqrt((i + 0.5) / 10);
        const height = 0.38 + lodChance() * 0.34;
        const top = 0.84 - reach * 0.5;
        parts.push(
          foliageCard({
            position: new THREE.Vector3(
              Math.cos(angle) * reach,
              top - height / 2,
              Math.sin(angle) * reach,
            ),
            width: 0.42,
            height,
            spin: Math.PI / 2 - angle,
            tile: TILE.strands,
            normal: new THREE.Vector3(Math.cos(angle), 0.7, Math.sin(angle)).normalize(),
            light: 0.82 + lodChance() * 0.2,
          }),
        );
      }
      return parts;
    };

    const lods = {
      oak: [
        model(
          crownParts(lodChance, {
            cards: 18,
            size: 0.48,
            centre: 0.6,
            radius: 0.4,
            tall: 0.37,
            lumps: 0.3,
            seed: 1,
          }),
          lodTrunkParts(mainTrunk, 4),
        ),
        model(
          crossedCards({ centre: 0.6, radius: 0.4, tall: 0.37, tile: TILE.leaves }),
          lodTrunkParts(mainTrunk, 3),
        ),
      ],
      ash: [
        model(
          crownParts(lodChance, {
            cards: 16,
            size: 0.44,
            centre: 0.61,
            radius: 0.29,
            tall: 0.39,
            lumps: 0.4,
            tile: TILE.twigs,
            seed: 4,
          }),
          lodTrunkParts(mainTrunk, 4),
        ),
        model(
          crossedCards({ centre: 0.61, radius: 0.3, tall: 0.39, tile: TILE.leaves }),
          lodTrunkParts(mainTrunk, 3),
        ),
      ],
      poplar: [
        model(
          crownParts(lodChance, {
            cards: 16,
            size: 0.28,
            centre: 0.54,
            radius: 0.105,
            tall: 0.47,
            lumps: 0.2,
            seed: 7,
          }),
          lodTrunkParts([[[0, -0.03, 0], [0, 0.5, 0], 0.016, 0.008]], 4),
        ),
        model(crossedCards({ centre: 0.54, radius: 0.115, tall: 0.47, tile: TILE.leaves })),
      ],
      pine: [
        model(
          crownParts(lodChance, {
            cards: 12,
            size: 0.44,
            centre: 0.78,
            radius: 0.3,
            tall: 0.2,
            lumps: 0.55,
            tile: TILE.twigs,
            seed: 6,
          }),
          lodTrunkParts(pineTrunk, 4, pineBark),
        ),
        model(
          crossedCards({ centre: 0.78, radius: 0.3, tall: 0.22, tile: TILE.leaves }),
          lodTrunkParts(pineTrunk, 3, pineBark),
        ),
      ],
      willow: [
        model(lodWillow1(), lodTrunkParts([[[0, -0.03, 0], [0.03, 0.4, 0], 0.04, 0.03]], 4)),
        model(
          crossedCards({
            centre: 0.56,
            radius: 0.42,
            tall: 0.38,
            tile: TILE.strands,
            capTile: TILE.leaves,
          }),
        ),
      ],
      distant: [
        model(
          crownParts(lodChance, {
            cards: 8,
            size: 0.68,
            centre: 0.58,
            radius: 0.33,
            tall: 0.36,
            lumps: 0.3,
            seed: 2,
          }),
          lodTrunkParts([[[0, -0.03, 0], [0, 0.4, 0], 0.026, 0.02]], 4),
        ),
        model(crossedCards({ centre: 0.58, radius: 0.34, tall: 0.36, tile: TILE.leaves })),
      ],
      shrub: [
        model(
          crownParts(lodChance, {
            cards: 8,
            size: 0.82,
            centre: 0.36,
            radius: 0.52,
            tall: 0.42,
            lumps: 0.35,
            tile: TILE.twigs,
            seed: 3,
          }),
        ),
        model(
          crossedCards({
            centre: 0.38,
            radius: 0.5,
            tall: 0.4,
            tile: TILE.leaves,
            count: 2,
            hasCap: false,
          }),
        ),
      ],
      cedar: [
        model(
          crownParts(util.seededRandom(1908), {
            cards: 26,
            size: 0.4,
            centre: 0.5,
            radius: 0.52,
            tall: 0.52,
            lumps: 0.22,
            tile: TILE.twigs,
            seed: 5,
            taper: 0.5,
          }),
          lodTrunkParts([[[0, -0.03, 0], [0, 0.8, 0], 0.035, 0.012]], 4),
        ),
        model(
          crossedCards({
            centre: 0.5,
            radius: 0.48,
            tall: 0.5,
            tile: TILE.leaves,
            taper: 0.5,
          }),
          lodTrunkParts([[[0, -0.03, 0], [0, 0.8, 0], 0.035, 0.012]], 3),
        ),
      ],
      reeds: [
        species.reeds.model,
        model(
          crossedCards({
            centre: 0.5,
            radius: 0.6,
            tall: 0.5,
            tile: TILE.reeds,
            count: 2,
            hasCap: false,
          }),
        ),
      ],
    };

    for (const [name, pair] of Object.entries(lods)) species[name].model.userData.lods = pair;
    return species;
  }

  /** Create each species: its model, height range in metres, and foliage hue, saturation and lightness ranges. */
  function createSpecies(chance) {
    const boughs = [
      [[0, -0.03, 0], [0.01, 0.5, 0], 0.026, 0.015],
      [[0, 0.26, 0], [0.15, 0.52, 0.06], 0.014, 0.006],
      [[0, 0.3, 0], [-0.14, 0.56, -0.07], 0.013, 0.006],
    ];
    const model = (...parts) => mergeParts(parts.flat());
    const species = attachSpeciesLods({
      oak: {
        model: model(
          crownParts(chance, {
            cards: 88,
            size: 0.27,
            centre: 0.6,
            radius: 0.4,
            tall: 0.37,
            lumps: 0.3,
            seed: 1,
          }),
          trunkParts(boughs),
        ),
        height: [9, 16],
        hue: [0.23, 0.3],
        saturation: 0.42,
        lightness: [0.27, 0.38],
      },
      ash: {
        model: model(
          crownParts(chance, {
            cards: 80,
            size: 0.24,
            centre: 0.61,
            radius: 0.29,
            tall: 0.39,
            lumps: 0.4,
            tile: TILE.twigs,
            seed: 4,
          }),
          trunkParts(boughs),
        ),
        height: [11, 18],
        hue: [0.21, 0.27],
        saturation: 0.4,
        lightness: [0.3, 0.42],
      },
      poplar: {
        model: model(
          crownParts(chance, {
            cards: 84,
            size: 0.15,
            centre: 0.54,
            radius: 0.105,
            tall: 0.47,
            lumps: 0.2,
            seed: 7,
          }),
          trunkParts([[[0, -0.03, 0], [0, 0.5, 0], 0.016, 0.008]]),
        ),
        height: [18, 25],
        hue: [0.25, 0.3],
        saturation: 0.36,
        lightness: [0.26, 0.33],
      },
      pine: {
        model: model(
          crownParts(chance, {
            cards: 46,
            size: 0.26,
            centre: 0.78,
            radius: 0.3,
            tall: 0.2,
            lumps: 0.55,
            tile: TILE.twigs,
            seed: 6,
          }),
          trunkParts(
            [
              [[0, -0.03, 0], [-0.03, 0.8, 0], 0.024, 0.012],
              [[-0.01, 0.5, 0], [0.2, 0.68, 0.05], 0.009, 0.004],
              [[-0.02, 0.6, 0], [-0.2, 0.76, -0.06], 0.009, 0.004],
            ],
            [0.62, 0.42, 0.4],
          ),
        ),
        height: [15, 20],
        hue: [0.27, 0.32],
        saturation: 0.26,
        lightness: [0.17, 0.22],
      },
      willow: {
        model: model(
          willowParts(chance),
          trunkParts([
            [[0, -0.03, 0], [0.03, 0.4, 0], 0.04, 0.03],
            [[0.03, 0.38, 0], [0.18, 0.7, 0.05], 0.025, 0.01],
            [[0.03, 0.38, 0], [-0.15, 0.7, -0.06], 0.025, 0.01],
          ]),
        ),
        height: [8, 12],
        hue: [0.21, 0.24],
        saturation: 0.36,
        lightness: [0.36, 0.44],
      },
      distant: {
        model: model(
          crownParts(chance, {
            cards: 20,
            size: 0.5,
            centre: 0.58,
            radius: 0.33,
            tall: 0.36,
            lumps: 0.3,
            seed: 2,
          }),
          trunkParts([[[0, -0.03, 0], [0, 0.4, 0], 0.026, 0.02]]),
        ),
        height: [9, 17],
        hue: [0.23, 0.3],
        saturation: 0.38,
        lightness: [0.27, 0.38],
      },
      shrub: {
        model: model(
          crownParts(chance, {
            cards: 24,
            size: 0.62,
            centre: 0.36,
            radius: 0.52,
            tall: 0.42,
            lumps: 0.35,
            tile: TILE.twigs,
            seed: 3,
          }),
        ),
        height: [1.4, 3.6],
        hue: [0.21, 0.31],
        saturation: 0.4,
        lightness: [0.27, 0.4],
      },
      cedar: {
        model: model(
          crownParts(util.seededRandom(1907), {
            cards: 190,
            size: 0.2,
            centre: 0.5,
            radius: 0.52,
            tall: 0.52,
            lumps: 0.22,
            tile: TILE.twigs,
            seed: 5,
            taper: 0.5,
          }),
          trunkParts([[[0, -0.03, 0], [0, 0.8, 0], 0.035, 0.012]]),
        ),
        height: [16, 20],
        hue: [0.3, 0.33],
        saturation: 0.24,
        lightness: [0.13, 0.15],
      },
      reeds: {
        model: model(reedParts(chance)),
        height: [1.1, 2],
        hue: [0.16, 0.24],
        saturation: 0.34,
        lightness: [0.34, 0.46],
      },
    });
    return WeirPool.occlusion.shadeSpecies(species);
  }

  /** Outlines of ground that has been built over by hand, as [x, z] pairs. */
  const builtOver = [];
  /**
   * Leave out the plants that would grow by themselves in an area. Chance is drawn on as if they had, so the rest stay as they are.
   * @param {number[][]} outline The area, as [x, z] pairs.
   */
  const buildOver = (outline) => builtOver.push(outline);
  /** Tell whether a plant that was not planted by hand would be in such an area. */
  const isBuiltOver = ({ x, z, height }) =>
    height === undefined && builtOver.some((outline) => util.pointInPolygon(x, z, outline));

  /** Create the material that all plants share. */
  function createFoliage(chance) {
    const map = createFoliageAtlas(chance);
    map.userData.shared = true;
    const material = util.lightBothSides(
      new THREE.MeshStandardMaterial({
        map,
        vertexColors: true,
        alphaTest: 0.38,
        side: THREE.DoubleSide,
        roughness: 0.95,
        envMapIntensity: 0.8,
      }),
    );
    material.userData.shared = true;
    return material;
  }

  /**
   * Start a map of a rectangle at one cell per metre, so that planting can be decided by looking up a cell.
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} area The rectangle, in whole metres. A point outside it is
   *   taken to be like the nearest one inside.
   * @returns {object} Functions to draw on it, each with how many metres further to reach on every side, and read().
   */
  function createPlantingMap({ minX, maxX, minZ, maxZ }) {
    const WOOD = "#0f0";
    const BLOCKED = "#f00";
    const [width, depth] = [maxX - minX, maxZ - minZ];
    const canvas = util.createCanvas(width, depth);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.globalCompositeOperation = "lighter";
    context.lineJoin = context.lineCap = "round";

    /** Draw outlines or a line, as [x, z] pairs, with a margin. */
    const draw = (outlines, color, margin, isFilled) => {
      context.fillStyle = context.strokeStyle = color;
      context.lineWidth = margin * 2;
      context.beginPath();
      for (const points of outlines) {
        points.forEach(([x, z], i) =>
          i ? context.lineTo(x - minX, z - minZ) : context.moveTo(x - minX, z - minZ),
        );
        if (isFilled) context.closePath();
      }
      if (isFilled) context.fill();
      context.stroke();
    };

    return {
      /** Mark a wood. */
      addWood: (points, margin = 0.5) => draw([points], WOOD, margin, true),
      /** Keep an area clear. Holes in it, such as islands, must run the opposite way round to it. */
      block: (points, margin, holes = []) => draw([points, ...holes], BLOCKED, margin, true),
      /** Keep a line clear. */
      blockLine: (points, margin) => draw([points], BLOCKED, margin, false),
      /**
       * Read back what has been drawn so far.
       * @returns {{isBlocked: function(number, number): boolean, isWood: function(number, number): boolean}} Tests for a point,
       *   which do not change if more is drawn.
       */
      read() {
        const { data } = context.getImageData(0, 0, width, depth);
        /** Find the red, green or blue channel of the cell under a point. */
        const cell = (x, z, channel) =>
          data[
            (Math.floor(clamp(z - minZ, 0, depth - 1)) * width +
              Math.floor(clamp(x - minX, 0, width - 1))) *
              4 +
              channel
          ];
        return { isBlocked: (x, z) => cell(x, z, 0) > 60, isWood: (x, z) => cell(x, z, 1) > 127 };
      },
    };
  }

  /**
   * Perhaps grow a tree somewhere in a 7 m square: likely in mapped woods, seldom among houses, and less often away from the river.
   * It always draws on chance the same number of times.
   * @returns {object|null} The tree, or null.
   */
  function growTree(map, x, z, chance, isBuiltUp, clearance) {
    const [px, pz] = [x + chance() * 6.5, z + chance() * 6.5];
    const [growthRoll, thinRoll, speciesRoll] = [chance(), chance(), chance()];
    const reach = -clearance(px, pz);
    const likelihood = map.isWood(px, pz)
      ? reach < 90
        ? 0.8
        : 0.34
      : isBuiltUp(px, pz)
        ? 0.06
        : reach < 45
          ? 0.55
          : 0.12;
    if (growthRoll > likelihood || (reach > 210 && thinRoll < 0.55) || map.isBlocked(px, pz))
      return null;
    const copse = Math.sin(px * 0.031 + 1.3) * Math.cos(pz * 0.027 + 0.4);
    const species =
      reach > 95
        ? "distant"
        : speciesRoll < 0.45 + copse * 0.35
          ? "oak"
          : speciesRoll < 0.96
            ? "ash"
            : "poplar";
    return { species, x: px, z: pz, y: LEVELS.ground };
  }

  /**
   * Choose where trees grow by themselves in a rectangle.
   * @param {object} map What is known about the ground, from createPlantingMap's read().
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} area The rectangle.
   * @param {() => number} chance Random numbers from 0 to 1, of which each 7 m square takes five.
   * @param {(x: number, z: number) => boolean} [isBuiltUp] Whether a point is among gardens and houses, where trees are few.
   * @param {(x: number, z: number) => number} [clearance] Gives the metres of open water around a point, less than zero on land.
   * @returns {object[]} The trees.
   */
  function placeTrees(
    map,
    { minX, maxX, minZ, maxZ },
    chance,
    isBuiltUp = () => false,
    clearance = world.clearance,
  ) {
    const trees = [];
    for (let x = minX; x < maxX; x += TREE_SPACING)
      for (let z = minZ; z < maxZ; z += TREE_SPACING) {
        const tree = growTree(map, x, z, chance, isBuiltUp, clearance);
        if (tree) trees.push(tree);
      }
    return trees;
  }

  /**
   * Line banks that are only seen from afar with trees, so that the river goes out of sight among them.
   * @param {object[]} steps The banks' steps, from traceBank.
   * @param {() => number} chance Random numbers from 0 to 1.
   * @param {object} site What is known about the place.
   * @param {(x: number, z: number) => boolean} site.isWater Whether a point is in any water.
   * @param {(x: number, z: number) => boolean} site.isDistant Whether a point is far enough off for the simplest trees.
   * @param {number[]} [site.rows] Metres from the water's edge to each row of trees.
   * @returns {object[]} The trees.
   */
  function placeTreesAlong(steps, chance, { isWater, isDistant, rows = [7, 17] }) {
    const spacing = 9;
    const trees = [];
    let due = 0;
    for (const { x0, z0, outX, outZ, kind, length } of steps) {
      if (kind === "open") continue;
      due -= length;
      if (due > 0) continue;
      due += spacing;
      for (const row of rows) {
        const out = row + chance() * 7;
        const [x, z] = [x0 + outX * out + chance() * 3, z0 + outZ * out + chance() * 3];
        const isWet = [0, 5].some((margin) => isWater(x - outX * margin, z - outZ * margin));
        const species = isDistant(x, z) ? "distant" : chance() < 0.5 ? "oak" : "ash";
        if (!isWet) trees.push({ species, x, z, y: LEVELS.ground });
      }
    }
    return trees;
  }

  /**
   * Dress natural banks with shrubs up the slope, reeds in patches along the waterline and willows leaning over.
   * @param {object} map What is known about the ground, from createPlantingMap's read().
   * @param {Array<{profile: number[][], level: number, steps: object[]}>} banks The banks, traced by traceBank.
   * @param {() => number} chance Random numbers from 0 to 1.
   * @param {object} site What is known about the place.
   * @param {(x: number, z: number) => boolean} site.isWater Whether a point is in any water.
   * @param {Array<number[][]>} [site.crossings] Lines of footbridges and lock gates, which willows would foul.
   * @param {(x: number, z: number) => boolean} [site.isBareAt] Whether a point on the water's edge has no plants.
   * @param {(plant: object) => boolean} [site.isKeptClear] Whether a plant would be in the way of something. Unlike with isBareAt,
   *   chance is drawn on as if it had grown.
   * @param {(x: number, z: number) => boolean} [site.isUnmapped] Whether a point is past what the map of the ground covers, where
   *   willows go by nothing on it.
   * @param {(x: number, z: number) => number} [site.clearance] As for placeTrees.
   * @returns {object[]} The plants.
   */
  function placeBankPlants(
    map,
    banks,
    chance,
    {
      isWater,
      crossings = [],
      isBareAt = () => false,
      isKeptClear = () => false,
      isUnmapped = () => false,
      clearance = world.clearance,
    },
  ) {
    const plants = [];
    for (const { profile, level, steps } of banks) {
      if (!profile) continue;
      const isTidal = level === LEVELS.tidal;
      for (const { x0, z0, x1, z1, start, end, kind, along, length } of steps) {
        if (kind !== "earth" || isBareAt((x0 + x1) / 2, (z0 + z1) / 2)) continue;
        const at = (t, out) => [
          lerp(x0, x1, t) + lerp(start[0], end[0], t) * out,
          lerp(z0, z1, t) + lerp(start[1], end[1], t) * out,
        ];
        const isReedy = Math.sin(along * 0.07) + Math.sin(along * 0.023 + 2) > 0.25;
        const [crestOut] = profile[0];
        for (let step = 0; step < length; step += 1.3) {
          const t = (step + chance()) / Math.max(length, 1.3);
          const [roll, slope] = [chance(), chance()];
          if (isReedy && roll < 0.8) {
            const [x, z] = at(t, isTidal ? -0.2 - chance() * 0.6 : -0.3 - chance() * 0.4);
            plants.push({ species: "reeds", x, z, y: level - 0.15 });
          }
          if (roll > (isReedy ? 0.75 : 0.42)) {
            const [x, z] = at(t, crestOut * (0.35 + slope));
            plants.push({
              species: "shrub",
              x,
              z,
              y: lerp(isTidal ? 1.1 : 2.2, LEVELS.ground, clamp(slope * 1.4, 0, 1)) - 0.3,
            });
          }
        }
        if (chance() < 0.075) {
          const [x, z] = at(0.5, 3.4);
          if (isUnmapped(x, z) || !map.isBlocked(x, z) || clearance(x, z) > -9)
            plants.push({ species: "willow", x, z, y: LEVELS.ground });
        }
      }
    }
    const isNearCrossing = (x, z) =>
      crossings.some((line) => distanceToPolyline(x, z, line) < CROSSING_ROOM);
    return plants.filter(
      (plant) =>
        !isKeptClear(plant) &&
        (plant.species !== "willow" ||
          (!isNearCrossing(plant.x, plant.z) && !isWater(plant.x, plant.z))),
    );
  }

  /** Group plants by species and map cell, so that unseen cells are skipped. Cells are so many metres wide. */
  function groupByCell(plants, width) {
    const cells = new Map();
    for (const plant of plants) {
      const cellSize = plant.species === "distant" ? 400 : width;
      const key = `${plant.species}:${Math.floor((plant.x + 40) / cellSize)}:${Math.floor(plant.z / cellSize)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(plant);
    }
    return [...cells.values()];
  }

  /** Find how to change a colour to a tint, keeping some of how much lighter or darker chance made it than leaves are on the whole. */
  function offsetTo(color, [hue, saturation, lightness]) {
    const { h, s, l } = color.getHSL({});
    return [hue - h, saturation - s, lightness * clamp(0.65 + l, 0.8, 1.15) - l];
  }

  /**
   * Draw plants as instanced meshes, grouped by species and map cell.
   * @param {object[]} plants What to plant.
   * @param {object} species From createSpecies.
   * @param {THREE.Material} material From createFoliage.
   * @param {() => number} chance Random numbers from 0 to 1, for each plant's size, turn and colour.
   * @param {(plant: object, girth: number) => boolean} [isCleared] Whether to leave out a plant that would be so many metres wide.
   * @param {number} [cellSize] Width of the cells in metres. Wider ones take fewer draw calls, but more trees that are out of view.
   * @returns {THREE.InstancedMesh[]} A mesh for each species in each cell.
   */
  function createPlants(
    plants,
    species,
    material,
    chance,
    isCleared = () => false,
    cellSize = 220,
  ) {
    const matrix = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const color = new THREE.Color();
    return groupByCell(plants, cellSize).map((members) => {
      const kind = species[members[0].species];
      const mesh = new THREE.InstancedMesh(kind.model, material, members.length);
      let planted = 0;
      for (const plant of members) {
        const height = plant.height ?? lerp(...kind.height, chance());
        const girth = (plant.breadth ?? height) * (0.85 + chance() * 0.35);
        const spin = chance() * Math.PI * 2;
        const isTurning = chance() < 0.025 && !plant.staysGreen;
        color.setHSL(
          isTurning ? 0.12 : lerp(...kind.hue, chance()),
          kind.saturation,
          lerp(...kind.lightness, chance()),
        );
        if (plant.tint) color.offsetHSL(...offsetTo(color, plant.tint));
        if (isCleared(plant, girth) || isBuiltOver(plant)) continue;
        turn.setFromAxisAngle(up, spin);
        mesh.setMatrixAt(
          planted,
          matrix.compose(
            new THREE.Vector3(plant.x, plant.y, plant.z),
            turn,
            new THREE.Vector3(girth, height, girth),
          ),
        );
        mesh.setColorAt(planted++, color);
      }
      mesh.count = planted;
      mesh.computeBoundingSphere();
      mesh.castShadow = members[0].species !== "distant" && members[0].species !== "reeds";
      return mesh;
    });
  }

  /**
   * Set plants along a line at random.
   * @param {number[][]} line Its points, as [x, z].
   * @param {() => number} random Random numbers from 0 to 1.
   * @param {object} row What to plant: the species, metres from one to the next (every), and the least and most metres to the right of
   *   the line (aside), height above the river that they stand at (foot), and size (height).
   * @returns {object[]} The plants.
   */
  function plantRow(line, random, { species, every, aside, foot, height }) {
    return line.slice(1).flatMap(([bx, bz], i) => {
      const [ax, az] = line[i];
      const length = Math.hypot(bx - ax, bz - az);
      const [rightX, rightZ] = [(az - bz) / length, (bx - ax) / length];
      return Array.from({ length: Math.round(length / every) }, () => {
        const [along, out] = [random(), lerp(...aside, random())];
        return {
          species,
          x: lerp(ax, bx, along) + rightX * out,
          z: lerp(az, bz, along) + rightZ * out,
          y: lerp(...foot, random()),
          height: lerp(...height, random()),
        };
      });
    });
  }

  return {
    createFoliage,
    createSpecies,
    buildOver,
    isBuiltOver,
    createPlantingMap,
    placeTrees,
    placeTreesAlong,
    placeBankPlants,
    createPlants,
    plantRow,
  };
})();
