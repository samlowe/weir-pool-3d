/* What moored boats carry: rails, fenders, windows with frames and curtains, lifebuoys, vents, lamps, ropes, ensigns and motors. */
WeirPool.boatFittings = (() => {
  const { boxAt, rodBetween } = WeirPool.util;
  const { SIDES, surface, onSides, createShell, roundSection } = WeirPool.boatShapes;
  const TINT = {
    glass: 0x1b2a33,
    chrome: 0xc6cccf,
    white: 0xf0efe9,
    black: 0x1f2225,
    brass: 0xb48a3c,
    teak: 0x9a5f30,
    rope: 0xc9bb98,
    curtain: 0xd9d6cc,
    red: 0xb3202a,
    navy: 0x1c2f5c,
  };

  /** Run a smooth tube through points. */
  const tube = (points, radius, color, sides = 5) => ({
    geometry: new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point))),
      (points.length - 1) * 4,
      radius,
      sides,
    ),
    color,
  });

  /** Stand a thin rod between two points. */
  const rod = (start, end, radius, color, sides = 5) => ({
    geometry: rodBetween(start, end, radius, sides),
    color,
  });

  /** Place a box by its size and middle. */
  const box = (size, middle, color) => ({ geometry: boxAt(...size, ...middle), color });

  /** Turn an outline of [radius, height] points about an upright line. */
  const turned = (outline, [x, y, z], color, sides = 9) => ({
    geometry: new THREE.LatheGeometry(
      outline.map(([radius, height]) => new THREE.Vector2(radius, height)),
      sides,
    ).translate(x, y, z),
    color,
  });

  /** Run rails along each side through [z, height, inset] places on a hull's edge, with a post at each. */
  function sideRails(hull, places, { drops = [0], radius = 0.014, color = TINT.chrome } = {}) {
    return SIDES.flatMap((side) => {
      const at = ([z, height, inset = 0.08], drop) => {
        const y = hull.sheer(hull.shareAt(z, 1));
        return [side * Math.max(0, hull.xAt(z, y) - inset), y + height - drop, z];
      };
      return [
        ...drops.map((drop) =>
          tube(
            places.map((place) => at(place, drop)),
            radius,
            color,
          ),
        ),
        ...places.map((place) => rod(at(place, place[1]), at(place, 0), radius, color)),
      ];
    });
  }

  /** Hang fenders on a hull at places along it, on both sides or one. */
  function fenders(hull, places, color, { size = 0.1, long = 0.5, sides = SIDES } = {}) {
    return sides.flatMap((side) =>
      places.flatMap((z) => {
        const top = hull.sheer(hull.shareAt(z, 1));
        const x = side * (hull.xAt(z, top * 0.6) + size * 1.05);
        const foot = Math.max(0.05, top * 0.3);
        const outline = [
          [0, 0],
          [size * 0.7, long * 0.06],
          [size, long * 0.25],
          [size, long * 0.72],
          [size * 0.55, long * 0.92],
          [size * 0.3, long * 1.05],
          [0, long * 1.06],
        ];
        return [
          turned(outline, [x, foot, z], color, 7),
          rod(
            [x, foot + long, z],
            [side * (hull.xAt(z, top) - 0.04), top + 0.05, z],
            0.012,
            TINT.black,
            3,
          ),
        ];
      }),
    );
  }

  /**
   * Set a window in each side of a cabin or hull.
   * @param {(z: number, y: number) => number} xAt Half the width of what it is set in.
   * @param {object} shape Its shape, as for onSides.
   * @param {object} [look] Its frame's colour and width, how many panes it has, whether curtains hang in it, and how far out it starts.
   * @returns {object[]} The parts.
   */
  function sideWindow(
    xAt,
    shape,
    { frame = TINT.chrome, width = 0.035, panes = 1, hasCurtains = false, out = 0.012 } = {},
  ) {
    const { from, to, low, high, round = 0, leanFrom = 0, leanTo = 0 } = shape;
    const outer = {
      ...shape,
      from: from - width,
      to: to + width,
      low: low - width,
      high: high + width,
      round: round && round + width,
      out,
    };
    const parts = [
      ...onSides(xAt, outer, frame),
      ...onSides(xAt, { ...shape, out: out + 0.014 }, TINT.glass, true),
    ];
    const strip = (start, end, trim, color, lift) => {
      const lean = (z) => leanFrom + ((leanTo - leanFrom) * (z - from)) / (to - from);
      return onSides(
        xAt,
        {
          from: start,
          to: end,
          low: low + trim,
          high: high - trim,
          leanFrom: lean(start),
          leanTo: lean(end),
          out: out + lift,
        },
        color,
      );
    };
    for (let i = 1; i < panes; i++) {
      const z = from + ((to - from) * i) / panes;
      parts.push(...strip(z - width / 2, z + width / 2, 0, frame, 0.03));
    }
    if (hasCurtains) {
      const [drape, inset] = [(to - from) * 0.13, round * 0.35];
      for (const start of [from + inset, to - inset - drape])
        parts.push(...strip(start, start + drape, round * 0.5, TINT.curtain, 0.022));
    }
    return parts;
  }

  /** Set a round window with a bright rim in each side. */
  const porthole = (xAt, [z, y], radius, frame = TINT.brass) =>
    sideWindow(
      xAt,
      { from: z - radius, to: z + radius, low: y - radius, high: y + radius, round: radius },
      { frame, width: radius * 0.22 },
    );

  /** Hang a lifebuoy with its bands, facing across the boat or along it. */
  function lifebuoy([x, y, z], { color = 0xe2571d, isAcross = false, radius = 0.27 } = {}) {
    const ring = (arc, thick, start) =>
      new THREE.TorusGeometry(radius, thick, 6, arc > 1 ? 14 : 2, arc)
        .rotateZ(start)
        .rotateY(isAcross ? Math.PI / 2 : 0)
        .translate(x, y, z);
    return [
      { geometry: ring(Math.PI * 2, 0.07, 0), color },
      ...[0, 1, 2, 3].map((i) => ({
        geometry: ring(0.35, 0.078, i * (Math.PI / 2) + 0.6),
        color: TINT.white,
      })),
    ];
  }

  /** Stand a domed vent on a roof. */
  const mushroom = (place, color = TINT.brass) =>
    turned(
      [
        [0.05, 0],
        [0.05, 0.06],
        [0.1, 0.07],
        [0.085, 0.11],
        [0, 0.13],
      ],
      place,
      color,
      8,
    );

  /** Coil a rope flat on a deck. */
  const ropeCoil = ([x, y, z], radius = 0.2, color = TINT.rope) =>
    [1, 0.72, 0.44].map((share, i) => ({
      geometry: new THREE.TorusGeometry(radius * share, 0.024, 4, 12)
        .rotateX(Math.PI / 2)
        .translate(x, y + 0.024 + i * 0.008, z),
      color,
    }));

  /** Fix a mooring cleat to a deck. */
  const cleat = ([x, y, z], color = TINT.chrome) => [
    box([0.05, 0.07, 0.08], [x, y + 0.035, z], color),
    box([0.04, 0.03, 0.24], [x, y + 0.08, z], color),
  ];

  /** Fly a red ensign from a staff that leans aft. */
  function ensign([x, y, z], size = 1) {
    const [tall, long] = [size * 1.05, size * 0.62];
    const head = [x, y + tall, z - tall * 0.22];
    const cloth = (across, down, out = 0) => {
      const place = (s, t) => [
        head[0] + Math.sin(s * 5) * 0.05 * size + out,
        head[1] - 0.05 - t * size * 0.4 - s * s * size * 0.38,
        head[2] - s * long + t * size * 0.08,
      ];
      const steps = [0, 0.25, 0.5, 0.75, 1];
      return steps.map((s) =>
        steps
          .filter((_, i) => i % 2 === 0)
          .map((t) =>
            place(across[0] + (across[1] - across[0]) * s, down[0] + (down[1] - down[0]) * t),
          ),
      );
    };
    const facing = { outward: () => [1, 0, 0] };
    return [
      rod([x, y, z], head, 0.018 * size, TINT.teak),
      surface(cloth([0, 1], [0, 1]), TINT.red, facing),
      ...SIDES.flatMap((side) => [
        surface(cloth([0, 0.48], [0, 0.5], side * 0.008), TINT.navy, facing),
        surface(cloth([0, 0.48], [0.2, 0.3], side * 0.014), TINT.white, facing),
        surface(cloth([0.2, 0.28], [0, 0.5], side * 0.014), TINT.white, facing),
      ]),
    ];
  }

  /** Stand a varnished mast with a crosstree and a lamp, leaning aft. */
  const signalMast = ([x, y, z], tall = 0.75) => [
    {
      geometry: rodBetween([x, y, z], [x, y + tall, z - tall * 0.35], 0.055, 4, 0.03),
      color: TINT.teak,
    },
    box([0.5, 0.025, 0.04], [x, y + tall * 0.72, z - tall * 0.25], TINT.teak),
    turned(
      [
        [0.03, 0],
        [0.035, 0.09],
        [0, 0.11],
      ],
      [x, y + tall, z - tall * 0.35],
      TINT.white,
      6,
    ),
  ];

  /** Stand a chrome searchlight on a roof, pointing ahead. */
  const searchlight = ([x, y, z]) => [
    rod([x, y, z], [x, y + 0.12, z], 0.015, TINT.chrome),
    {
      geometry: new THREE.SphereGeometry(0.085, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2)
        .rotateX(-Math.PI / 2)
        .translate(x, y + 0.19, z),
      color: TINT.chrome,
      isGlossy: true,
    },
    {
      geometry: new THREE.CircleGeometry(0.08, 8).translate(x, y + 0.19, z + 0.005),
      color: 0xe8eef0,
      isGlossy: true,
    },
  ];

  /** Hang an outboard motor on a stern, by the top of its bracket. */
  function outboard([x, y, z], color, size = 1) {
    const cowl = createShell(
      [
        [-0.33, 0.12, 0.22, 0.1],
        [-0.28, 0.04, 0.36, 0.15],
        [-0.05, 0, 0.42, 0.17],
        [0.14, 0.02, 0.36, 0.15],
        [0.2, 0.08, 0.22, 0.1],
      ],
      roundSection(3, 0.1, 5),
    );
    const parts = [
      ...cowl.skin(color, { isGlossy: true }),
      ...onSides(
        cowl.xAt,
        { from: -0.24, to: 0.1, low: 0.12, high: 0.17, out: 0.008 },
        TINT.chrome,
      ),
      box([0.3, 0.06, 0.42], [0, 0, -0.06], TINT.black),
      box([0.12, 0.85, 0.2], [0, -0.42, -0.08], TINT.black),
      box([0.24, 0.22, 0.14], [0, -0.12, 0.14], TINT.black),
      rod([0, 0.08, 0.15], [0.1, 0.16, 0.55], 0.022, TINT.black),
    ];
    for (const { geometry } of parts) geometry.scale(size, size, size).translate(x, y, z);
    return parts;
  }

  /** Set out a tub of plants, by the middle of its foot, its width and length, and the colours of what grows in it. */
  function planter([x, y, z], [wide, long], greenery, tub = 0x8a6a4a) {
    const count = Math.max(4, Math.round(long / 0.075));
    return [
      box([wide, 0.24, long], [x, y + 0.12, z], tub),
      ...Array.from({ length: count }, (_, i) => {
        const [size, turn] = [0.065 + ((i * 5) % 4) * 0.014, i * 2.4];
        return {
          geometry: new THREE.IcosahedronGeometry(size, 0)
            .rotateY(turn)
            .translate(
              x + Math.sin(turn) * wide * 0.36,
              y + 0.27 + ((i * 7) % 5) * 0.035,
              z + ((i + 0.5) / count - 0.5) * long,
            ),
          color: greenery[(i * 3) % greenery.length],
        };
      }),
    ];
  }

  return {
    TINT,
    tube,
    rod,
    box,
    turned,
    sideRails,
    fenders,
    sideWindow,
    porthole,
    lifebuoy,
    mushroom,
    ropeCoil,
    cleat,
    ensign,
    signalMast,
    searchlight,
    outboard,
    planter,
  };
})();
