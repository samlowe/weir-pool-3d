/* The beach and lane at Petersham, after the views from the slip. Local x runs downstream, z up the lane. */
WeirPool.riverLane = (() => {
  const { util, riverLaneBank: bank, world, hamHouseIceCreamVan: van } = WeirPool;
  if (!bank) return undefined;
  const { boxAt, rodBetween, seededRandom, canvasTexture } = util;
  const setback = 12.5;
  const top = world.LEVELS.ground;
  /** Place a local point at the mapped end of River Lane. */
  const { at, angle } = bank;
  const [x, z] = at(-4.6, 11.8 + setback);
  const parking = { x, z, angle: angle + Math.PI / 2 };
  /** Project a bank sample onto the slip's transverse axis. */
  const { isBuiltAt } = bank;
  /** The shallow beach now climbs evenly to the crown. Grass rises on both shoulders of the slip. */
  const { heightAt: height } = bank;
  /** Stipple the gravel with light and dark grains. */
  function gravel(context, width, height) {
    const random = seededRandom(718);
    context.fillStyle = "#dedbd5";
    context.fillRect(0, 0, width, height);
    for (let i = 0; i < 16000; i++) {
      context.fillStyle = random() < 0.48 ? "#a49c90" : "#fff9e9";
      context.fillRect(random() * width, random() * height, 1 + random() * 3, 1 + random() * 2);
    }
  }
  /** Cut the shingle ramp down through the flat land and darken the tide mark. */
  function buildSlip() {
    return bank.buildSlip(canvasTexture(256, 256, gravel, { repeat: true }));
  }
  /** Loose shingle instead of rough stone cheek walls at the corners where the natural bank returns towards the river. */
  function shingle() {
    const random = seededRandom(1618);
    const parts = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 85; i++) {
        const across = side * (3.5 + random() * 4);
        const inland = bank.shore(across) + random() ** 2 * 3;
        const radius = 0.035 + random() ** 2 * 0.13;
        const geometry = new THREE.DodecahedronGeometry(radius)
          .scale(1.25, 0.45, 0.82)
          .rotateY(random() * Math.PI)
          .translate(across, height(across, inland), inland);
        parts.push({ geometry, color: random() < 0.5 ? 0x655c4d : 0x938470 });
      }
    }
    return parts;
  }
  /** Build the transverse setts, verge posts, rail fence, three bins and low wall with steps up to the meadow. */
  function furniture() {
    const parts = [];
    const random = seededRandom(418);
    const box = (w, h, d, x, y, z, color) =>
      parts.push({ geometry: boxAt(w, h, d, x, top + y, z), color });
    const post = (x, z, low, high, r, color) =>
      parts.push({ geometry: rodBetween([x, top + low, z], [x, top + high, z], r, 8), color });
    const setts = [];
    for (let i = -15; i <= 15; i++)
      for (let j = 0; j < 3; j++) {
        const across = i * 0.34;
        const inland = 7.89 + j * 0.16;
        const geometry = new THREE.BoxGeometry(0.325, 0.065, 0.15)
          .rotateX(-0.135)
          .translate(across, height(across, inland) - 0.01, inland);
        setts.push({ geometry, color: random() < 0.5 ? 0x9b907a : 0x81776a });
      }
    for (const side of [-1, 1])
      for (const along of [8.55, 10.2, 11.85]) {
        if (side < 0 && along > 9) continue;
        const x = side * 3.35;
        post(x, along, 0, 0.88, 0.095, 0x635441);
        post(x, along, 0.66, 0.74, 0.098, 0xb03724);
      }
    for (let i = 0; i < 3; i++) {
      const x = -11.1 + i * 0.78;
      box(0.65, 1, 0.65, x, 0.5, 10.5, 0x273e38);
      box(0.72, 0.12, 0.72, x, 1.04, 10.5, 0x192d28);
      box(0.42, 0.23, 0.02, x, 0.76, 10.17, i === 1 ? 0xbdb6a6 : 0x161e20);
    }
    for (let i = 0; i <= 8; i++) box(0.13, 1.12, 0.13, 5.2, 0.56, 12 + i * 2, 0x826e4e);
    for (const y of [0.36, 0.73, 1]) box(0.08, 0.1, 16, 5.13, y, 20, 0x94805c);
    for (const [a, b] of [
      [4, 7.4],
      [9.4, 27],
    ]) {
      box(b - a, 0.62, 0.34, (a + b) / 2, 0.31, 9.1, 0x625347);
      box(b - a, 0.08, 0.42, (a + b) / 2, 0.65, 9.1, 0x948875);
    }
    for (let i = 0; i < 4; i++)
      box(2, 0.165 * (i + 1), 0.38, 8.4, 0.0825 * (i + 1), 8.06 + i * 0.38, 0x8f8679);
    post(6.9, 8.75, 0, 3.35, 0.075, 0x233334);
    post(6.9, 8.75, 0, 0.5, 0.145, 0x303a36);
    box(0.32, 0.56, 0.045, 6.9, 2.1, 8.66, 0xe2ba3d);
    for (const part of parts) part.geometry.translate(0, 0, setback);
    return [...parts, ...setts, ...shingle()].map(({ geometry, color }) => ({
      geometry: geometry.rotateY(angle).translate(981.5, 0, -2064.3),
      color,
    }));
  }
  /** Outline a rectangle aligned with the road. */
  const strip = (left, right, front, back) =>
    [
      [left, front],
      [right, front],
      [right, back],
      [left, back],
    ].map((p) => at(...p));
  return {
    isBuiltAt,
    cut: bank.cut,
    clearing: strip(-12, 15, -8, 16 + setback),
    apron: strip(-11.7, 3.7, 7 + setback, 14 + setback),
    buildLandmarks: () => [buildSlip(), van.buildQueue(parking)],
    listParts: () => [...furniture(), ...van.listParts(parking)],
  };
})();
