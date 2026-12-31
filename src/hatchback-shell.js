/*
 * The shell of a five-door family hatchback, shaped after side, front and rear photographs of a Volkswagen Golf of 2012 to 2019 and its
 * published size: 4.26 m long, 1.8 m wide and 1.45 m high, on a wheelbase of 2.63 m. The body and the glasshouse are each a stack of
 * rounded outlines seen from above, and the windows, lamps, grilles and shut lines are cut to shape and laid on those surfaces.
 * Lengths are in metres, with +Z ahead and the middle of the wheelbase at 0.
 */
WeirPool.hatchbackShell = (() => {
  const { boxAt, lerp } = WeirPool.util;
  const COLOR = {
    glass: 0x10171b,
    trim: 0x1b1e21,
    seam: 0x17191b,
    chrome: 0xc3c8cb,
    lens: 0x8e9aa1,
    reflector: 0xf1f5f7,
    tail: 0x4f080b,
    tailGlow: 0xb5141a,
    frontPlate: 0xf1f1ea,
    rearPlate: 0xe9c531,
    ink: 0x1a1a1a,
  };
  const AXLE = 1.315;
  const ARCH = { radius: 0.365, height: 0.316 };

  /**
   * The outlines of the body and of the glasshouse by height, each a list of [height, metres]: how far ahead its nose is and how far
   * behind its tail, and half its width; and for the corners at each end how long and how square they are.
   */
  const BODY = {
    front: [
      [0.17, 2.09],
      [0.26, 2.15],
      [0.4, 2.185],
      [0.52, 2.18],
      [0.62, 2.155],
      [0.7, 2.115],
      [0.755, 2.05],
      [0.8, 1.98],
      [0.88, 1.8],
      [1, 1.7],
    ],
    rear: [
      [0.17, -1.97],
      [0.28, -2.04],
      [0.45, -2.07],
      [0.6, -2.065],
      [0.66, -2.045],
      [0.69, -1.995],
      [0.8, -1.975],
      [0.92, -1.925],
      [1, -1.87],
    ],
    wide: [
      [0.17, 0.82],
      [0.23, 0.868],
      [0.32, 0.878],
      [0.5, 0.892],
      [0.7, 0.9],
      [0.795, 0.9],
      [0.825, 0.884],
      [0.9, 0.858],
      [0.96, 0.825],
      [1, 0.79],
    ],
    nose: { long: 0.8, square: 2.6 },
    tail: { long: 0.6, square: 3 },
  };
  const CABIN = {
    front: [
      [0.86, 1.24],
      [1, 0.98],
      [1.1, 0.78],
      [1.2, 0.57],
      [1.3, 0.34],
      [1.39, 0.08],
    ],
    rear: [
      [0.86, -1.9],
      [1, -1.835],
      [1.12, -1.745],
      [1.24, -1.64],
      [1.34, -1.54],
      [1.39, -1.46],
    ],
    wide: [
      [0.86, 0.835],
      [0.95, 0.8],
      [1.05, 0.757],
      [1.2, 0.688],
      [1.32, 0.625],
      [1.39, 0.565],
    ],
    nose: { long: 0.36, square: 2.7 },
    tail: { long: 0.32, square: 3 },
  };
  /** Height of the body's shoulder by distance ahead, and of the middle of the bonnet and of the roof. */
  const SHOULDER = [
    [-1.72, 0.97],
    [-1.24, 0.958],
    [-0.3, 0.92],
    [0.9, 0.882],
    [1.3, 0.85],
    [1.72, 0.79],
  ];
  const NOSE_TOP = 0.752;
  const TAIL_TOP = 0.985;
  const BONNET = [
    [0.7, 0.9],
    [0.9, 1],
    [1.3, 0.967],
    [1.6, 0.92],
    [1.8, 0.87],
  ];
  const ROOF = [
    [-1.3, 1.405],
    [-0.8, 1.438],
    [-0.2, 1.452],
    [0, 1.446],
  ];
  const ROOF_EDGE = 1.39;
  /** Distance ahead and behind beyond which the body is followed round its corners. */
  const CORNER = 1.72;

  /** Read a line of [at, value] points, holding its ends. */
  function read(line, at) {
    const next = line.findIndex(([place]) => place >= at);
    if (next === 0) return line[0][1];
    if (next < 0) return line.at(-1)[1];
    const [[a, low], [b, high]] = [line[next - 1], line[next]];
    return lerp(low, high, (at - a) / (b - a));
  }

  /** Find where one end's corners begin, and their shape, at a height. */
  function cornerAt(form, end, y) {
    const { long, square } = end > 0 ? form.nose : form.tail;
    return { long, square, from: read(end > 0 ? form.front : form.rear, y) - end * long };
  }

  const arc = (share, square) => (1 - Math.min(1, Math.abs(share)) ** square) ** (1 / square);

  /** Find the point on a form's side at a distance ahead and a height. */
  const onSide = (form) => (z, y) => {
    const { long, square, from } = cornerAt(form, Math.sign(z) || 1, y);
    const beyond = Math.max(0, (z - from) * (Math.sign(z) || 1)) / long;
    return [read(form.wide, y) * arc(beyond, square), y, z];
  };

  /** Find the point on a form's front (1) or back (-1) at a distance across and a height. */
  const onEnd = (form, end) => (x, y) => {
    const { long, square, from } = cornerAt(form, end, y);
    return [x, y, from + end * long * arc(x / read(form.wide, y), square)];
  };

  /** Find the point on the body at a place round it: metres ahead, then from each CORNER on, a share of the way to its middle. */
  function onBody(around, y) {
    const beyond = Math.abs(around) - CORNER;
    if (beyond <= 0) return onSide(BODY)(around, y);
    const end = Math.sign(around);
    const [widest] = onSide(BODY)(end * CORNER, y);
    return onEnd(BODY, end)(widest * Math.cos((Math.min(1, beyond) * Math.PI) / 2), y);
  }

  /** Find the place round the body, as onBody takes, that is a distance across its front (1) or back (-1). */
  function aroundAt(end, x, y) {
    const [widest] = onSide(BODY)(end * CORNER, y);
    return end * (CORNER + (Math.acos(Math.min(1, x / widest)) * 2) / Math.PI);
  }

  /** Find the point on the glasshouse at a place round it: 0 to 1 the windscreen, to 2 the side, and to 3 the back window. */
  function onCabin(around, y) {
    if (around > 1 && around < 2) {
      const [ahead, behind] = [1, -1].map((end) => cornerAt(CABIN, end, y).from);
      return [read(CABIN.wide, y), y, lerp(ahead, behind, around - 1)];
    }
    const end = around <= 1 ? 1 : -1;
    const share = end > 0 ? around : 3 - around;
    return onEnd(CABIN, end)(read(CABIN.wide, y) * Math.sin((share * Math.PI) / 2), y);
  }

  /** Give triangles smooth normals that face out of the car, and those on its middle no lean to either side. */
  function finish(points, triangles) {
    const [a, b, c, out] = Array.from({ length: 4 }, () => new THREE.Vector3());
    const index = triangles.flatMap((corners) => {
      [a, b, c].forEach((point, i) => point.set(...points[corners[i]]));
      const middle = a.clone().add(b).add(c).divideScalar(3);
      out.set(0, 0.6, THREE.MathUtils.clamp(middle.z, -1.2, 1.2)).subVectors(middle, out);
      const facing = b.sub(a).cross(c.sub(a)).dot(out);
      return facing >= 0 ? corners : corners.toReversed();
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points.flat(), 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    const { normal } = geometry.attributes;
    points.forEach(([x], i) => {
      if (Math.abs(x) > 1e-4) return;
      out.fromBufferAttribute(normal, i).setX(0).normalize();
      normal.setXYZ(i, ...out.toArray());
    });
    return geometry;
  }

  /** Give a shape on the right of the car its twin on the left. */
  function mirrored(geometry) {
    const twin = geometry.clone().scale(-1, 1, 1);
    const { array } = twin.index;
    for (let i = 0; i < array.length; i += 3) [array[i], array[i + 1]] = [array[i + 1], array[i]];
    return [geometry, twin];
  }

  /** Skin half of a form from columns of points that all have as many. */
  function skin(columns, color) {
    const count = columns[0].length;
    const triangles = columns.slice(1).flatMap((_, i) =>
      Array.from({ length: count - 1 }, (__, k) => {
        const [here, next] = [i * count + k, (i + 1) * count + k];
        return [
          [here, next, next + 1],
          [here, next + 1, here + 1],
        ];
      }).flat(),
    );
    return mirrored(finish(columns.flat(), triangles)).map((geometry) => ({ geometry, color }));
  }

  /** Close a form over from its rim to a point on its middle, bulging up on the way. */
  const domeOver = ([x, y, z], [crown, middle]) =>
    [0.04, 0.1, 0.2, 0.35, 0.5, 0.7, 0.85, 1].map((share) => [
      x * (1 - share),
      lerp(y, crown, 1 - (1 - share) ** 2.1),
      lerp(z, middle, share),
    ]);

  /** Find how high the foot of the body is, over the wheels or between them. */
  function footAt(z) {
    const reach = Math.abs(Math.abs(z) - AXLE);
    if (reach >= ARCH.radius) return 0.19;
    return Math.max(0.19, ARCH.height + Math.sqrt(ARCH.radius ** 2 - reach ** 2));
  }

  /** Find how high the shoulder of the body is at a place round it, as onBody takes. */
  function shoulderAt(around) {
    const beyond = Math.abs(around) - CORNER;
    if (beyond <= 0) return read(SHOULDER, around);
    const [from, to] = around > 0 ? [0.79, NOSE_TOP] : [0.97, TAIL_TOP];
    return lerp(from, to, Math.sin((Math.min(1, beyond) * Math.PI) / 2));
  }

  /** Skin the body from its sills up to its shoulders, and over the bonnet. */
  function bodyParts(paint) {
    const arches = [-AXLE, AXLE].flatMap((middle) =>
      Array.from({ length: 17 }, (_, i) => middle - ARCH.radius * Math.cos((i * Math.PI) / 16)),
    );
    const between = [-0.7, -0.45, -0.2, 0.05, 0.3, 0.55, 0.75];
    const corners = Array.from({ length: 16 }, (_, i) => CORNER + (i + 1) / 16);
    const places = [...arches, ...between, ...corners, ...corners.map((place) => -place)]
      .concat(-CORNER, CORNER)
      .toSorted((a, b) => a - b);
    const levels = [0.23, 0.28, 0.34, 0.41, 0.49, 0.57, 0.63, 0.67, 0.7, 0.74, 0.795, 0.825, 0.88];
    return skin(
      places.map((place) => {
        const [foot, top] = [Math.abs(place) > CORNER ? 0.19 : footAt(place), shoulderAt(place)];
        const heights = levels.map((y) => THREE.MathUtils.clamp(y, foot, top));
        const side = [foot, ...heights, top].map((y) => onBody(place, y));
        const rim = side.at(-1);
        const middle = Math.min(rim[2], 1.75);
        return [...side, ...domeOver(rim, [read(BONNET, middle), middle])];
      }),
      paint,
    );
  }

  /** Skin the glasshouse in paint, to lay its windows on, and close it with the roof. */
  function cabinParts(paint) {
    const places = Array.from({ length: 37 }, (_, i) => i / 12);
    const heights = Array.from({ length: 12 }, (_, i) => lerp(0.86, ROOF_EDGE, i / 11));
    return skin(
      places.map((place) => {
        const side = heights.map((y) => onCabin(place, y));
        const rim = side.at(-1);
        const middle = THREE.MathUtils.clamp(rim[2], -1.15, -0.25);
        return [...side, ...domeOver(rim, [read(ROOF, middle), middle])];
      }),
      paint,
    );
  }

  /** Find the way that a surface faces at a place on it. */
  function facingAt(surface, a, b) {
    const step = 0.004;
    const [here, along, up] = [
      [a, b],
      [a + step, b],
      [a, b + step],
    ].map((place) => new THREE.Vector3(...surface(...place)));
    const facing = along.sub(here).cross(up.sub(here)).normalize();
    const out = here.setY(here.y - 0.6);
    out.z -= THREE.MathUtils.clamp(out.z, -1.2, 1.2);
    return facing.dot(out) < 0 ? facing.negate() : facing;
  }

  /** Lay a flat outline on a surface, a little proud of it, bending it to fit. */
  function lay(surface, outline, color, proud = 0.006) {
    const flat = outline.map(([a, b]) => new THREE.Vector2(a, b));
    const places = outline.slice();
    const midpoints = new Map();
    const span = (i, j) => Math.hypot(...places[i].map((value, k) => value - places[j][k]));
    const halfway = (i, j) => {
      const key = i < j ? `${i},${j}` : `${j},${i}`;
      if (!midpoints.has(key))
        midpoints.set(
          key,
          places.push(places[i].map((value, k) => lerp(value, places[j][k], 0.5))) - 1,
        );
      return midpoints.get(key);
    };
    const divide = (corners) => {
      const spans = corners.map((corner, i) => span(corner, corners[(i + 1) % 3]));
      const longest = spans.indexOf(Math.max(...spans));
      if (spans[longest] < 0.09) return [corners];
      const [i, j, k] = [0, 1, 2].map((turn) => corners[(longest + turn) % 3]);
      const middle = halfway(i, j);
      return [
        [i, middle, k],
        [middle, j, k],
      ].flatMap(divide);
    };
    const triangles = THREE.ShapeUtils.triangulateShape(flat, []).flatMap(divide);
    const points = places.map(([a, b]) => {
      const [x, y, z] = surface(a, b);
      const facing = facingAt(surface, a, b).multiplyScalar(proud);
      return [
        Math.abs(a) < 1e-6 && Math.abs(x) < 1e-6 ? 0 : x + facing.x,
        y + facing.y,
        z + facing.z,
      ];
    });
    return mirrored(finish(points, triangles)).map((geometry) => ({ geometry, color }));
  }

  /** Draw a thin dark shut line on a surface through places on it. */
  function seam(surface, places, color = COLOR.seam, width = 0.009) {
    return places.slice(1).flatMap((to, i) => {
      const from = places[i];
      const [da, db] = [to[0] - from[0], to[1] - from[1]];
      const scale = width / 2 / Math.hypot(da, db);
      const [a, b] = [-db * scale, da * scale];
      const outline = [
        [from[0] - a, from[1] - b],
        [to[0] - a, to[1] - b],
        [to[0] + a, to[1] + b],
        [from[0] + a, from[1] + b],
      ];
      return lay(surface, outline, color, 0.004);
    });
  }

  /** Outline a rectangle. */
  const rect = ([a0, a1], [b0, b1]) => [
    [a0, b0],
    [a1, b0],
    [a1, b1],
    [a0, b1],
  ];

  /** Outline the right half of a round badge on the middle of the car. */
  const halfDisc = (radius, y) =>
    Array.from({ length: 11 }, (_, i) => {
      const turn = (i / 10 - 0.5) * Math.PI;
      return [Math.cos(turn) * radius, y + Math.sin(turn) * radius];
    });

  /** Glaze the sides, the windscreen and the back window, each within its black surround. */
  function windowParts() {
    const [side, ahead, behind] = [onSide(CABIN), onEnd(CABIN, 1), onEnd(CABIN, -1)];
    const surround = [
      [0.87, 0.905],
      [0.7, 1.03],
      [0.53, 1.142],
      [0.32, 1.248],
      [0.03, 1.32],
      [-0.33, 1.342],
      [-0.72, 1.333],
      [-1.04, 1.3],
      [-1.14, 1.215],
      [-1.24, 0.985],
      [-0.32, 0.937],
    ];
    const panes = [
      [
        [0.61, 0.935],
        [0.61, 1.067],
        [0.53, 1.117],
        [0.32, 1.222],
        [0.03, 1.294],
        [-0.27, 1.316],
        [-0.27, 0.957],
      ],
      [
        [-0.39, 0.963],
        [-0.39, 1.318],
        [-0.72, 1.308],
        [-0.93, 1.288],
        [-0.93, 0.99],
      ],
      [
        [-0.965, 0.992],
        [-0.965, 1.284],
        [-1.03, 1.276],
        [-1.116, 1.2],
        [-1.203, 1.005],
      ],
    ];
    const screen = [
      [0, 0.965],
      [0.7, 0.93],
      [0.655, 1.1],
      [0.595, 1.25],
      [0.54, 1.345],
      [0, 1.365],
    ];
    const rearScreen = [
      [0, 1.005],
      [0.64, 1.015],
      [0.615, 1.12],
      [0.565, 1.25],
      [0.525, 1.33],
      [0, 1.34],
    ];
    return [
      ...lay(side, surround, COLOR.trim),
      ...panes.flatMap((pane) => lay(side, pane, COLOR.glass, 0.01)),
      ...lay(ahead, screen, COLOR.glass),
      ...lay(behind, rearScreen, COLOR.glass),
      ...lay(behind, rect([0, 0.3], [1.045, 1.06]), COLOR.trim, 0.02),
    ];
  }

  /** Fit the lamps, which wrap round the corners. */
  function lampParts() {
    const front = (x, y) => [aroundAt(1, x, y), y];
    const back = (x, y) => [aroundAt(-1, x, y), y];
    const disc = (x, y, radius) =>
      Array.from({ length: 10 }, (_, i) => {
        const turn = (i / 10) * Math.PI * 2;
        return front(x + Math.cos(turn) * radius, y + Math.sin(turn) * radius);
      });
    const headlamp = [
      front(0.47, 0.628),
      front(0.47, 0.7),
      front(0.6, 0.735),
      front(0.74, 0.762),
      [1.7, 0.778],
      [1.655, 0.768],
      [1.74, 0.69],
      front(0.76, 0.638),
      front(0.62, 0.618),
    ];
    const lens = [
      front(0.49, 0.64),
      front(0.49, 0.692),
      front(0.61, 0.725),
      front(0.74, 0.75),
      [1.72, 0.764],
      [1.76, 0.698],
      front(0.75, 0.65),
      front(0.62, 0.63),
    ];
    const tailLamp = [
      back(0.37, 0.835),
      back(0.37, 0.89),
      back(0.6, 0.925),
      [-1.72, 0.935],
      [-1.62, 0.925],
      [-1.68, 0.8],
      back(0.74, 0.785),
      back(0.5, 0.79),
    ];
    const glow = [
      back(0.41, 0.85),
      back(0.41, 0.882),
      back(0.62, 0.91),
      [-1.72, 0.915],
      [-1.72, 0.872],
      back(0.62, 0.862),
    ];
    const clear = [back(0.53, 0.8), back(0.53, 0.815), back(0.72, 0.814), back(0.72, 0.799)];
    return [
      ...lay(onBody, headlamp, COLOR.trim),
      ...lay(onBody, lens, COLOR.lens, 0.013),
      ...lay(onBody, disc(0.56, 0.672, 0.032), COLOR.reflector, 0.019),
      ...lay(onBody, disc(0.69, 0.694, 0.038), COLOR.reflector, 0.019),
      ...lay(onBody, tailLamp, COLOR.tail),
      ...lay(onBody, glow, COLOR.tailGlow, 0.013),
      ...lay(onBody, clear, COLOR.lens, 0.013),
    ];
  }

  /** Letter a number plate with dark strokes on its right half and, by being mirrored, its left. */
  const plateParts = (surface, y, color) => [
    ...lay(surface, rect([0, 0.26], [y - 0.055, y + 0.055]), color, 0.014),
    ...[0.045, 0.095, 0.16, 0.21].flatMap((x) =>
      lay(surface, rect([x - 0.013, x + 0.013], [y - 0.034, y + 0.034]), COLOR.ink, 0.017),
    ),
  ];

  /** Fit the grille, bumpers, badges and number plates. */
  function endParts() {
    const [ahead, behind] = [onEnd(BODY, 1), onEnd(BODY, -1)];
    const strokes = [
      [
        [0, 0.004],
        [0.022, 0.044],
        [0.032, 0.04],
        [0.006, -0.008],
        [0, -0.008],
      ],
      [
        [0, -0.014],
        [0.008, -0.014],
        [0.019, -0.034],
        [0.037, 0.022],
        [0.046, 0.016],
        [0.024, -0.046],
        [0.014, -0.046],
        [0, -0.024],
      ],
    ];
    const badge = (surface, y) => [
      ...lay(surface, halfDisc(0.064, y), COLOR.chrome, 0.014),
      ...lay(surface, halfDisc(0.052, y), COLOR.trim, 0.018),
      ...strokes.flatMap((stroke) =>
        lay(
          surface,
          stroke.map(([x, up]) => [x, y + up]),
          COLOR.chrome,
          0.022,
        ),
      ),
    ];
    const foglamp = [
      [0.56, 0.28],
      [0.56, 0.33],
      [0.77, 0.385],
      [0.77, 0.3],
    ];
    const skirt = (end) =>
      lay(
        onBody,
        [
          [end * (CORNER + 1), 0.192],
          [end * (CORNER + 1), end > 0 ? 0.225 : 0.3],
          [end * (CORNER + 0.45), end > 0 ? 0.225 : 0.3],
          [end * CORNER, 0.225],
          [end * CORNER, 0.192],
        ],
        COLOR.trim,
      );
    return [
      ...lay(ahead, rect([0, 0.465], [0.628, 0.708]), COLOR.trim),
      ...lay(ahead, rect([0, 0.465], [0.63, 0.641]), COLOR.chrome, 0.011),
      ...lay(ahead, rect([0, 0.465], [0.672, 0.679]), COLOR.lens, 0.011),
      ...badge(ahead, 0.668),
      ...lay(ahead, rect([0, 0.52], [0.265, 0.375]), COLOR.trim),
      ...[0.3, 0.335].flatMap((y) =>
        lay(ahead, rect([0, 0.52], [y - 0.006, y + 0.006]), COLOR.lens, 0.01),
      ),
      ...lay(ahead, foglamp, COLOR.trim),
      ...plateParts(ahead, 0.47, COLOR.frontPlate),
      ...skirt(1),
      ...lay(behind, rect([0, 0.31], [0.42, 0.56]), COLOR.trim),
      ...plateParts(behind, 0.49, COLOR.rearPlate),
      ...badge(behind, 0.88),
      ...lay(behind, rect([0.52, 0.72], [0.325, 0.355]), COLOR.tail),
      ...skirt(-1),
    ];
  }

  /** Draw the gaps round the doors, the bonnet, the hatch, the bumpers and the fuel flap. */
  function seamParts() {
    const side = onSide(BODY);
    const behind = onEnd(BODY, -1);
    const sill = 0.262;
    const flap = [
      [-1.36, 0.8],
      [-1.36, 0.9],
      [-1.5, 0.9],
      [-1.5, 0.8],
      [-1.36, 0.8],
    ];
    return [
      seam(side, [
        [0.82, 0.88],
        [0.845, 0.7],
        [0.835, 0.4],
        [0.8, sill],
        [-0.72, sill],
        [-0.83, 0.38],
        [-0.93, 0.55],
        [-1.1, 0.74],
        [-1.2, 0.85],
        [-1.225, 0.95],
      ]),
      seam(side, [
        [-0.32, 0.918],
        [-0.3, 0.7],
        [-0.29, sill],
      ]),
      seam(behind, [
        [0.6, 0.775],
        [0.57, 0.7],
        [0.52, 0.675],
        [0, 0.675],
      ]),
      seam(onBody, [
        [CORNER + 1, 0.742],
        [aroundAt(1, 0.47, 0.71), 0.715],
      ]),
      seam(side, [
        [1.655, 0.75],
        [1.61, 0.66],
      ]),
      seam(side, flap),
    ].flat();
  }

  /** Fit the mirrors, handles, roof spoiler and aerial, and close in the underside. */
  function fittingParts(paint) {
    const box = (size, position, color) => ({ geometry: boxAt(...size, ...position), color });
    const pebble = (size, position, color) => ({
      geometry: new THREE.SphereGeometry(0.5, 10, 7).scale(...size).translate(...position),
      color,
    });
    const lip = [
      [-1.38, 1.385],
      [-1.46, 1.389],
      [-1.55, 1.376],
      [-1.635, 1.352],
      [-1.638, 1.337],
      [-1.56, 1.32],
      [-1.4, 1.32],
    ].map(([z, y]) => new THREE.Vector2(-z, y));
    const spoiler = new THREE.ExtrudeGeometry(new THREE.Shape(lip), {
      depth: 1.08,
      bevelEnabled: false,
    })
      .translate(0, 0, -0.54)
      .rotateY(Math.PI / 2);
    const mirrorCase = (size, position, color) => {
      const geometry = new THREE.SphereGeometry(1, 16, 12);
      const { position: points } = geometry.attributes;
      for (let i = 0; i < points.count; i++)
        points.setXYZ(
          i,
          ...[points.getX(i), points.getY(i), points.getZ(i)].map(
            (value, k) => (Math.sign(value) * Math.abs(value) ** 0.65 * size[k]) / 2,
          ),
        );
      geometry.computeVertexNormals();
      return { geometry: geometry.translate(...position), color };
    };
    return [
      { geometry: spoiler, color: paint },
      box([0.26, 0.018, 0.02], [0, 1.345, -1.632], COLOR.tail),
      pebble([0.035, 0.06, 0.13], [0, 1.445, -1.12], COLOR.trim),
      box([1.24, 0.5, 3.6], [0, 0.41, 0], COLOR.trim),
      box([1.68, 0.1, 1.86], [0, 0.23, 0], COLOR.trim),
      ...[-1, 1].flatMap((side) => [
        mirrorCase([0.21, 0.135, 0.11], [side * 0.97, 1.005, 0.65], paint),
        mirrorCase([0.18, 0.11, 0.02], [side * 0.97, 1.005, 0.594], COLOR.glass),
        box([0.16, 0.035, 0.06], [side * 0.86, 0.945, 0.67], COLOR.trim),
        ...[-0.14, -1.03].flatMap((ahead) => [
          pebble([0.03, 0.06, 0.13], [side * 0.88, 0.85, ahead], COLOR.trim),
          pebble([0.05, 0.028, 0.2], [side * 0.892, 0.858, ahead], paint),
        ]),
      ]),
    ];
  }

  /**
   * List the parts of a hatchback but for its wheels, standing with the ground at 0.
   * @param {number} paint Its colour.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  const listParts = (paint) => [
    ...bodyParts(paint),
    ...cabinParts(paint),
    ...windowParts(),
    ...lampParts(),
    ...endParts(),
    ...seamParts(),
    ...fittingParts(paint),
  ];

  return { listParts, AXLE, TRIM: COLOR.trim };
})();
