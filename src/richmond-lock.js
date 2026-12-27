/* Crossings below the Flowerpots. Dimensions follow Historic England 1393016 and 1253011
 * and the PLA chamber dimensions. Ironwork and banks are interpreted from the river views. */
WeirPool.richmondLock = (() => {
  const { util, richmondCrossings: crossings } = WeirPool;
  const stone = 0xb4ac98;
  const bronze = 0x524a3c;
  const cream = 0xede6cf;
  const timber = 0x694830;
  const green = 0x546e60;
  const iron = 0x303f43;
  const ground = WeirPool.world.LEVELS.ground;

  /** Build each bridge in the same axes as its collision outlines. */
  function crossingParts({ frame, width, supports, kind }) {
    const rail = kind === "rail";
    const lock = kind === "lock";
    const road = kind === "road";
    const deck = lock ? 9 : rail ? 9.1 : 9.6;
    const half = width / 2;
    const parts = [];
    const at = (s, t, y) => frame.at(t, y, s);
    const block = (s, t, y, length, breadth, height, color) =>
      parts.push({ geometry: util.framedBox(frame, breadth, height, length, t, y, s), color });
    const rod = (a, b, radius, color, sides = 8, tip = radius) =>
      parts.push({ geometry: util.rodBetween(a, b, radius, sides, tip), color });

    /** Solid spandrels on the road bridge, open ribs on the railway and twin footways. */
    function arch(mid, length, t, breadth) {
      const spring = lock ? 3.6 : 3.1;
      const rise = deck - spring - (lock ? 1.5 : 2);
      const soffit = (u) => spring + rise * (1 - u * u);
      const shape = new THREE.Shape();
      shape.moveTo(-length / 2, spring);
      for (let i = 1; i <= 24; i++) {
        const u = i / 12 - 1;
        shape.lineTo(u * length / 2, soffit(u));
      }
      for (let i = 24; i >= 0; i--) {
        const u = i / 12 - 1;
        shape.lineTo(u * length / 2, road ? deck - 0.5 : soffit(u) + (lock ? 0.5 : 0.84));
      }
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: breadth, bevelEnabled: false })
        .translate(0, 0, -breadth / 2)
        .rotateY(frame.angle - Math.PI / 2)
        .translate(...at(mid, t, 0));
      parts.push({ geometry, color: road ? stone : lock ? 0x97a695 : green });
      if (road) return;
      for (let i = -11; i <= 11; i++) {
        const foot = soffit(i / 12) + (lock ? 0.39 : 0.76);
        const s = mid + i * length / 24;
        block(s, t, (foot + deck) / 2, 0.19, breadth, deck - foot, lock ? cream : 0x9da69d);
        if (Math.abs(i) > 5)
          block(s, t, deck - 0.68, 0.44, breadth, 0.35, lock ? cream : 0x9da69d);
      }
    }

    /** Lanterns on the lock parapet and street lights on the road deck. */
    function light(s, t) {
      const top = deck + (lock ? 2.9 : 4.6);
      rod(at(s, t, deck), at(s, t, top), 0.085, iron);
      if (lock) {
        rod(at(s, t, top), at(s, t, top + 0.53), 0.16, 0xffeec7, 4, 0.29);
        rod(at(s, t, top + 0.53), at(s, t, top + 0.8), 0.35, iron, 4, 0.02);
      } else {
        block(s, t - Math.sign(t) * 0.65, top, 0.23, 1.5, 0.15, iron);
      }
    }

    for (let i = 1; i < supports.length; i++) {
      const length = supports[i] - supports[i - 1];
      const mid = supports[i] - length / 2;
      if (road) arch(mid, length, 0, width);
      if (rail) {
        for (const t of [-3.9, -1, 1, 3.9]) arch(mid, length, t, 0.48);
        for (let j = -4; j <= 4; j++)
          block(mid + j * 3, 0, deck - 0.9, 0.28, width, 0.38, iron);
      }
      if (lock) {
        for (const t of [-2.2, 2.2]) arch(mid, length, t, 1.5);
        if (i > 1 && i < supports.length)
          block(mid, 0, deck - 0.9, length, 1.8, 1.55, 0x4c5c56);
      }
    }
    const extent = lock ? 65 : 73;
    if (!lock) block(0, 0, deck - 0.35, extent * 2, width, 0.7, rail ? iron : 0x787670);
    if (rail) {
      for (const t of [-3.05, -1.61, 1.61, 3.05]) block(0, t, deck + 0.1, 146, 0.14, 0.2, iron);
    }
    for (const s of supports.slice(1, -1)) {
      const base = rail ? 0x736557 : lock ? 0x675347 : stone;
      block(s, 0, 1.35, 3.6, width, 5, base);
      for (const t of [-half, half]) {
        rod(at(s, t, -1), at(s, t, 3.7), 1.8, base, 14);
        rod(at(s, t, 3.7), at(s, t, 4), 1.92, stone, 14);
        if (road) {
          for (const sign of [-1, 1])
            rod(at(s + sign * 1.48, t, 3.9), at(s, t, 8.3), 0.17, bronze);
        } else {
          block(s, t, 6.65, 1.75, 0.85, 5.55, lock ? 0x98a697 : iron);
          block(s, t, deck + 0.3, 2, 1.2, 0.35, cream);
        }
      }
      if (lock) block(s, 0, 6.4, 2.2, width, 5.3, 0x859684);
    }
    for (const s of [supports[0], supports.at(-1)]) {
      const from = Math.abs(s) - 1;
      block(Math.sign(s) * (from + extent) / 2, 0, deck / 2 - 0.5, extent - from, width, deck + 1, stone);
    }
    for (const t of [-half, half]) {
      if (lock) block(0, t * 0.72, deck - 0.25, 130, 2, 0.5, 0xb3b9a2);
      block(0, t, deck - 0.23, extent * 2, 0.4, 0.6, rail ? green : stone);
      for (const h of [0.45, 1.08]) block(0, t, deck + h, extent * 2, 0.1, 0.1, lock ? cream : green);
      for (let s = -extent; s <= extent; s += lock ? 0.85 : 1.8)
        block(s, t, deck + 0.54, 0.085, 0.1, 1.1, lock ? cream : iron);
      if (!rail) for (const s of supports) light(s, t);
    }
    if (!lock) return parts;

    // The 7.9 m chamber lies between the inner faces of two four-metre-wide walkways.
    for (const s of crossings.walls) {
      block(s, 0, 0.65, 4, 88, 3.7, 0x463f36);
      block(s, 0, 2.51, 4.2, 88, 0.25, stone);
      for (let t = -41; t <= 42; t += 7) {
        block(s, t, 2.83, 0.38, 0.38, 0.5, iron);
        block(s, t, 3.08, 0.55, 0.55, 0.15, cream);
      }
    }
    for (const t of [-38.1, 38.1]) {
      block(44.95, t, 0.7, 7.9, 0.7, 3.5, timber);
      for (const h of [1, 2.4]) block(44.95, t, h, 8, 0.88, 0.19, iron);
    }
    for (const t of crossings.piles) {
      block(51, t, 1.72, 0.51, 0.51, 5.2, timber);
      block(51, t, 4.35, 0.6, 0.6, 0.16, iron);
      rod(at(51, t, 3.25), at(56, t, 1), 0.23, timber, 4);
      block(51, t, 3.25, 0.58, 0.58, 0.24, iron);
    }
    for (const [s, t, size] of [[39, 23, 3.5], [62, 14, 8], [-60, 12, 7]]) {
      const floor = s === 39 ? 2.63 : ground;
      block(s, t, floor + 1.6, size, size, 3.2, s === 39 ? green : 0x9f6850);
      for (let i = -1; i <= 1; i++)
        block(s + i * size * 0.29, t + size / 2, floor + 1.85, size * 0.2, 0.1, 1.35, 0x374e56);
      block(s, t, floor + 3.22, size + 0.45, size + 0.45, 0.24, cream);
      rod(at(s, t, floor + 3.3), at(s, t, floor + 5), size * 0.78, 0x465456, 4, 0.15);
    }
    return parts;
  }

  /** White posts and twin chains on the Ranelagh Drive side. */
  const walk = [[366, -3347], [239, -3462], [156, -3545]];
  function railings() {
    const parts = [];
    for (let i = 1; i < walk.length; i++) {
      const line = util.frameBetween(walk[i - 1], walk[i]);
      const count = Math.ceil(line.length / 3);
      const at = (s, h) => line.at(-1.3, ground + h, s);
      for (let j = 0; j < count; j++) {
        const start = line.length * j / count;
        const end = line.length * (j + 1) / count;
        parts.push({ geometry: util.rodBetween(at(start, 0), at(start, 1.12), 0.064), color: cream });
        parts.push({ geometry: new THREE.SphereGeometry(0.105, 6, 4).translate(...at(start, 1.17)), color: cream });
        for (const h of [0.52, 1.02]) {
          const mid = at((start + end) / 2, h - 0.055);
          for (const s of [start, end])
            parts.push({ geometry: util.rodBetween(at(s, h), mid, 0.035, 5), color: cream });
        }
      }
    }
    return parts;
  }

  return { walk, listParts: () => [...crossings.all.flatMap(crossingParts), ...railings()] };
})();
