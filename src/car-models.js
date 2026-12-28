/* Parked cars that can be stood anywhere: a shaped body over open wheel arches, a glazed cabin with its pillars, wheels and lamps. */
WeirPool.carModels = (() => {
  const { boxAt, rodBetween } = WeirPool.util;
  const GLASS = 0x1f2a31;
  const TYRE = 0x16181a;
  const HUB = 0xb4b9bc;
  const TRIM = 0x23262a;
  const HEADLAMP = 0xeef0e8;
  const TAIL_LAMP = 0x9d211d;
  const PLATES = { front: 0xf1f1ea, rear: 0xe9c531 };
  const WIDTH = 1.78;
  const WHEEL = 0.32;
  const ARCH = 0.4;
  /** Sizes in metres: how long, how high the roof and waist, and where the cabin's foot and roof start and end, ahead of its middle. */
  const KINDS = {
    hatchback: { length: 4, roof: 1.5, waist: 0.93, cabin: [-1.88, -1.55, 0.25, 1.05] },
    saloon: { length: 4.5, roof: 1.44, waist: 0.92, cabin: [-1.55, -0.95, 0.4, 1.2] },
    estate: { length: 4.5, roof: 1.68, waist: 1.02, cabin: [-2.15, -1.95, 0.35, 1.1] },
  };

  /** Extrude an outline of [metres ahead, height] pairs across a car, with its edges rounded off. */
  function across(outline, width, rounding = 0.05) {
    const shape = new THREE.Shape(outline.map(([ahead, y]) => new THREE.Vector2(ahead, y)));
    return new THREE.ExtrudeGeometry(shape, {
      depth: width - 2 * rounding,
      bevelEnabled: true,
      bevelSize: rounding,
      bevelThickness: rounding,
      bevelOffset: -rounding,
      bevelSegments: 1,
    })
      .rotateY(-Math.PI / 2)
      .translate(width / 2 - rounding, 0, 0);
  }

  /** Outline the body from the side, arched over each axle. */
  function bodyOutline({ length, waist, cabin: [foot, , , screen] }, axle) {
    const half = length / 2;
    const arch = (middle) =>
      Array.from({ length: 7 }, (_, i) => {
        const angle = Math.PI - (i * Math.PI) / 6;
        return [middle + ARCH * Math.cos(angle), WHEEL + ARCH * Math.sin(angle)];
      });
    return [
      [-half + 0.08, 0.3],
      ...arch(-axle),
      ...arch(axle),
      [half - 0.1, 0.3],
      [half, 0.46],
      [half - 0.03, 0.68],
      [half - 0.3, 0.77],
      [screen + 0.05, waist],
      [foot, waist + 0.02],
      [-half + 0.06, waist - 0.05],
      [-half, 0.5],
    ];
  }

  /** Glaze the cabin, then put its roof and pillars over the glass. */
  function cabinParts({ roof, waist, cabin: [foot, rear, front, screen] }, paint) {
    const eaves = roof - 0.07;
    const glass = [
      [foot, waist - 0.03],
      [screen, waist - 0.03],
      [front, eaves],
      [rear, eaves],
    ];
    const pillar = (side, from, to, radius) => ({
      geometry: rodBetween([side * 0.76, from[1], from[0]], [side * 0.72, to[1], to[0]], radius, 5),
      color: paint,
    });
    return [
      { geometry: across(glass, 1.52, 0.03), color: GLASS },
      {
        geometry: across(
          [
            [rear - 0.04, eaves - 0.02],
            [front + 0.04, eaves - 0.02],
            [front - 0.08, roof],
            [rear + 0.1, roof],
          ],
          1.54,
        ),
        color: paint,
      },
      ...[-1, 1].flatMap((side) => [
        pillar(side, [screen, waist], [front, eaves], 0.045),
        pillar(side, [foot, waist], [rear, eaves], 0.07),
        pillar(side, [(rear + front) / 2, waist], [(rear + front) / 2, eaves], 0.04),
        {
          geometry: boxAt(0.2, 0.12, 0.14, side * 0.97, waist + 0.06, screen - 0.12),
          color: paint,
        },
      ]),
    ];
  }

  /** Stand a tyre and its hub at one corner. */
  const wheelParts = (side, ahead) =>
    [
      [WHEEL, 0.22, TYRE, 14],
      [0.19, 0.235, HUB, 10],
    ].map(([radius, width, color, sides]) => ({
      geometry: new THREE.CylinderGeometry(radius, radius, width, sides)
        .rotateZ(Math.PI / 2)
        .translate(side * 0.78, WHEEL, ahead),
      color,
    }));

  /** Fit the lamps, number plates and dark sill to a car of a length. */
  function fittingParts(length) {
    const half = length / 2;
    const box = (size, position, color) => ({ geometry: boxAt(...size, ...position), color });
    return [
      box([WIDTH - 0.1, 0.14, 0.06], [0, 0.4, half], TRIM),
      box([WIDTH - 0.1, 0.14, 0.06], [0, 0.44, -half], TRIM),
      box([0.52, 0.11, 0.04], [0, 0.47, half + 0.035], PLATES.front),
      box([0.52, 0.11, 0.04], [0, 0.66, -half - 0.01], PLATES.rear),
      ...[-0.6, 0.6].flatMap((x) => [
        box([0.34, 0.1, 0.06], [x, 0.62, half - 0.01], HEADLAMP),
        box([0.24, 0.16, 0.06], [x, 0.76, -half + 0.02], TAIL_LAMP),
      ]),
    ];
  }

  /**
   * Build a parked car.
   * @param {object} car
   * @param {number[]} car.position World position of the ground under its middle, as [x, y, z].
   * @param {number} car.angle Rotation about Y that turns +Z to the way it faces.
   * @param {number} car.paint Its colour.
   * @param {"hatchback" | "saloon" | "estate"} [car.kind] Its shape.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  function parts({ position, angle, paint, kind = "hatchback" }) {
    const shape = KINDS[kind];
    const axle = shape.length * 0.31;
    return [
      { geometry: across(bodyOutline(shape, axle), WIDTH, 0.07), color: paint },
      ...cabinParts(shape, paint),
      ...fittingParts(shape.length),
      ...[-1, 1].flatMap((side) => [-axle, axle].flatMap((ahead) => wheelParts(side, ahead))),
    ].map(({ geometry, color }) => ({
      geometry: geometry.rotateY(angle).translate(...position),
      color,
    }));
  }

  return { parts };
})();
