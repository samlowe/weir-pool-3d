/*
 * The Middlesex end of the weir, after photographs from the pool's bank and from the air: a white bridge of two arches over the big
 * sluice gates, with raked lifting frames against its three piers, then a low stretch of steps and small gates that runs on to the
 * bank under a footway, and the piles and floating boom that keep boats off from upstream. Heights are judged from the photographs.
 */

/**
 * Make the builders of the weir's sluices.
 * @param {object} tools From src/structures.js: its COLORS, and its crossSlab and addRailing functions.
 * @returns {{addBridge: function(object[]): void, addLowWeir: function(object[]): void, addBoom: function(object[]): void,
 *   signs: object[]}} Functions that add coloured parts to a list, and where the danger signs go, each as a frame, metres across, up and
 *   along it, a width and a height.
 */
WeirPool.createWeirSluices = ({ COLORS, crossSlab, addRailing }) => {
  const { world, util } = WeirPool;
  const { frameBetween, framedBox, rodBetween, lerp } = util;
  const { upper: UPPER } = world.LEVELS;
  const [bridgeStart, bridgeEnd, bend, bankEnd] = world.weir.slice(-4);

  /** The bridge's own axes: metres downstream, up, and along from the gates towards the bank. */
  const bridge = frameBetween(bridgeStart, bridgeEnd);
  const RUST = 0x5f4536;
  const DECK = 5.2;
  const FRAME_TOP = 7.7;
  const PIER_HALF = 0.95;
  const PIERS = [0.7, bridge.length / 2, bridge.length - 0.7];
  /** Metres that the bridge reaches either side of the weir's line. */
  const HALF_WIDTH = 1.35;

  const FOOTWAY = 3.2;
  const FOOTWAY_ACROSS = -1.25;
  /** The low weir's two straight lengths, which meet at a slight bend. */
  const lowStart = frameBetween(bridgeEnd, bend);
  const lowMain = frameBetween(bend, bankEnd);
  /** Metres along the main length to each pier of the low weir. The small gates hang between them. */
  const LOW_PIERS = [0.9, 5.7, 10.4];

  const pointOn = (frame, across, along) => {
    const [x, , z] = frame.at(across, 0, along);
    return [x, z];
  };

  /** Make a function that adds a box to a list of parts, by its size and its middle in the axes of a frame. */
  const boxAdder =
    (parts, frame) =>
    ([wide, tall, long], [across, y, along], color) =>
      parts.push({ geometry: framedBox(frame, wide, tall, long, across, y, along), color });

  /** Raise the bridge's side walls and deck in one piece, cut away by its two flat arches. */
  function addArches(parts) {
    const [spring, crown] = [3.35, 4.62];
    const shape = new THREE.Shape();
    shape.moveTo(PIERS[0] - PIER_HALF, spring);
    shape.lineTo(PIERS[0] - PIER_HALF, DECK);
    shape.lineTo(PIERS[2] + PIER_HALF, DECK);
    shape.lineTo(PIERS[2] + PIER_HALF, spring);
    for (const i of [1, 0]) {
      const [left, right] = [PIERS[i] + PIER_HALF * 0.6, PIERS[i + 1] - PIER_HALF * 0.6];
      const control = spring + ((crown - spring) * 4) / 3;
      shape.lineTo(right, spring);
      shape.bezierCurveTo(right - 2.2, control, left + 2.2, control, left, spring);
    }
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: HALF_WIDTH * 2,
      bevelEnabled: false,
      curveSegments: 18,
    })
      .rotateY(bridge.angle - Math.PI / 2)
      .translate(...bridge.at(-HALF_WIDTH, 0, 0));
    parts.push({ geometry, color: COLORS.white });
  }

  /** Build one pier: a dark foot with a cutwater at each end, and a white column under the bridge. */
  function addPier(parts, along) {
    const box = boxAdder(parts, bridge);
    const foot = [
      [-3.1, -1.5],
      [4.9, -1.5],
      [4.5, 0.5],
      [3.7, 1.5],
      [-3.1, 1.5],
    ];
    parts.push({
      geometry: crossSlab(bridge, foot, PIER_HALF * 2, along),
      color: COLORS.wetConcrete,
    });
    box([4.6, 1.2, PIER_HALF * 2], [-0.8, 2.1, along], COLORS.concrete);
    box([HALF_WIDTH * 2, 0.9, PIER_HALF * 1.2], [0, 3.05, along], COLORS.white);
    const nose = new THREE.CylinderGeometry(PIER_HALF, PIER_HALF, 4.2, 12).translate(
      ...bridge.at(-3.1, 0.64, along),
    );
    parts.push({ geometry: nose, color: COLORS.brick });
  }

  /** Lean a pair of lifting frames against a pier, from its foot on the pool's side to a crosshead above the bridge. */
  function addLiftingFrame(parts, along) {
    const box = boxAdder(parts, bridge);
    const [foot, head] = [
      [4.1, 0.9],
      [1.05, FRAME_TOP],
    ];
    const leanAt = (share) => [lerp(foot[0], head[0], share), lerp(foot[1], head[1], share)];
    for (const side of [-1, 1]) {
      const leg = [
        [foot[0] - 0.3, foot[1]],
        [foot[0] + 0.3, foot[1]],
        [head[0] + 0.24, head[1]],
        [head[0] - 0.24, head[1]],
      ];
      const legAlong = along + side * (PIER_HALF - 0.2);
      parts.push({ geometry: crossSlab(bridge, leg, 0.32, legAlong), color: COLORS.white });
      box([0.26, FRAME_TOP - DECK, 0.26], [-0.75, (FRAME_TOP + DECK) / 2, legAlong], COLORS.white);
      const rail = along + side * 0.42;
      parts.push({
        geometry: rodBetween(
          bridge.at(foot[0] + 0.2, foot[1], rail),
          bridge.at(head[0] + 0.2, head[1], rail),
          0.07,
          4,
        ),
        color: RUST,
      });
    }
    for (let rung = 1; rung < 8; rung++) {
      const [across, y] = leanAt(rung / 8);
      box([0.12, 0.12, PIER_HALF * 2 - 0.5], [across, y, along], RUST);
    }
    box([2.3, 0.3, PIER_HALF * 2 + 0.2], [0.15, FRAME_TOP + 0.1, along], COLORS.white);
  }

  /** Hang a dark steel gate in an arch, its top just above the river behind it. */
  function addSluiceGate(parts, from, to) {
    const box = boxAdder(parts, bridge);
    const [middle, width] = [(from + to) / 2, to - from];
    box([0.3, 2.1, width], [-0.95, 1.7, middle], COLORS.steel);
    for (const y of [2.2, 2.71]) box([0.24, 0.14, width], [-0.72, y, middle], RUST);
    const ribs = Math.round(width / 1.2);
    for (let i = 0; i <= ribs; i++)
      box([0.16, 0.7, 0.12], [-0.74, 2.42, lerp(from + 0.1, to - 0.1, i / ribs)], COLORS.steel);
  }

  /** Climb from the walkway beside an end pier to the bridge's deck, from upstream. */
  function addDeckSteps(parts, along) {
    const box = boxAdder(parts, bridge);
    const [steps, tread, low] = [8, 0.3, 3];
    const far = -HALF_WIDTH - steps * tread;
    box([1.6 + steps * tread, 4.4, 2], [(far - HALF_WIDTH) / 2 - 0.5, 0.75, along], COLORS.brick);
    for (let i = 0; i < steps; i++) {
      const top = lerp(DECK, low, (i + 1) / (steps + 1));
      const across = -HALF_WIDTH - (i + 0.5) * tread;
      box([tread, top - low + 0.1, 1.2], [across, (top + low - 0.1) / 2, along], COLORS.render);
    }
    for (const side of [-0.6, 0.6])
      for (const height of [0.55, 1.05])
        parts.push({
          geometry: rodBetween(
            bridge.at(-HALF_WIDTH, DECK + height, along + side),
            bridge.at(far, low + height, along + side),
            0.04,
            4,
          ),
          color: COLORS.rail,
        });
  }

  /** Put the railings, the beams from frame to frame and the winding gear on the bridge's deck. */
  function addDeckGear(parts) {
    const box = boxAdder(parts, bridge);
    const [from, to] = [PIERS[0] - PIER_HALF, PIERS[2] + PIER_HALF];
    for (const side of [-1, 1]) {
      const across = side * (HALF_WIDTH - 0.08);
      box([0.3, 0.2, to - from], [side * HALF_WIDTH, DECK, (from + to) / 2], COLORS.white);
      const stretches = side < 0 ? [[from + 1.6, to - 1.6]] : [[from, to]];
      for (const stretch of stretches)
        addRailing(
          parts,
          stretch.map((along) => pointOn(bridge, across, along)),
          DECK,
          { color: COLORS.rail, heights: [0.4, 0.75, 1.1], spacing: 1.9, thickness: 0.05 },
        );
    }
    box([0.16, 0.16, PIERS[2] - PIERS[0]], [0.6, FRAME_TOP + 0.2, bridge.length / 2], COLORS.steel);
    for (const i of [0, 1]) {
      const middle = (PIERS[i] + PIERS[i + 1]) / 2;
      box([0.8, 0.95, 1.3], [-0.3, DECK + 0.48, middle - 0.9], COLORS.render);
      box([0.6, 1.15, 0.7], [-0.3, DECK + 0.58, middle + 0.9], COLORS.steel);
      box([0.14, 2, 0.14], [-0.9, DECK + 1, middle + 0.2], COLORS.steel);
    }
  }

  /** Build the white bridge, with its piers, lifting frames and gates. */
  function addBridge(parts) {
    addArches(parts);
    for (const along of PIERS) {
      addPier(parts, along);
      addLiftingFrame(parts, along);
    }
    for (const i of [0, 1]) addSluiceGate(parts, PIERS[i] + PIER_HALF, PIERS[i + 1] - PIER_HALF);
    addDeckSteps(parts, PIERS[0]);
    addDeckSteps(parts, PIERS[2]);
    addDeckGear(parts);
  }

  /** Lay the concrete steps that the river falls down, just under the sheet of water in src/water.js. */
  function addSteps(parts, frame, from, to) {
    const box = boxAdder(parts, frame);
    for (const { edge, top } of world.WEIR_STEPS) {
      const [foot, sunk] = [-1.5, top - 0.07];
      box(
        [edge, sunk - foot, to - from],
        [edge / 2, (sunk + foot) / 2, (from + to) / 2],
        COLORS.wetConcrete,
      );
    }
  }

  /** Build one pier of the low weir, with a pale cap. */
  function addLowPier(parts, along) {
    const outline = [
      [-2.3, -1.5],
      [4.2, -1.5],
      [3.9, 0.5],
      [1.3, 2.3],
      [0.5, 2.7],
      [0.5, 3.9],
      [-0.4, 3.9],
      [-0.4, 3.04],
      [-2.3, 3.04],
    ];
    parts.push({ geometry: crossSlab(lowMain, outline, 0.7, along), color: COLORS.concrete });
    boxAdder(parts, lowMain)([1.2, 0.25, 1], [0.05, 4, along], COLORS.cappedConcrete);
  }

  /** Hang a small timber gate between two of the low piers, under a beam. */
  function addLowGate(parts, from, to) {
    const box = boxAdder(parts, lowMain);
    const [middle, width] = [(from + to) / 2, to - from - 0.7];
    box([0.14, 1, width], [0, 2.75, middle], COLORS.gate);
    for (const share of [0.2, 0.5, 0.8])
      box([0.16, 1.45, 0.16], [0.08, 2.925, from + 0.35 + width * share], COLORS.timber);
    box([0.3, 0.26, width], [0.05, 3.75, middle], COLORS.rail);
  }

  /** Run the footway from the bridge's last pier to the bank, with railings on both sides. */
  function addFootway(parts) {
    const landing = lowMain.length + 2.6;
    const lineAt = (across) => [
      pointOn(lowStart, across, 0.4),
      pointOn(lowMain, across, 0),
      pointOn(lowMain, across, landing),
    ];
    const line = lineAt(FOOTWAY_ACROSS);
    for (let i = 1; i < line.length; i++) {
      const frame = frameBetween(line[i - 1], line[i]);
      const box = boxAdder(parts, frame);
      const along = frame.length / 2;
      box([1.2, 0.14, frame.length + 0.3], [0, FOOTWAY - 0.07, along], COLORS.weatheredTimber);
      for (const side of [-0.5, 0.5])
        box([0.12, 0.28, frame.length], [side, FOOTWAY - 0.26, along], COLORS.steel);
    }
    for (const side of [-0.56, 0.56])
      addRailing(parts, lineAt(FOOTWAY_ACROSS + side), FOOTWAY, {
        color: COLORS.rail,
        heights: [0.4, 0.75, 1.12],
        spacing: 2.2,
        thickness: 0.06,
      });
  }

  /** Sling a chain between two world positions, sagging by some metres in the middle. */
  function addChain(parts, start, end, sag) {
    const links = 8;
    const at = (share) =>
      start.map(
        (value, axis) =>
          lerp(value, end[axis], share) - (axis === 1 ? sag * 4 * share * (1 - share) : 0),
      );
    for (let i = 0; i < links; i++)
      parts.push({
        geometry: rodBetween(at(i / links), at((i + 1) / links), 0.035, 4),
        color: COLORS.pile,
      });
  }

  /** Stand the tall post on the first low pier, with chains slung from it to the bridge and the bank. */
  function addChainPost(parts) {
    const [across, along] = [-2.15, LOW_PIERS[0]];
    boxAdder(parts, lowMain)([0.28, 4.4, 0.28], [across, 4.6, along], COLORS.pile);
    for (const y of [5.3, 6.6]) {
      const post = lowMain.at(across, y, along);
      addChain(parts, bridge.at(-HALF_WIDTH, y - 0.3, PIERS[2]), post, 0.5);
      addChain(parts, post, lowMain.at(across, y - 1.5, lowMain.length + 2.4), 0.9);
    }
    boxAdder(parts, lowMain)([0.24, 3, 0.24], [across, 4, lowMain.length + 2.4], COLORS.pile);
  }

  /** Build the low weir between the bridge and the bank: steps at both ends, small gates between, and the footway over it all. */
  function addLowWeir(parts) {
    addSteps(parts, lowStart, PIER_HALF, lowStart.length + 0.3);
    addSteps(parts, lowMain, -0.3, lowMain.length);
    for (const along of LOW_PIERS) addLowPier(parts, along);
    for (let i = 1; i < LOW_PIERS.length; i++) addLowGate(parts, LOW_PIERS[i - 1], LOW_PIERS[i]);
    addFootway(parts);
    addChainPost(parts);
  }

  /** Stand clusters of piles in a line upstream of the bridge, joined by a floating boom. */
  function addBoom(parts) {
    const [count, half, top] = [7, 0.6, UPPER + 2.7];
    const middles = Array.from({ length: count }, (_, i) => {
      const share = i / (count - 1);
      return bridge.at(lerp(-14, -9.5, share), 0, lerp(17, -21, share));
    });
    const box = boxAdder(parts, bridge);
    for (let i = 0; i < count; i++) {
      const share = i / (count - 1);
      const [across, along] = [lerp(-14, -9.5, share), lerp(17, -21, share)];
      for (const a of [-half, half]) {
        for (const b of [-half, half])
          box([0.26, top + 1, 0.26], [across + a, (top - 1) / 2, along + b], COLORS.pile);
        for (const y of [top - 0.2, UPPER + 0.7])
          box([0.18, 0.22, half * 2 + 0.5], [across + a, y, along], COLORS.pile);
      }
      for (const b of [-half, half])
        box([half * 2 + 0.5, 0.2, 0.18], [across, top - 0.2, along + b], COLORS.pile);
      if (!i) continue;
      const afloat = ([x, , z]) => [x, UPPER + 0.06, z];
      parts.push({
        geometry: rodBetween(afloat(middles[i - 1]), afloat(middles[i]), 0.11, 6),
        color: COLORS.timber,
      });
    }
  }

  const signs = [
    { frame: bridge, place: [-HALF_WIDTH - 0.03, DECK + 0.62, PIERS[1] + 5], size: [3.4, 0.76] },
    { frame: lowMain, place: [FOOTWAY_ACROSS + 0.64, FOOTWAY + 0.68, -1.6], size: [1.7, 0.5] },
  ];
  return { addBridge, addLowWeir, addBoom, signs };
};
