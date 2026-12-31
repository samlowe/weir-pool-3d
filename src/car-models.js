/* Parked cars that can be stood anywhere: the hatchback of src/hatchback-shell.js, and others with a body swept over open wheel arches, lamps let into its corners, a curved glasshouse and round tyres. */
WeirPool.carModels = (() => {
  const { boxAt, lerp, mergeParts } = WeirPool.util;
  const GLASS = 0x141c21;
  const TYRE = 0x16181a;
  const HUB = 0x9ba0a4;
  const TRIM = 0x23262a;
  const HEADLAMP = 0xaab4b9;
  const TAIL_LAMP = 0x8e1613;
  const INDICATOR = 0xc9701c;
  const MATT = new Set([TYRE, TRIM, WeirPool.hatchbackShell.TRIM]);
  const PLATES = { front: 0xf1f1ea, rear: 0xe9c531 };
  const HALF_WIDTH = 0.89;
  const WHEEL = 0.32;
  const ARCH = 0.39;
  const SILL = 0.24;
  /** How far the lamps wrap round the corners, from each end of the car. */
  const LAMP_WRAP = 0.22;
  /**
   * Sizes in metres, ahead of the car's middle: its length and waist height, the side view of its glasshouse as [ahead, height]
   * from the foot of the back window to the foot of the windscreen, where the painted roof starts and ends, and its middle pillar.
   */
  const KINDS = {
    saloon: {
      length: 4.5,
      waist: 0.92,
      cabin: [
        [-1.6, 0.94],
        [-1.25, 1.18],
        [-0.85, 1.39],
        [-0.3, 1.46],
        [0.25, 1.43],
        [0.65, 1.28],
        [1.22, 0.9],
      ],
      roof: [-0.85, 0.25],
      pillar: -0.3,
    },
    estate: {
      length: 4.5,
      waist: 0.98,
      cabin: [
        [-2.15, 0.98],
        [-2.06, 1.35],
        [-1.85, 1.56],
        [-1.2, 1.64],
        [-0.3, 1.66],
        [0.25, 1.6],
        [0.65, 1.38],
        [1.15, 0.96],
      ],
      roof: [-1.85, 0.25],
      pillar: -0.4,
    },
    van: {
      length: 4.9,
      waist: 1.05,
      cabin: [
        [-2.38, 1.06],
        [-2.34, 2.05],
        [-2.15, 2.2],
        [0.75, 2.2],
        [1.15, 2.05],
        [1.75, 1.08],
      ],
      roof: [-2.34, 0.75],
      pillar: 0.35,
      blankBehind: 0.35,
    },
  };

  /** Read the value of a line of [ahead, value] points at a distance ahead, holding its ends. */
  function along(line, ahead) {
    const next = line.findIndex(([z]) => z >= ahead);
    if (next === 0) return line[0][1];
    if (next < 0) return line.at(-1)[1];
    const [[z0, v0], [z1, v1]] = [line[next - 1], line[next]];
    return lerp(v0, v1, (ahead - z0) / (z1 - z0));
  }

  /**
   * Skin a run of cross-sections into smoothly shaded surfaces, one for each colour.
   * @param {Array<{ahead: number, ring: number[][]}>} sections Closed rings of [x, y] points, from the back of the car to its front.
   * @param {function(number, number): number} paintOf Colour of the strip after a ring's point, between a section and the next.
   */
  function loft(sections, paintOf) {
    const around = sections[0].ring.length;
    const positions = sections.flatMap(({ ahead, ring }) =>
      ring.flatMap(([x, y]) => [x, y, ahead]),
    );
    const strips = new Map();
    for (let i = 0; i + 1 < sections.length; i++) {
      for (let k = 0; k < around; k++) {
        const [a, b] = [i * around + k, i * around + ((k + 1) % around)];
        const color = paintOf(i, k);
        if (!strips.has(color)) strips.set(color, []);
        strips.get(color).push(a, b, b + around, a, b + around, a + around);
      }
    }
    const surface = new THREE.BufferGeometry();
    surface.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    surface.setIndex([...strips.values()].flat());
    surface.computeVertexNormals();
    return [...strips].map(([color, index]) => {
      const strip = surface.clone();
      strip.setIndex(index);
      return { geometry: strip.toNonIndexed(), color };
    });
  }

  /** Close the end of a lofted shell with a flat face. */
  function cap({ ahead, ring }, facing, color) {
    const middle = ring.reduce((sum, [, y]) => sum + y, 0) / ring.length;
    const corners = ring.flatMap((point, k) => {
      const next = ring[(k + 1) % ring.length];
      const edge = facing > 0 ? [point, next] : [next, point];
      return [[0, middle], ...edge].flatMap(([x, y]) => [x, y, ahead]);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
    geometry.computeVertexNormals();
    return { geometry, color };
  }

  /** Mirror the right-hand side of a section, listed from the middle of its foot to the middle of its top. */
  const closedRing = (side) => [
    ...side,
    ...side
      .slice(1, -1)
      .toReversed()
      .map(([x, y]) => [-x, y]),
  ];

  /** Sweep the body from bumper to bumper, rounded in plan and section, its sides lifted over each wheel. */
  function bodyParts({ length, waist, cabin }, axle, paint) {
    const half = length / 2;
    const [foot, screen] = [cabin[0][0], cabin.at(-1)[0]];
    const deck = [
      [-half, waist - 0.14],
      [-half + 0.05, waist - 0.05],
      [-half + 0.14, waist - 0.015],
      [foot, waist],
      [screen, waist - 0.01],
      [half - 0.5, waist - 0.09],
      [half - 0.2, waist - 0.15],
      [half - 0.05, waist - 0.2],
      [half, waist - 0.28],
    ];
    const plan = [
      [-half, 0.7],
      [-half + 0.06, 0.79],
      [-half + 0.2, 0.85],
      [-half + 0.45, HALF_WIDTH - 0.01],
      [-axle, HALF_WIDTH],
      [axle, HALF_WIDTH],
      [half - 0.45, HALF_WIDTH - 0.03],
      [half - 0.2, 0.81],
      [half - 0.06, 0.73],
      [half, 0.62],
    ];
    const under = [
      [-half, 0.34],
      [-half + 0.2, SILL + 0.04],
      [-half + 0.4, SILL],
      [half - 0.4, SILL],
      [half - 0.15, SILL + 0.02],
      [half, 0.29],
    ];
    const lift = (ahead) => {
      const reach = Math.min(Math.abs(ahead - axle), Math.abs(ahead + axle));
      const arched = reach < ARCH ? WHEEL + Math.sqrt(ARCH * ARCH - reach * reach) : 0;
      return Math.max(along(under, ahead), arched);
    };
    const archStations = [-axle, axle].flatMap((middle) =>
      Array.from({ length: 11 }, (_, i) => middle - ARCH * Math.cos((i * Math.PI) / 10)),
    );
    const stations = [...deck, ...plan, ...under]
      .map(([ahead]) => ahead)
      .concat(archStations, [LAMP_WRAP - half, half - LAMP_WRAP])
      .toSorted((a, b) => a - b)
      .filter((ahead, i, all) => !i || ahead - all[i - 1] > 0.005);
    const sections = stations.map((ahead) => {
      const [low, high, wide] = [lift(ahead), along(deck, ahead), along(plan, ahead)];
      const height = (share) => lerp(low, high, share);
      return {
        ahead,
        ring: closedRing([
          [0, low],
          [wide - 0.12, low],
          [wide - 0.02, height(0.14)],
          [wide, height(0.52)],
          [wide - 0.012, height(0.82)],
          [wide - 0.06, height(0.95)],
          [wide * 0.55, high + 0.015],
          [0, high + 0.035],
        ]),
      };
    });
    const around = sections[0].ring.length;
    const paintOf = (i, k) => {
      const strip = Math.min(k, around - 1 - k);
      const middle = (stations[i] + stations[i + 1]) / 2;
      if (strip < 2) return TRIM;
      if (strip === 3 && half - Math.abs(middle) < LAMP_WRAP)
        return middle > 0 ? HEADLAMP : TAIL_LAMP;
      return paint;
    };
    return [
      ...loft(sections, paintOf),
      cap(sections[0], -1, paint),
      cap(sections.at(-1), 1, paint),
    ];
  }

  /** Curve the glasshouse over the waist, leaning in towards a painted roof and pillars. */
  function cabinParts({ waist, cabin, roof: [rear, front], pillar, blankBehind }, paint) {
    const stations = [...cabin.map(([ahead]) => ahead), pillar - 0.05, pillar + 0.05].toSorted(
      (a, b) => a - b,
    );
    const sections = stations.map((ahead) => {
      const top = along(cabin, ahead);
      const rise = Math.max(0, top - waist);
      const lean = Math.min(1, rise / 0.45);
      return {
        ahead,
        ring: closedRing([
          [0, waist - 0.08],
          [0.81, waist - 0.06],
          [0.8, waist + 0.02],
          [0.8 - 0.14 * lean, waist + rise * 0.86],
          [0.8 - 0.21 * lean, waist + rise * 0.97],
          [0.36, top + 0.02 * lean],
          [0, top + 0.035 * lean],
        ]),
      };
    });
    const around = sections[0].ring.length;
    const paintOf = (i, k) => {
      const middle = (stations[i] + stations[i + 1]) / 2;
      const strip = Math.min(k, around - 1 - k);
      const isPillar = Math.abs(middle - pillar) < 0.05;
      if (middle < blankBehind) return paint;
      if (strip === 1) return TRIM;
      if (strip === 2 && middle < rear) return paint;
      if (strip === 2) return isPillar ? TRIM : GLASS;
      if (strip === 3) return paint;
      return strip > 3 && (middle < rear || middle > front) ? GLASS : paint;
    };
    return loft(sections, paintOf);
  }

  /** Stand a tyre and its alloy wheel at one corner of a hatchback, under a dark lined arch. */
  function alloyWheelParts(side, ahead) {
    const [rim, face] = [0.212, 0.862];
    const place = (geometry, x, color) => ({
      geometry: geometry.translate(side * x, WHEEL - 0.004, ahead),
      color,
    });
    const profile = [
      [rim, -0.1],
      [0.29, -0.1],
      [0.312, -0.075],
      [0.316, 0],
      [0.312, 0.075],
      [0.29, 0.1],
      [rim, 0.094],
    ].map(([radius, across]) => new THREE.Vector2(radius, across));
    const spokes = Array.from({ length: 10 }, (_, i) =>
      place(
        new THREE.CylinderGeometry(0.019, 0.012, 0.18, 4)
          .scale(0.8, 1, 1)
          .translate(0, 0.118, 0)
          .rotateX(Math.floor(i / 2) * 0.4 * Math.PI + (i % 2 ? 0.16 : -0.16)),
        face - 0.012,
        HUB,
      ),
    );
    const disc = (radius, width, sides) =>
      new THREE.CylinderGeometry(radius, radius, width, sides).rotateZ(Math.PI / 2);
    const liner = new THREE.CylinderGeometry(
      0.375,
      0.375,
      0.32,
      22,
      1,
      true,
      -0.45,
      Math.PI + 0.9,
    ).scale(1, 1, -1);
    const { array: outward } = liner.attributes.normal;
    outward.forEach((value, i) => (outward[i] = -value));
    return [
      place(new THREE.LatheGeometry(profile, 30).rotateZ(-Math.PI / 2), 0.77, TYRE),
      place(disc(rim, 0.12, 24), 0.75, TRIM),
      place(disc(0.13, 0.02, 20), 0.82, 0x6d7276),
      place(new THREE.TorusGeometry(rim - 0.006, 0.012, 6, 30).rotateY(Math.PI / 2), face, HUB),
      ...spokes,
      place(disc(0.042, 0.03, 12), face - 0.006, HUB),
      place(liner.rotateZ(Math.PI / 2), 0.68, TRIM),
    ];
  }

  /** Stand a round-shouldered tyre and its wheel at one corner, under a dark lined arch. */
  function wheelParts(side, ahead) {
    const place = (geometry, x, color) => ({
      geometry: geometry.translate(side * x, WHEEL, ahead),
      color,
    });
    const disc = (radius, width, sides) =>
      new THREE.CylinderGeometry(radius, radius, width, sides).rotateZ(Math.PI / 2);
    const tyre = new THREE.TorusGeometry(WHEEL - 0.085, 0.085, 8, 20).rotateY(Math.PI / 2);
    const lip = new THREE.TorusGeometry(ARCH, 0.014, 5, 16, Math.PI).rotateY(Math.PI / 2);
    const liner = new THREE.CylinderGeometry(ARCH, ARCH, 0.4, 16, 1, false, 0, Math.PI);
    const spokes = Array.from({ length: 10 }, (_, i) =>
      place(
        new THREE.BoxGeometry(0.02, 0.17, 0.024)
          .translate(0, 0.09, 0)
          .rotateX((Math.floor(i / 2) * 2 * Math.PI) / 5 + (i % 2 ? 0.17 : -0.17)),
        0.875,
        HUB,
      ),
    );
    return [
      place(tyre, 0.8, TYRE),
      place(disc(0.19, 0.14, 18), 0.79, TRIM),
      place(new THREE.TorusGeometry(0.175, 0.018, 4, 20).rotateY(Math.PI / 2), 0.865, HUB),
      ...spokes,
      place(disc(0.05, 0.05, 8), 0.87, HUB),
      place(lip, HALF_WIDTH - 0.012, TRIM),
      place(liner.rotateZ(Math.PI / 2), 0.5, TRIM),
    ];
  }

  /** Fit the fronts of the lamps, grilles, number plates, wipers, mirrors, handles and door shuts. */
  function fittingParts({ length, waist, cabin, pillar }, paint) {
    const half = length / 2;
    const [foot, screen] = [cabin[0][0], cabin.at(-1)[0]];
    const box = (size, position, color) => ({ geometry: boxAt(...size, ...position), color });
    const mirror = (side) => ({
      geometry: new THREE.SphereGeometry(0.5, 12, 8)
        .scale(0.2, 0.14, 0.15)
        .translate(side * 0.97, waist + 0.08, screen - 0.24),
      color: paint,
    });
    const [nose, tail] = [waist - 0.28, waist - 0.14];
    const [lampFront, lampBack] = [lerp(0.29, nose, 0.67), lerp(0.34, tail, 0.67)];
    return [
      box([0.74, 0.07, 0.02], [0, lampFront, half], TRIM),
      box([0.12, 0.05, 0.03], [0, lampFront, half + 0.002], HUB),
      box([0.9, 0.09, 0.02], [0, 0.35, half], TRIM),
      box([0.52, 0.11, 0.02], [0, 0.445, half + 0.012], PLATES.front),
      box([0.52, 0.11, 0.02], [0, lampBack - 0.02, -half - 0.01], PLATES.rear),
      box([1.2, 0.1, 0.03], [0, 0.4, -half], TRIM),
      box([0.5, 0.025, 0.03], [0, waist + 0.04, foot - 0.01], TRIM),
      ...[-0.3, 0.25].map((x) => box([0.5, 0.015, 0.025], [x, waist + 0.045, screen - 0.02], TRIM)),
      ...[-1, 1].flatMap((side) => [
        box([0.2, 0.1, 0.014], [side * 0.5, lampFront, half], HEADLAMP),
        box([0.05, 0.08, 0.018], [side * 0.41, lampFront, half], INDICATOR),
        box([0.24, 0.13, 0.014], [side * 0.56, lampBack, -half], TAIL_LAMP),
        box([0.05, 0.12, 0.018], [side * 0.42, lampBack, -half], INDICATOR),
        mirror(side),
        box([0.16, 0.035, 0.06], [side * 0.88, waist + 0.02, screen - 0.22], TRIM),
        ...[pillar + 0.12, pillar - 0.58].map((ahead) =>
          box([0.024, 0.026, 0.15], [side * 0.882, waist - 0.14, ahead], paint),
        ),
        ...[screen - 0.22, pillar].map((ahead) =>
          box([0.006, waist - 0.42, 0.008], [side * 0.886, (waist + 0.24) / 2, ahead], TRIM),
        ),
      ]),
    ];
  }

  /** Put parts at each wheel, given its side of the car and how far ahead it is. */
  const atWheels = (axle, partsAt) =>
    [-1, 1].flatMap((side) => [-axle, axle].flatMap((ahead) => partsAt(side, ahead)));

  /** List the parts of a car with a swept body. */
  function sweptParts(shape, paint) {
    const axle = shape.length * 0.31;
    return [
      ...bodyParts(shape, axle, paint),
      ...cabinParts(shape, paint),
      ...fittingParts(shape, paint),
      ...atWheels(axle, wheelParts),
    ];
  }

  /** List the parts of a hatchback. */
  const hatchbackParts = (paint) => [
    ...WeirPool.hatchbackShell.listParts(paint),
    ...atWheels(WeirPool.hatchbackShell.AXLE, alloyWheelParts),
  ];

  /**
   * Build a parked car.
   * @param {object} car
   * @param {number[]} car.position World position of the ground under its middle, as [x, y, z].
   * @param {number} car.angle Rotation about Y that turns +Z to the way it faces.
   * @param {number} car.paint Its colour.
   * @param {"hatchback" | "saloon" | "estate" | "van"} [car.kind] Its shape.
   * @param {number} [car.pitch] Radians that its nose dips, for one standing on a slope.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  function parts({ position, angle, paint, kind = "hatchback", pitch = 0 }) {
    const listed = kind === "hatchback" ? hatchbackParts(paint) : sweptParts(KINDS[kind], paint);
    return listed.map(({ geometry, color }) => ({
      geometry: geometry
        .rotateX(pitch)
        .rotateY(angle)
        .translate(...position),
      color,
    }));
  }

  /**
   * Build parked cars with glossy paint, glass and lamps, and matt tyres and trim.
   * @param {object[]} cars Each as parts takes it.
   * @returns {THREE.Mesh[]} A mesh of all that is glossy and one of all that is not.
   */
  function build(cars) {
    const all = cars.flatMap(parts);
    return [
      { members: all.filter(({ color }) => !MATT.has(color)), roughness: 0.22, metalness: 0.15 },
      { members: all.filter(({ color }) => MATT.has(color)), roughness: 0.85, metalness: 0 },
    ].map(({ members, ...finish }) => {
      const mesh = new THREE.Mesh(
        mergeParts(members),
        new THREE.MeshStandardMaterial({ vertexColors: true, ...finish }),
      );
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
  }

  return { parts, build };
})();
