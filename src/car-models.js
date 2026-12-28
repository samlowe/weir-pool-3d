/* Parked cars that can be stood anywhere: a rounded body swept over open wheel arches, a curved glasshouse, round tyres and lamps. */
WeirPool.carModels = (() => {
  const { boxAt, lerp } = WeirPool.util;
  const GLASS = 0x34464f;
  const TYRE = 0x16181a;
  const HUB = 0xb4b9bc;
  const TRIM = 0x23262a;
  const HEADLAMP = 0xeef0e8;
  const TAIL_LAMP = 0x9d211d;
  const PLATES = { front: 0xf1f1ea, rear: 0xe9c531 };
  const HALF_WIDTH = 0.89;
  const WHEEL = 0.32;
  const ARCH = 0.39;
  const SILL = 0.27;
  /**
   * Sizes in metres, ahead of the car's middle: its length and waist height, the side view of its glasshouse as [ahead, height]
   * from the foot of the back window to the foot of the windscreen, where the painted roof starts and ends, and its middle pillar.
   */
  const KINDS = {
    hatchback: {
      length: 4,
      waist: 0.93,
      cabin: [
        [-1.86, 0.93],
        [-1.77, 1.2],
        [-1.55, 1.4],
        [-1.1, 1.5],
        [-0.4, 1.53],
        [0.15, 1.47],
        [0.55, 1.29],
        [1.05, 0.91],
      ],
      roof: [-1.55, 0.15],
      pillar: -0.45,
    },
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
      [-half, 0.68],
      [-half + 0.07, 0.83],
      [-half + 0.2, waist - 0.04],
      [foot, waist],
      [screen, waist - 0.01],
      [half - 0.55, waist - 0.13],
      [half - 0.18, 0.74],
      [half, 0.58],
    ];
    const plan = [
      [-half, 0.66],
      [-half + 0.1, 0.8],
      [-half + 0.4, HALF_WIDTH - 0.02],
      [-axle, HALF_WIDTH],
      [axle, HALF_WIDTH],
      [half - 0.45, HALF_WIDTH - 0.05],
      [half - 0.15, 0.76],
      [half, 0.6],
    ];
    const under = [
      [-half, 0.46],
      [-half + 0.2, SILL + 0.05],
      [-half + 0.4, SILL],
      [half - 0.4, SILL],
      [half - 0.15, SILL + 0.05],
      [half, 0.4],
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
      .concat(archStations)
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
          [wide, height(0.5)],
          [wide - 0.025, height(0.8)],
          [wide - 0.09, height(0.95)],
          [wide * 0.55, high + 0.015],
          [0, high + 0.035],
        ]),
      };
    });
    const around = sections[0].ring.length;
    return [
      ...loft(sections, (_, k) => (k === 0 || k === around - 1 ? TRIM : paint)),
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
      if (strip === 2) return isPillar ? TRIM : GLASS;
      if (strip === 3) return paint;
      return strip > 3 && (middle < rear || middle > front) ? GLASS : paint;
    };
    return loft(sections, paintOf);
  }

  /** Stand a round-shouldered tyre, its wheel and the dark lip of the arch over it at one corner. */
  function wheelParts(side, ahead) {
    const place = (geometry, x, color) => ({
      geometry: geometry.translate(side * x, WHEEL, ahead),
      color,
    });
    const disc = (radius, width, sides) =>
      new THREE.CylinderGeometry(radius, radius, width, sides).rotateZ(Math.PI / 2);
    const tyre = new THREE.TorusGeometry(WHEEL - 0.085, 0.085, 8, 20).rotateY(Math.PI / 2);
    const lip = new THREE.TorusGeometry(ARCH, 0.028, 5, 16, Math.PI).rotateY(Math.PI / 2);
    const spokes = Array.from({ length: 5 }, (_, i) =>
      place(
        new THREE.BoxGeometry(0.02, 0.17, 0.045)
          .translate(0, 0.085, 0)
          .rotateX((i * 2 * Math.PI) / 5),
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
      place(lip, HALF_WIDTH - 0.015, TRIM),
    ];
  }

  /** Fit the lamps, grille, number plates, mirrors, handles and door shuts. */
  function fittingParts({ length, waist, cabin, pillar }) {
    const half = length / 2;
    const screen = cabin.at(-1)[0];
    const box = (size, position, color) => ({ geometry: boxAt(...size, ...position), color });
    const dome = ([wide, high, deep], position, color) => ({
      geometry: new THREE.SphereGeometry(0.5, 12, 8).scale(wide, high, deep).translate(...position),
      color,
    });
    return [
      box([0.62, 0.09, 0.03], [0, 0.52, half + 0.005], TRIM),
      box([0.52, 0.11, 0.02], [0, 0.41, half + 0.015], PLATES.front),
      box([0.52, 0.11, 0.02], [0, 0.6, -half - 0.01], PLATES.rear),
      box([1.1, 0.12, 0.06], [0, 0.44, -half + 0.02], TRIM),
      ...[-1, 1].flatMap((side) => [
        dome([0.3, 0.11, 0.16], [side * 0.46, 0.6, half - 0.05], HEADLAMP),
        dome([0.2, 0.18, 0.14], [side * 0.52, 0.74, -half + 0.05], TAIL_LAMP),
        dome([0.16, 0.13, 0.22], [side * 0.96, waist + 0.08, screen - 0.22], TRIM),
        box([0.16, 0.035, 0.06], [side * 0.88, waist + 0.02, screen - 0.2], TRIM),
        ...[pillar + 0.12, pillar - 0.58].map((ahead) =>
          box([0.02, 0.035, 0.14], [side * 0.878, waist - 0.16, ahead], TRIM),
        ),
        ...[screen - 0.22, pillar].map((ahead) =>
          box([0.008, waist - 0.47, 0.012], [side * 0.886, (waist + 0.29) / 2, ahead], TRIM),
        ),
      ]),
    ];
  }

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
    const shape = KINDS[kind];
    const axle = shape.length * 0.31;
    return [
      ...bodyParts(shape, axle, paint),
      ...cabinParts(shape, paint),
      ...fittingParts(shape),
      ...[-1, 1].flatMap((side) => [-axle, axle].flatMap((ahead) => wheelParts(side, ahead))),
    ].map(({ geometry, color }) => ({
      geometry: geometry
        .rotateX(pitch)
        .rotateY(angle)
        .translate(...position),
      color,
    }));
  }

  return { parts };
})();
