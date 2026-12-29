/* The gates of a lock, for any that need them: planked leaves with a railed walkway, and the frames, boxes and rails they are made of. */

WeirPool.GATE_COLORS = {
  gate: 0x3f362c,
  gateBeam: 0x5a4c3b,
  wetGate: 0x2f301f,
  wetGateBeam: 0x43422c,
  white: 0xe9eae4,
  deck: 0x8d877b,
};

/**
 * Create tools that build solids along lines on the map and gather their parts, to be merged into a mesh.
 * @returns {object} The list of parts, createFrame() and frameBetween() for axes along a line, addBox(), addRod() and addRailing() for
 *   solids in those, and hangLeaf() for one leaf of a lock's gates.
 */
WeirPool.createGateKit = () => {
  const { world, util } = WeirPool;
  const { lerp } = util;
  const GROUND = world.LEVELS.ground;
  const COLOR = WeirPool.GATE_COLORS;
  const parts = [];
  /**
   * How a gate's leaf is made at Teddington, with heights in metres from the ground: its bottom, the line that it is wet to, its
   * top, and its beams.
   */
  const TEDDINGTON = {
    bottom: -3.6,
    damp: -1.6,
    top: 0.05,
    beams: [-2.5, -1.55, -0.65, 0],
    thickness: 0.26,
    walkway: 0.85,
  };

  /**
   * Create level axes: at() turns metres along, up from a base height and across to the right of travel into a world position.
   * @returns {{at: (along: number, y: number, across: number) => number[], angle: number}} angle turns a solid's x axis to face along.
   */
  function createFrame([x, z], [dx, dz], base = GROUND) {
    return {
      at: (along, y, across) => [
        x + dx * along - dz * across,
        base + y,
        z + dz * along + dx * across,
      ],
      angle: Math.atan2(-dz, dx),
    };
  }

  /** Create axes running from one map point to another. */
  function frameBetween([ax, az], [bx, bz], base) {
    const length = Math.hypot(bx - ax, bz - az);
    return { ...createFrame([ax, az], [(bx - ax) / length, (bz - az) / length], base), length };
  }

  /** Add a box centred on a position in a frame, sized along, up and across. */
  const addBox = (frame, [length, height, breadth], [along, y, across], color, turn = 0) =>
    parts.push({
      geometry: util.boxAt(
        length,
        height,
        breadth,
        ...frame.at(along, y, across),
        frame.angle + turn,
      ),
      color,
    });

  /** Add a round bar between two positions in a frame. */
  const addRod = (frame, from, to, radius, color, sides = 5, endRadius = radius) =>
    parts.push({
      geometry: util.rodBetween(frame.at(...from), frame.at(...to), radius, sides, endRadius),
      color,
    });

  /** Run a tubular railing through points given as [along, height, across]. */
  function addRailing(
    frame,
    points,
    color,
    { heights = [0.5, 1.02], spacing = 2.2, radius = 0.032 } = {},
  ) {
    for (let i = 1; i < points.length; i++) {
      const [from, to] = [points[i - 1], points[i]];
      const count = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[2] - from[2]) / spacing));
      for (const height of heights)
        addRod(
          frame,
          [from[0], from[1] + height, from[2]],
          [to[0], to[1] + height, to[2]],
          radius,
          color,
          4,
        );
      for (let post = i > 1 ? 1 : 0; post <= count; post++) {
        const [along, y, across] = from.map((value, axis) => lerp(value, to[axis], post / count));
        addRod(
          frame,
          [along, y, across],
          [along, y + heights[heights.length - 1] + 0.02, across],
          radius * 1.25,
          color,
          4,
        );
      }
    }
  }

  /**
   * Hang one planked leaf of a pair of mitre gates, with a railed walkway along the top.
   * @param {object} leaf A frame from frameBetween, from the heel to where the leaves meet.
   * @param {object} [size] Whatever is not as at Teddington, as listed there.
   */
  function hangLeaf(leaf, size = {}) {
    const { bottom, damp, top, beams, thickness, walkway } = { ...TEDDINGTON, ...size };
    const bands = [
      [bottom, damp, COLOR.wetGate, COLOR.wetGateBeam],
      [damp, top, COLOR.gate, COLOR.gateBeam],
    ];
    for (const [low, high, color] of bands)
      addBox(
        leaf,
        [leaf.length, high - low, thickness],
        [leaf.length / 2, (high + low) / 2, 0],
        color,
      );
    for (const side of [-1, 1]) {
      const face = side * (thickness / 2 + 0.04);
      for (const y of beams)
        addBox(
          leaf,
          [leaf.length, 0.22, 0.12],
          [leaf.length / 2, y, face],
          y < damp ? COLOR.wetGateBeam : COLOR.gateBeam,
        );
      for (const along of [0.15, leaf.length / 2, leaf.length - 0.15])
        for (const [low, high, , color] of bands)
          addBox(leaf, [0.24, high - low, 0.1], [along, (high + low) / 2, face], color);
    }
    const [deckLength, deckMiddle] = [leaf.length + 0.5, leaf.length / 2 - 0.1];
    addBox(leaf, [deckLength, 0.09, walkway], [deckMiddle, 0.17, 0], COLOR.deck);
    for (const side of [-1, 1]) {
      const edge = side * (walkway / 2 - 0.005);
      addBox(leaf, [deckLength, 0.12, 0.05], [deckMiddle, 0.17, edge], COLOR.white);
      addRailing(
        leaf,
        [
          [0, 0.2, edge],
          [leaf.length - 0.05, 0.2, edge],
        ],
        COLOR.white,
        { spacing: 1.15, radius: 0.04 },
      );
    }
  }

  return { parts, createFrame, frameBetween, addBox, addRod, addRailing, hangLeaf };
};
