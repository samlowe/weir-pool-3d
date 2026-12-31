/*
 * Shapes that moored boats are built from: hulls lofted from their sheer and plan, cabins and canopies lofted from their outlines, and
 * windows, panels and lettering laid on their curved sides. A boat is about the middle of its waterline, with its bow along +Z, in
 * metres. Every part is a geometry with its colour, and whether it is glossy.
 */
WeirPool.boatShapes = (() => {
  const { lerp, clamp, mergeParts } = WeirPool.util;
  const SIDES = [-1, 1];
  const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  /** Scale a vector to a length of one, leaving one of no length as it is. */
  function unit(vector) {
    const size = Math.hypot(...vector);
    return size > 1e-9 ? vector.map((part) => part / size) : vector;
  }

  /** Read [place, ...values] rows, in order of place, as straight lines between them. */
  function readRows(rows, place) {
    let i = 1;
    while (i < rows.length - 1 && place > rows[i][0]) i++;
    const [low, high] = [rows[i - 1], rows[i]];
    const share = clamp((place - low[0]) / (high[0] - low[0]), 0, 1);
    return low.slice(1).map((value, k) => lerp(value, high[k + 1], share));
  }

  /**
   * Skin a grid of points, smooth where it bends gently and creased where it bends sharply.
   * @param {number[][][]} rows Rows of [x, y, z] points, all of one length.
   * @param {number} color Its colour.
   * @param {object} [options] How to skin it.
   * @param {(point: number[]) => number[]} [options.outward] Gives roughly which way it faces at a point; upwards by default.
   * @param {number} [options.crease] Cosine of the sharpest bend that is still smooth.
   * @param {boolean} [options.isGlossy] Whether it shines as glass and varnish do.
   * @returns {{geometry: THREE.BufferGeometry, color: number, isGlossy: boolean}} The part.
   */
  function surface(
    rows,
    color,
    { outward = () => [0, 1, 0], crease = 0.75, isGlossy = false } = {},
  ) {
    const [down, across] = [rows.length - 1, rows[0].length - 1];
    const faces = rows
      .slice(1)
      .map((row, i) =>
        row
          .slice(1)
          .map((point, j) => cross(minus(point, rows[i][j]), minus(rows[i][j + 1], row[j]))),
      );
    let facing = 0;
    faces.forEach((line, i) =>
      line.forEach((normal, j) => {
        facing += dot(
          normal,
          outward(rows[i][j].map((part, k) => (part + rows[i + 1][j + 1][k]) / 2)),
        );
      }),
    );
    const turn = facing < 0 ? -1 : 1;
    const units = faces.map((line) => line.map(unit));
    const normalAt = (face, i, j) => {
      const sum = [0, 0, 0];
      for (let di = i - 1; di <= i; di++)
        for (let dj = j - 1; dj <= j; dj++) {
          const other = units[di]?.[dj];
          if (!other || dot(other, face) < crease) continue;
          for (let k = 0; k < 3; k++) sum[k] += faces[di][dj][k] * turn;
        }
      return unit(sum);
    };
    const [positions, normals] = [[], []];
    for (let i = 0; i < down; i++)
      for (let j = 0; j < across; j++) {
        const corners = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ];
        const shaded = corners.map(([a, b]) => normalAt(units[i][j], a, b));
        const points = corners.map(([a, b]) => rows[a][b]);
        for (const face of [
          [0, 1, 2],
          [0, 2, 3],
        ]) {
          const [a, b, c] = face.map((k) => points[k]);
          if (Math.hypot(...cross(minus(b, a), minus(c, a))) < 1e-8) continue;
          for (const k of turn < 0 ? [face[0], face[2], face[1]] : face) {
            positions.push(...points[k]);
            normals.push(...shaded[k]);
          }
        }
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    return { geometry, color, isGlossy };
  }

  /** Face away from the middle of the boat. */
  const sideways = ([x]) => [Math.sign(x), 0, 0];

  /**
   * Shape a hull with a flat stern.
   * @param {object} shape Its shape.
   * @param {number} shape.length Its length.
   * @param {number} shape.half Half its beam.
   * @param {(share: number, up: number) => number} shape.plan Its half width as a share of the widest, at a share of the length from the
   *   stern and of the height from the water to the sheer.
   * @param {(share: number) => number} shape.sheer Height of its side at a share of the length.
   * @param {number} [shape.rake] Metres that the bow leans out over the water.
   * @param {number} [shape.count] How many lengths it is made of.
   * @returns {object} sheer(); halfAt() and zAt(), its half width and place at a share of the length and a height; xAt(), its half width
   *   by place and height; band(), a strip round both sides between two lines, each given as metres out and its height at a share of
   *   the length; deck(), a floor across it; transom(), its stern; and bottom(), its underside.
   */
  function createHull({ length, half, plan, sheer, rake = 0, count = 22 }) {
    const lean = (share, y) => rake * (1 - clamp(y / sheer(share), -0.6, 1)) * share ** 3;
    const halfAt = (share, y) => half * Math.max(0, plan(share, clamp(y / sheer(share), -0.6, 1)));
    const zAt = (share, y) => -length / 2 + share * length - lean(share, y);
    const shareAt = (z, y) => {
      let share = clamp(z / length + 0.5, 0, 1);
      for (let i = 0; i < 4; i++) share = clamp((z + lean(share, y)) / length + 0.5, 0, 1);
      return share;
    };
    const xAt = (z, y) => halfAt(shareAt(z, y), y);
    /** List shares of the length, closer together towards the ends, where hulls curve most. */
    const sharesBetween = (from, to) =>
      Array.from({ length: count + 1 }, (_, i) => {
        const even = i / count;
        const eased = (1 - Math.cos(even * Math.PI)) / 2;
        return lerp(from, to, lerp(even, eased, 0.75));
      });
    const band = (
      [lowOut, lowAt],
      [highOut, highAt],
      color,
      { from = 0, to = 1, rows = 1, isGlossy, isInside = false } = {},
    ) =>
      SIDES.map((side) =>
        surface(
          sharesBetween(from, to).map((share) =>
            Array.from({ length: rows + 1 }, (_, i) => {
              const up = i / rows;
              const y = lerp(lowAt(share), highAt(share), up);
              const reach = halfAt(share, y);
              const out = lerp(lowOut, highOut, up);
              return [
                side * Math.max(0, reach + (reach > 0 ? out : 0)),
                y,
                zAt(share, y) + (share > 0.9 ? Math.max(0, out) : 0),
              ];
            }),
          ),
          color,
          {
            isGlossy,
            crease: 0.3,
            outward: ([x], sign = Math.sign(x) * (isInside ? -1 : 1)) => [
              lowOut === highOut ? sign : 0.3 * sign,
              highOut < lowOut ? 1 : 0,
              0,
            ],
          },
        ),
      );
    const deck = (
      heightAt,
      color,
      { from = 0, to = 1, across = [-1, 1], crown = 0, inset = 0, isGlossy } = {},
    ) =>
      surface(
        sharesBetween(from, to).map((share) =>
          Array.from({ length: 5 }, (_, i) => {
            const place = lerp(across[0], across[1], i / 4);
            const y = heightAt(share);
            const reach = Math.max(0, halfAt(share, y) - inset);
            return [place * reach, y + crown * (1 - place ** 2), zAt(share, y)];
          }),
        ),
        color,
        { isGlossy },
      );
    const transom = (low, high, color, options) =>
      surface(
        [low, high]
          .map((y) => [-halfAt(0, y), y, zAt(0, y)])
          .map(([x, y, z]) => [
            [x, y, z],
            [-x, y, z],
          ]),
        color,
        { ...options, outward: () => [0, 0, -1] },
      );
    /** Close its bottom from a line at a height down to a keel some metres deeper, for boats seen out of the water. */
    const bottom = (y, depth, color) => {
      const rows = sharesBetween(0, 1).map((share) => {
        const reach = halfAt(share, y);
        const keel = y - depth * Math.min(1, (reach / half) * 1.6);
        const z = zAt(share, y);
        return [
          [-reach, y, z],
          [0, keel, z],
          [reach, y, z],
        ];
      });
      const [left, keel, right] = rows[0];
      return [
        surface(rows, color, { outward: () => [0, -1, 0] }),
        surface(
          [
            [left, right],
            [keel, keel],
          ],
          color,
          { outward: () => [0, 0, -1] },
        ),
      ];
    };
    return { length, sheer, halfAt, zAt, xAt, shareAt, band, deck, transom, bottom };
  }

  /** List the points round half a rounded section, from its foot to the middle of its roof, as shares of its half width and height. */
  const roundSection = (squareness, lean, count = 7) =>
    Array.from({ length: count + 1 }, (_, i) => {
      const angle = (i / count) * (Math.PI / 2);
      const up = Math.sin(angle) ** (2 / squareness);
      return [i === count ? 0 : Math.cos(angle) ** (2 / squareness) * (1 - lean * up), up];
    });

  /**
   * Shape a cabin, canopy or cover over sections across the boat.
   * @param {number[][]} stations Rows of [z, foot, top, half width], from the stern forwards.
   * @param {number[][]} section Points round half of each section, as from roundSection.
   * @returns {object} xAt(), its half width at a place and height; topAt(), its height; skin(), all of it with closed ends; and patch(),
   *   a piece laid on it.
   */
  function createShell(stations, section) {
    const last = section.length - 1;
    /** Find a point by its place along and its share of the way from the middle of the roof to the foot, negative to one side. */
    const pointAt = (z, round) => {
      const [foot, top, half] = readRows(stations, z);
      const place = (1 - Math.abs(round)) * last;
      const i = Math.min(last - 1, Math.floor(place));
      const [x, y] = section[i].map((value, k) => lerp(value, section[i + 1][k], place - i));
      return [Math.sign(round) * x * half, lerp(foot, top, y), z];
    };
    const xAt = (z, y) => {
      const [foot, top, half] = readRows(stations, z);
      const up = clamp((y - foot) / Math.max(1e-6, top - foot), 0, 1);
      let i = 1;
      while (i < last && section[i][1] < up) i++;
      const [low, high] = [section[i - 1], section[i]];
      const share = high[1] > low[1] ? clamp((up - low[1]) / (high[1] - low[1]), 0, 1) : 1;
      return half * lerp(low[0], high[0], share);
    };
    const rounds = Array.from({ length: last * 2 + 1 }, (_, i) => i / last - 1);
    const middleAt = (z) => {
      const [foot, top] = readRows(stations, z);
      return lerp(foot, top, 0.3);
    };
    const skin = (color, { isGlossy, crease = 0.7, isOpen = false } = {}) => {
      const rows = stations.map(([z]) => rounds.map((round) => pointAt(z, round)));
      const outward = ([x, y, z]) => [x, y - middleAt(z), 0];
      const ends = [0, rows.length - 1].map((end) => {
        const arch = rows[end];
        const foot = arch[0][1];
        return surface([arch.map(([x, , z]) => [x, foot, z]), arch], color, {
          isGlossy,
          outward: () => [0, 0, end ? 1 : -1],
        });
      });
      return [surface(rows, color, { isGlossy, crease, outward }), ...(isOpen ? [] : ends)];
    };
    /** Lay a piece on it between two places along and two shares round, standing out from it, with its corners cut round. */
    const patch = ([from, to], [near, far], color, { out = 0.015, corner = 0, isGlossy } = {}) => {
      const [columns, down] = [6, 5];
      const pointOut = (z, round) => {
        const step = 0.01;
        const along = minus(pointAt(z + step, round), pointAt(z - step, round));
        const about = minus(pointAt(z, round + step), pointAt(z, round - step));
        const normal = unit(cross(along, about));
        const sign = dot(normal, [Math.sign(round) * 0.2, 1, 0.2]) < 0 ? -1 : 1;
        return pointAt(z, round).map((part, k) => part + normal[k] * out * sign);
      };
      const rows = Array.from({ length: down + 1 }, (_, i) => {
        const up = i / down;
        const nearness = Math.max(0, 1 - Math.min(up, 1 - up) * 4);
        const cut = corner * (1 - Math.sqrt(1 - nearness ** 2));
        return Array.from({ length: columns + 1 }, (_unused, j) =>
          pointOut(lerp(from, to, up), lerp(near, far, lerp(cut, 1 - cut, j / columns))),
        );
      });
      return surface(rows, color, { isGlossy, outward: ([x]) => [x * 0.2, 1, 0.3] });
    };
    return { xAt, topAt: (z) => readRows(stations, z)[1], pointAt, skin, patch };
  }

  /**
   * Lay a flat shape with round or leaning ends on the sides of a hull or cabin, following their curve.
   * @param {(z: number, y: number) => number} xAt Half the width of what it is laid on.
   * @param {object} shape Its shape: where it starts and ends (from, to), its foot and head (low, high), the radius of its corners (round),
   *   metres that each end leans forward by its head (leanFrom, leanTo), how far it stands out (out), and which sides it is on (sides).
   * @param {number} color Its colour.
   * @param {boolean} [isGlossy] Whether it shines.
   * @returns {object[]} A part for each side.
   */
  function onSides(
    xAt,
    { from, to, low, high, round = 0, leanFrom = 0, leanTo = 0, out = 0.015, sides = SIDES },
    color,
    isGlossy = false,
  ) {
    const radius = Math.min(round, (high - low) / 2, (to - from) / 2);
    const bend = radius ? [0, 0.12, 0.45, 1].map((share) => share * radius) : [0];
    const spans = Math.max(1, Math.round((to - from - 2 * radius) / 0.9));
    const places = [
      ...bend.map((step) => from + step),
      ...Array.from(
        { length: spans - 1 },
        (_, i) => from + radius + ((i + 1) * (to - from - 2 * radius)) / spans,
      ),
      ...bend.toReversed().map((step) => to - step),
    ];
    const levels = high - low > 0.25 ? 3 : 1;
    return sides.map((side) =>
      surface(
        places.map((z) => {
          const past = Math.max(0, radius - Math.min(z - from, to - z));
          const cut = radius - Math.sqrt(Math.max(0, radius ** 2 - past ** 2));
          return Array.from({ length: levels + 1 }, (_, i) => {
            const y = lerp(low + cut, high - cut, i / levels);
            const lean = lerp(leanFrom, leanTo, (z - from) / (to - from));
            const leaning = z + (lean * (y - low)) / (high - low);
            return [side * (xAt(leaning, y) + out), y, leaning];
          });
        }),
        color,
        { isGlossy, outward: sideways },
      ),
    );
  }

  /** The strokes of each letter, as lines of points on a grid four wide and six high. */
  const LETTERS = {
    A: ["00 26 40", "12 32"],
    B: ["00 06 36 45 33 03", "33 42 41 30 00"],
    C: ["45 36 16 05 01 10 30 41"],
    D: ["00 06 26 44 42 20 00"],
    E: ["46 06 00 40", "03 33"],
    F: ["46 06 00", "03 33"],
    G: ["45 36 16 05 01 10 30 41 43 23"],
    H: ["00 06", "40 46", "03 43"],
    I: ["20 26"],
    J: ["46 41 30 10 01"],
    K: ["00 06", "46 03 40"],
    L: ["06 00 40"],
    M: ["00 06 23 46 40"],
    N: ["00 06 40 46"],
    O: ["10 01 05 16 36 45 41 30 10"],
    P: ["00 06 36 45 44 33 03"],
    R: ["00 06 36 45 44 33 03", "23 40"],
    S: ["45 36 16 05 04 13 33 42 41 30 10 01"],
    T: ["20 26", "06 46"],
    U: ["06 01 10 30 41 46"],
    V: ["06 20 46"],
    W: ["06 10 23 30 46"],
    Y: ["06 23 46", "23 20"],
  };

  /**
   * Letter a name on both sides, to be read from outside.
   * @param {(z: number, y: number) => number} xAt Half the width of what it is laid on.
   * @param {string} text The name, in capitals.
   * @param {{middle: number, foot: number, size: number, out: number}} place Its middle along the boat, foot, height and distance out.
   * @param {number} color Its colour.
   * @returns {object[]} The strokes.
   */
  function lettering(xAt, text, { middle, foot, size, out = 0.03 }, color) {
    const [grid, stroke] = [size / 6, size * 0.075];
    const widths = [...text].map((letter) => (letter === "I" ? 2.4 : 5.6));
    const total = widths.reduce((sum, width) => sum + width, 0);
    return SIDES.flatMap((side) =>
      [...text].flatMap((letter, i) => {
        const before = widths.slice(0, i).reduce((sum, width) => sum + width, 0);
        const start = (before + widths[i] / 2 - 2 - total / 2) * grid;
        return (LETTERS[letter] ?? []).flatMap((line) => {
          const points = line
            .split(" ")
            .map(([across, up]) => [start + across * grid, foot + up * grid]);
          return points.slice(1).map(([s1, y1], k) => {
            const [s0, y0] = points[k];
            const span = Math.hypot(s1 - s0, y1 - y0);
            const [ds, dy] = [(-(y1 - y0) / span) * stroke, ((s1 - s0) / span) * stroke];
            const place = (s, y) => {
              const z = middle - side * s;
              return [side * (xAt(z, y) + out), y, z];
            };
            return surface(
              [
                [place(s0 + ds, y0 + dy), place(s1 + ds, y1 + dy)],
                [place(s0 - ds, y0 - dy), place(s1 - ds, y1 - dy)],
              ],
              color,
              { outward: sideways },
            );
          });
        });
      }),
    );
  }

  const matt = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.62,
    side: THREE.DoubleSide,
  });
  const glossy = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.12,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });

  /** Merge a boat's parts by their finish, as pairs of a geometry and its material. */
  const mergeByFinish = (parts) =>
    [
      [parts.filter(({ isGlossy }) => !isGlossy), matt],
      [parts.filter(({ isGlossy }) => isGlossy), glossy],
    ]
      .filter(([list]) => list.length)
      .map(([list, material]) => ({ geometry: mergeParts(list), material }));

  return {
    SIDES,
    readRows,
    surface,
    createHull,
    roundSection,
    createShell,
    onSides,
    lettering,
    mergeByFinish,
  };
})();
